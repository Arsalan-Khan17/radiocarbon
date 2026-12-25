# Technical decisions

Status: **Accepted 2026-12-25** (owner review of Milestone 1). Implementation starts in Milestone 2.

### Decision record — 2026-12-25

| Item | Outcome | Decided by |
|---|---|---|
| Package name | **`radiocarbon`** on npm (name was free on 2026-12-25); main export `Carbon` → `import { Carbon } from 'radiocarbon'` | owner |
| Deprecated Carbon members | **Dropped entirely**, see D-23 | owner |
| D-01 default polyfill | `temporal-polyfill` (via its `/implementation` entry after a capability probe) | delegated to implementer ("do whatever you feel like") |
| D-04 properties | Option A: all magic properties become methods | delegated |
| D-10 parsing scope | As proposed: documented php.net grammar, differential-tested, Partial until parity | delegated |
| D-16 `maxIterations` | Default 1,000,000 | delegated |
| D-12 tz datasets | In the main package as optional sub-path entry points | delegated |
| Non-Carbon names in spec | See API-COMPATIBILITY §7 (outcome column) | delegated |
| Git | Repository initialised | delegated |
Reference version: **nesbot/carbon 3.16.1** (released 2026-12-21), PHP 8.5.13, PHP tzdb 2026.6.

Each decision lists the context, the decision, the alternatives considered and the evidence. Evidence is marked:

- **[measured]**: produced on this machine by a script in `tools/` (output in `docs/research/measured-behaviours.md`).
- **[source]**: read in Carbon 3.16.1 source (`tools/carbon-reference/vendor/nesbot/carbon/src/Carbon/...`).
- **[external]**: from a cited external source; not independently verified unless stated.
- **[assumption]**: a judgement call, open to review.

Decisions marked **⚑ REVIEW** depart from the project specification or are contentious. They need explicit approval.

---

## D-01 Date/time engine: Temporal behind an adapter, with capability detection ⚑ REVIEW

**Context.** The specification (§2) prefers the ECMAScript Temporal API, with `@js-temporal/polyfill` where native support is missing, and forbids a native-`Date`-only core.

**Findings.**

| Item | Finding | Evidence |
|---|---|---|
| Temporal standard status | Stage 4 (March 2026), part of ES2026 | [external] several secondary sources agree; TC39 minutes not checked |
| Node.js | Enabled by default from Node 26.0.0 (2026-05-05, V8 14.6) | [external] nodejs.org v26.0.0 release notes |
| Node 24 (this machine) | `Temporal` is `undefined` unless run with `--harmony-temporal`. The flagged build **lacks `ZonedDateTime.prototype.getTimeZoneTransition`** | [measured] |
| Chrome / Edge | 144+ | [external] |
| Firefox | 139+ | [external] |
| Safari | **Unresolved.** One source says Safari 27.3 (2026-12-14) ships it; sources from earlier in 2026 say no stable Safari has it | [external], conflicting. Must be checked before release |
| `@js-temporal/polyfill` | v0.5.1, last published 2025-03-31, depends on `jsbi`. Bundle: **162,090 B minified / 47,069 B gzip-9** | [measured] npm registry + esbuild 0.28.2 bundle |
| `temporal-polyfill` (FullCalendar) | v1.0.9, published 2026-11-29, MIT. Bundle: **55,852 B minified / 19,345 B gzip-9** (47,069 / 19,345 ≈ 2.43× smaller) | [measured] |
| Behavioural parity on 7 Carbon-relevant probes (month overflow, DST add, gap resolution, 1951 Karachi offset +05:30, ns precision, `total`) | Identical across native, both polyfills; except `getTimeZoneTransition`, missing in native Node 24 flagged | [measured] `temporal-parity.mjs` |
| `temporal-polyfill` default export | Uses **any** native `Temporal` if one exists, **even an incomplete one** (Node 24 flagged) | [measured] its `index.js`: `const Temporal = NativeTemporal \|\| Temporal$1` |

**Decision.**

1. All date/time computation goes through an internal **engine adapter** (`src/engine/`) that exposes only the Temporal operations the library uses (≈40 functions). The public API never exposes engine internals except where a method returns Temporal types by design (`toDateTime()`, `toDuration()`).
2. Engine resolution at module load:
   1. a user-injected engine (`configureEngine(TemporalLike)`), else
   2. `globalThis.Temporal` **if it passes a capability probe** (the required methods exist, and a few behavioural checks such as `getTimeZoneTransition` and the `overflow`/`disambiguation` options pass), else
   3. the bundled polyfill **implementation entry**, which never defers to native.
3. Default bundled polyfill: **`temporal-polyfill`** (not `@js-temporal/polyfill`).
4. A secondary entry point `radiocarbon/native` ships no polyfill. It throws `EngineUnavailableError` at load if no conformant Temporal exists.
5. CI runs the full test suite three times: native Temporal (Node 26), `temporal-polyfill`, and `@js-temporal/polyfill` (injected). Engine divergence is reported, never hidden.

**Why this departs from the specification.** The specification names `@js-temporal/polyfill`. The evidence favours `temporal-polyfill` as the default: it is maintained (last release 4 weeks ago versus 21 months), 2.43× smaller in a measured bundle, and has no `jsbi` dependency. `@js-temporal/polyfill` stays supported through injection and is in the CI matrix. **Please approve or override.**

**Alternatives rejected.**
- *Native `Date` + hand-written tz math.* Forbidden by the specification. `Date` has no tz model, only ms precision, and no calendar arithmetic.
- *Luxon / date-fns-tz / Moment as engine.* Each adds a large dependency with its own semantics. They are not nanosecond-capable and are not the standard.
- *A custom tzdb engine (compile tzdata to JS).* Fully deterministic across hosts, but means a large dataset and a maintenance burden. **Kept as a fallback option** if the tzdb-version drift in D-17 proves unacceptable.

---

## D-02 Object model: functional core, thin class shell

**Decision.**
- **State.** Each date holds one `Temporal.ZonedDateTime` (`#zdt`), plus a reference to its frozen settings object (`#settings`: locale, overflow modes, toString format, macros scope and so on) and its factory (`#factory`).
- **Core.** All behaviour lives in **pure functions** over `(zdt, settings) → zdt | value`, grouped by concern (`src/core/arithmetic`, `boundaries`, `comparison`, `difference`, `formatting`…). These functions know nothing about mutability.
- **Shell.** An abstract `CarbonBase` defines every public method once. It calls a core function, then hands the new state to one protected hook:
  - `Carbon.#commit(zdt)` replaces `#zdt` on `this` and returns `this` (mutable).
  - `CarbonImmutable.#commit(zdt)` returns `new CarbonImmutable(zdt, settings, factory)` (immutable).
- The same pattern applies to `CarbonPeriod` / `CarbonPeriodImmutable`. `CarbonInterval` is **mutable only**, as in Carbon. **[measured]** `$i->add()`, `->times()` and `->hours(5)` return the same object.

**Why.** Mutable/immutable parity comes from one hook, so the two classes cannot drift. The pure core is the part a future Rust port re-implements against the same fixtures (D-21). There is no monolithic `Carbon.ts`. Each core module stays small, and the class file only delegates.

**Rejected.** A Proxy-based immutability wrapper (slow, poor typing). Two independent class implementations (guaranteed drift).

---

## D-03 Precision: nanosecond storage, microsecond-compatible behaviour by default

**Context.** PHP `DateTime` stores microseconds. Temporal stores nanoseconds. Carbon's observable behaviour depends on µs, for example `endOfDay()` → `23:59:59.999999` and `format('u')` with 6 digits.

**Decision.**
- Storage is always Temporal nanoseconds.
- A `precision` setting: `'microsecond'` (**default**, PHP parity) or `'nanosecond'`.
  - In `'microsecond'` mode, inputs carrying more than 6 fractional digits are truncated, exactly as PHP truncates. `endOf*` sets `.999999000`, and every computation that PHP performs in µs (diff interpolation, `average()`, interval cascades) runs on µs integers.
  - In `'nanosecond'` mode, `endOf*` uses `.999999999` and sub-µs input is preserved. This is a documented TS extension, outside the PHP parity guarantee.
- New TS-only members: `nanosecond()`, `setNanosecond()`, `addNanoseconds()` and related. They are labelled as extensions in the API reference.

---

## D-04 PHP magic properties are exposed as methods ⚑ REVIEW

**Context.** Carbon exposes **214 magic properties** on dates **[source]**, for example `$d->year`, `$d->daysInMonth`, `$d->dayName` and `$d->timezoneName`. Writable ones (`$d->year = 2020`) mutate, and on CarbonImmutable they throw `ImmutableException`. Most of these names are **also** Carbon methods. **[source]** `year()`, `daysInMonth()`, `weekOfYear()`, `dayOfYear()`, `timezone()` and others all exist as getter/setter methods. A JS class cannot have a property and a method with the same name.

**Decision.** Every Carbon magic property becomes a method:
- read: `d.year()`, `d.dayName()`, `d.daysInMonth()`
- write (where writable): `d.year(2020)` follows the D-02 mutability hook. On CarbonImmutable it returns a new instance; it does not throw.
- generic access: `d.get('year')`, `d.set('year', 2020)`, including Carbon's `set(array)` form `d.set({ year: 2020, month: 5 })`.

**Alternatives.**
| Option | Pros | Cons |
|---|---|---|
| **A. All as methods (chosen)** | One rule, no collisions, Carbon method signatures preserved, TS flags `d.year` used as a number | Laravel habit `$d->year` → `d.year()` |
| B. Properties for names with no method twin (`dayName`, `timezoneName`…), methods otherwise | Closer to PHP for about 20 names | Two rules to memorise; violates spec §17 "no multiple ways" |
| C. Getter properties, with setters renamed (`d.year` read, `d.setYear(v)` write) and Carbon's `year(v)` methods dropped | `d.year` reads naturally | Breaks ~250 Carbon method signatures; loses getter/setter methods that Carbon documents |

**Please approve A or pick B/C.** *(Approved A, 2026-12-25.)*

**CarbonInterval naming (M3).** PHP DateInterval's native fields stay as properties with their PHP names (`y m d h i s f`), with two exceptions: `$invert` becomes `inverted`, because `invert()` is a Carbon method; and `$days` becomes `daysTotal`, because `days()` is a Carbon method. `days()` with no argument reads `d`, like `dayz()`.

---

## D-05 Magic methods become generated, real, typed methods

**Context.** **[source]** About 595 of CarbonImmutable's 1,003 methods exist only through `__call`. The resolution chain is in `Traits/Date.php` `__call`: callPlusOrMinus → callDiffAlias → callHumanDiffAlias → callRoundMethod → callIsMethod → callModifierMethod → callPeriodMethod → callGetOrSetMethod → callMacroMethod. Examples: `addMonthsNoOverflow`, `isSameQuarter`, `floorHours`, `minutesUntil`, `diffInUTCWeeks`, `shortRelativeToNowDiffForHumans`, `millisecondOfCentury`.

**Decision.** A build-time generator (`tools/codegen/`) reads unit tables. The tables are themselves derived from Carbon's own `@method` docblocks via `specification/api-inventory.json`. The generator emits `src/generated/*.ts` containing real prototype methods. Each method delegates to a core function, for example `addMonthsNoOverflow(v = 1, anchorDay) { return this.addUnit('month', v, OverflowMode.NoOverflow, anchorDay); }`. The generated files are committed. CI fails if regenerating them produces a diff.

**Why.** Full autocomplete and type checking. No `Proxy`: it would cost performance on every call, defeat TypeScript, and break `instanceof`/devtools. Each generated method is a one-line delegate, so the bundle cost is small. **[assumption]** The byte cost will be measured in M2.

**Implementation note (M2).** The generator (`tools/codegen/generate.mjs`) emits `src/generated/magic.ts`: typed family tables plus an interface augmentation of `CarbonBase`, so every generated method is typed and autocompleted. `src/carbon/methods/magic.ts` installs one small delegate per table row at module load; hand-written implementations take precedence. Result: all 595 `@method` entries are accounted for (546 generated, 49 hand-written, `UNMAPPED` = 0, checked by a unit test). The `*Until` family (needs CarbonPeriod, M3) and the `*DiffForHumans` family (needs localization, M4) are tabled but deliberately **not** installed or typed until then. No placeholders are shipped.

**Case-insensitivity.** PHP method names are case-insensitive. JS's are not. The build emits documented spellings plus the explicit aliases Carbon documents (`isUTC`/`isUtc`, `diffInUTC*`). Other casings are not provided. This is a documented difference.

---

## D-06 End-of-unit precision

Covered by D-03. `endOf*` returns `.999999` in microsecond mode (default) and `.999999999` in nanosecond mode.

---

## D-07 Month/year overflow: Carbon's algorithm, never Temporal defaults

**Context.** Temporal's `add({months:1})` uses `overflow: 'constrain'` by default, so 2024-01-31 → 2024-02-29. **[measured]** Carbon's default **overflows**: 2024-01-31 `addMonth()` → **2024-03-02**, and 2024-02-29 `addYear()` → **2025-03-01**. **[measured]**

**Decision.** Calendar-unit arithmetic (month, quarter, year, decade, century, millennium) is implemented in `src/core/arithmetic/overflow.ts`. It reproduces Carbon's `addUnit`/`setUnit` logic with modes `Overflow | NoOverflow | AnchorDay` (`OverflowMode` enum, Carbon 3.x). The default comes from the `monthOverflow`/`yearOverflow` settings (default `true`, as in Carbon). Temporal is used only with explicit `overflow: 'constrain'` on a first-of-month date, followed by explicit day re-application. The result never depends on an implicit Temporal default. Fixtures cover Jan 31 ± n months, Feb 29 ± n years, negative arithmetic, anchor days and float units.

---

## D-08 DST gaps/overlaps: `disambiguation: 'compatible'`, with fixture verification

**Findings [measured]** (PHP 8.5.13 + tzdb 2026.6 versus native Temporal):

| Case | PHP Carbon | Temporal `'compatible'` |
|---|---|---|
| America/New_York 2026-03-08 02:30 (gap) | 03:30 −04:00 | 03:30 −04:00 |
| America/New_York 2026-11-01 01:30 (overlap) | 01:30 −04:00 (earlier offset) | 01:30 −04:00 |
| Europe/London 2026-03-29 01:30 (gap) | 02:30 +01:00 | (to be fixture-tested) |
| NY 2026-03-07 12:00 `addDay()` | 2026-03-08 12:00 −04:00 (23 h elapsed) | same |
| NY 2026-03-07 12:00 `addHours(24)` | 2026-03-08 13:00 −04:00 | same |

**Status (M2).** `'compatible'` is in use and matches PHP on every DST fixture so far: gaps and overlaps in America/New_York, Europe/London, Australia/Sydney and Asia/Karachi for 9 operations × 6 dates (`tests/fixtures/cases/arithmetic.json`). A literal port of timelib's `do_adjust_timezone` (which also consults the previous DST flag) remains a fallback if a fixture ever diverges.

**Decision.** Wall-clock resolution uses `disambiguation: 'compatible'` and `offset: 'prefer'` when re-zoning. Calendar units (day, week, month…) are applied to wall-clock fields. Fixed units (hour and smaller) are applied to the instant. Two matching probes are **not** proof of general equivalence. PHP's timelib has known quirks around `modify()` with times inside transitions. The fixture suite must include gap/overlap cases for UTC, Asia/Karachi (historical +05:30 → +05:00 in 1951 **[measured]** in Temporal), Europe/London, America/New_York, and a southern-hemisphere zone. Any divergence found is recorded in API-COMPATIBILITY.md §5.

---

## D-09 Configuration scope: factories own settings; statics delegate to a default factory

**Context.** Carbon 3 already deprecates most global static setters. **[source]** `useStrictMode`, `useMonthsOverflow`, `useYearsOverflow`, `setToStringFormat`, `setWeekendDays`, `setMidDayAt`, `serializeUsing`, `setHumanDiffOptions` and others carry `@deprecated` and point users to factory settings. The specification (§3.6, §16, §26.8) requires that there be no uncontrolled global mutable configuration.

**Decision.**
- `FactoryImmutable` / `Factory` hold settings, test clock, macros, translator and target class. Each date keeps a reference to its factory, so derived dates inherit its configuration, as Carbon's `transmitFactory` does.
- Static methods (`Carbon.now()`, `Carbon.setTestNow()`, `Carbon.macro()`…) delegate to the **active factory**: the innermost scoped one (`withFactory(f, fn)`, `withTestNow(...)`) else the module default (`FactoryImmutable.getDefaultInstance()`).
- Instance-level `settings({...})` overrides apply per instance, as in Carbon. The accepted keys come from `Options::settings()` **[source]**: `strictMode, monthOverflow, yearOverflow, humanDiffOptions, toStringFormat, toJsonFormat, locale, timezone, innerTimezone, macros, genericMacros, formatFunction, translator`. TS adds `precision` (D-03) and `weekStartsAt`/`weekendDays` (explicit overrides).
- The deprecated static setters are **not provided** (D-23). Configuration goes through factory instance methods (not deprecated in Carbon) or `settings({...})`.

---

## D-10 Free-form parsing: port PHP's documented grammar; strict and lenient modes ⚑ REVIEW (scope)

**Status (Milestone 6).** Differentially tested on 4,438 inputs with PHP as the oracle: `parse` (215), `parse-corpus` (1,223, every php.net format family and their combinations), and `parse-random` (3,000 seeded combinations). All are identical. The corpora found 12 porting errors, fixed against timelib's own sources (`parse_date.re`, `tm2unixtime.c`); see handoff.md M6. Carbon's test-clock path (`mockConstructorParameters`, two-base `hasRelativeKeywords`) is ported exactly.

**Context.** `parse()`, `make()`, `modify()`, `new Carbon(string)` and `CarbonInterval::createFromDateString()` rely on PHP's **timelib** parser (strtotime grammar). JS has no equivalent. `Date.parse` is implementation-defined and must not be used. **[measured]** `parse('last day of next month')` with now = 2026-01-15 10:00 → `2026-02-28 10:00:00`.

**Decision.**
- `src/parsing/timelib/` is a hand-written tokenizer and parser for the grammar documented on php.net "Supported Date and Time Formats": time formats, date formats, compound formats (ISO 8601, RFC 2822, SQL, `@timestamp`, EXIF, WDDX…) and relative formats (`+1 week 2 days`, `next monday`, `last day of`, `first sat of July 2026`, `noon`, `tomorrow`, `ago`, ordinals, `weekday(s)`).
- Semantics are applied in timelib's order: absolute fields, then relative deltas, then "first/last day of" and weekday behaviour.
- Anything the parser cannot consume completely throws `InvalidFormatError`. It never falls back to `Date.parse`, and never guesses.
- `parse(..., { strict: true })` (TS option) accepts only ISO 8601 / RFC 3339 / RFC 2822 / SQL formats. This is the "strict and permissive parsing modes" required by spec §4.
- Differential testing: a generated corpus of several thousand strings, run through PHP to produce JSON fixtures (`tests/fixtures/parse/*.json`). The PHP result can be a value or an error, and both are recorded.
- Status in the API matrix stays **Partial** until the corpus passes 100% for the documented grammar. Undocumented timelib behaviours are out of scope and are listed in API-COMPATIBILITY.md as known gaps.

**Review point.** This is the largest single module and the highest risk (see IMPLEMENTATION-PLAN risks). Is the scope "documented php.net grammar, differential-tested" acceptable?

---

## D-11 Differences: reproduce Carbon/timelib algorithms, not `Temporal.until`

**Context [source].** Carbon 3 `diffIn*` returns **signed floats**. It is negative when the argument is earlier: **[measured]** `2024-01-01 → diffInDays('2023-12-25') = -7`. Month and year values interpolate the remainder between floor and ceil anchors: **[measured]** `diffInMonths('2024-01-01','2024-02-15') = 1.4827586206897`, i.e. 1 + 14/29 (Feb 2024 = 29 days, 14 days elapsed of 29). Both dates convert to UTC when timezone **names** differ, or when `utc=true`. `diff()` returns a CarbonInterval with PHP `DateTime::diff` component semantics (timelib day-borrowing, `days` total).

**Decision.**
- `diffIn*` is a straight port of `Traits/Difference.php`, building on our own `add*` (D-07) and `diffInMicroseconds`.
- `diff()` / `diffAsCarbonInterval()` port timelib's `timelib_diff` (y/m/d/h/i/s/f/invert/days), including its wall-clock versus UTC handling for same-zone and different-zone pairs.
- `Temporal.until` is **not** used for observable results. Its balancing rules differ from timelib's day-borrowing. It may be used internally for cross-checks in tests.
- Floating-point: PHP prints floats with `precision=14` in `echo`. Fixtures are produced with `serialize_precision=-1` (round-trip exact doubles). Tests compare with exact equality where PHP's arithmetic order is reproduced, and otherwise with a ≤ 1 ULP tolerance, which is documented.

---

## D-12 Timezone abbreviations and locations: generated datasets

**Context.** Carbon formats `T` as **`PKT`** for Asia/Karachi. **[measured]** `Intl.DateTimeFormat` short names give **`GMT+5`** for Karachi but **`BST`** for London. **[measured]** Temporal exposes no abbreviations. `listAbbreviations()`, `getLocation()` and `listIdentifiers(PER_COUNTRY)` need tzdata tables that JS hosts do not expose.

**As implemented (Milestone 5).** `tools/data/extract-tz.php` (PHP 8.5.13, timezonedb 2026.6) → `tools/data/tz-raw.json` (not committed, 1.1 MB) → `tools/data/build-tz.mjs` → `src/data/tz.json` (314 KB measured, 48 KB gzipped). It holds abbreviation + DST flag by instant for 598 zones (148 aliases deduplicated), the repeating rule after 2037 keyed by offset, PHP's abbreviation list, locations, identifier groups and the `timezone_name_from_abbr('', offset, dst)` table. Node loads it on first use (`dist/data/tz.json`). Other runtimes use `import 'radiocarbon/data/tz'`, which writes to a `globalThis` registry. Without it, `T` falls back to Intl and the list/location methods throw `UnsupportedOperationError`. Offsets always come from the Temporal engine; when the engine's tz database differs from PHP's (Node 24: tzdata 2026c vs 2026.6; backzone history), offsets differ while abbreviations match. These cases are documented one by one in the `timezone` fixture area.

**Original decision.**
- `tools/data/extract-tz.php` generates `data/tz-abbreviations.json`: zone → list of (from-instant, abbr, offset, isDst), from PHP `getTransitions()`, compacted. It also generates `data/tz-locations.json` from `getLocation()` and `listIdentifiers(PER_COUNTRY)`.
- These ship as **separate optional entry points** (`radiocarbon/data/tz-abbreviations`, `radiocarbon/data/tz-locations`). Without them, `format('T')` falls back to Intl short names, and the docs list the divergence. `getLocation()`/`listAbbreviations()` throw `UnsupportedOperationError`. They never return fabricated data.
- Dataset sizes are to be measured in M2. They are not estimated here.

---

## D-13 Localization: Carbon locale data ported by script; Symfony-compatible message selection

**Findings [source/measured].** 824 locale files in `src/Carbon/Lang`. 702 inherit from a parent via `require`. **76 contain PHP closures** (ordinal, plural or calendar logic, e.g. `fr`, `ru`, `ar`, `pl`, `de`, `en`). Messages use Symfony pipe plural syntax (`'ایک سال|:count سال'`), explicit intervals (`{0}`, `[2,Inf]`), `:count`/`:time` placeholders, and keys such as `diff_yesterday_regexp`, `period_recurrences`, `alt_numbers`, `months_standalone`, `months_regexp`.

**Decision.**
- `tools/locales/convert.php` evaluates each locale file in PHP. It resolves inheritance and serialises all non-closure data to `src/locales/data/<id>.json` (or `.ts`). Every closure is listed in `tools/locales/closures-todo.json`.
- Closures are hand-ported to TS (`src/locales/functions/<id>.ts`). Each one is verified by fixtures: the PHP closure is run over 0…200 and edge inputs, and its outputs are compared.
- **Message selection** reproduces Symfony `TranslatorTrait`: interval syntax plus pipe forms indexed by **Symfony's legacy per-language plural index table**. `Intl.PluralRules` is **not** used for selection, because Symfony's index order differs from CLDR category order for several languages, and Carbon's strings are written for Symfony's order. **[source]** symfony/translation-contracts.
- `Intl` is used where Carbon itself does not define behaviour (e.g. TS-only `toLocaleString()` helpers). It is never used to replace Carbon locale strings.
- Each locale is a separate module for tree-shaking. Registration is explicit (`registerLocale(fr)`) or lazy (`setLocaleLoader(id => import(...))`). English (`en`) is bundled by default.
- **Compatibility matrix** (`docs/locales.md`, generated). Per locale: data ported (yes/no), closures ported (n/m), fixture pass rate. A locale is claimed as supported only at 100% fixture pass.

**As implemented (Milestone 4).**
- `tools/locales/convert.php` includes every Lang file, flattens keys like Symfony's `ArrayLoader` (`months.0`), writes closures as `{"$fn": "<file>:<line>"}` references and infinite floats (Thai eras) as `{"$float": "INF"}`. The output is `src/locales/data/<id>.json` (824 files, 3.7 MB measured). Encoding errors fail the run (`JSON_THROW_ON_ERROR`) after a silent empty `th.json` was found in M4.
- 142 distinct closures are hand-ported in `src/locales/functions/<locale>.ts`, indexed by `tools/locales/build-fn-index.mjs`. `tools/locales/eval-closures.php` runs each PHP closure over its domain (47,504 inputs). `tests/unit/locale-closures.test.ts` requires identical output. PCRE-specific details were ported explicitly: `/u` word boundaries, ASCII `\s`, and `$` before a final newline.
- **Loading.** `en` is bundled. On Node, other locales are read synchronously from `dist/locales/data/<id>.json` the first time they are used (`process.getBuiltinModule('node:fs')`). Elsewhere, `import 'radiocarbon/locales/<id>'` stores the data in a `globalThis` registry (`Symbol.for('radiocarbon.localeData')`) shared by every copy of the library, and `setLocaleLoader()` installs a custom synchronous loader. Loading stays synchronous because Carbon's API (`locale()`, `setLocale()`) is synchronous. Custom ids are normalised at registration, as `setLocale()` would ask for them.
- **Translator.** Carbon `AbstractTranslator` semantics: construction in "initializing" mode (an unknown locale is kept, untranslated), normalisation, the `me`/`scr` aliases, macro-language loading for unknown regional tags, singleton eviction, and `auto` (from `Intl`'s default locale, scored like Carbon's `compareChunkLists`). Fallback catalogues follow Symfony `LocaleFallbackProvider`: parents.json, then the tag minus its last subtag, then the configured fallbacks. The reference PHP has `intl` (`locale_parse`), which gives the same result for underscore tags. Only loaded locales contribute messages.
- PCRE fragments from locale data (`*_regexp`, unit words) are converted by `src/i18n/pcre.ts`. A `{` that does not open a valid quantifier, and a stray `}`/`]`, are escaped, because PCRE reads them literally and JS `u`-mode rejects them (found in `br` and `el`). `preg_quote` escapes only JS syntax characters.

---

## D-14 Serialization

**As implemented (Milestone 5).** The envelope keeps what Carbon's `__serialize()` keeps: the wall date with µs, timezone type and name, and the locale only with a local translator. It adds `epochNs` (exact restore, D-24 #8) and the class name. Settings are not serialized, matching Carbon. Values that are functions (a closure filter on a period, a stepped interval) make `serialize()` throw instead of being dropped. `fromSerialized()` also reads PHP `serialize()` strings of `Carbon\Carbon` / `Carbon\CarbonImmutable`, as PHP does: it refuses another class. Intervals, periods and timezones get the same envelope (PHP only has its native `serialize()` for them).

**Original decision.**

- `toJSON()` follows Carbon: by default the ISO 8601 UTC string with microseconds, e.g. **[measured]** `"2026-01-01T10:00:00.123456Z"`. It is overridable per factory/instance (`toJsonFormat`/`serializeUsing`).
- `serialize()` / `Carbon.fromSerialized()` (TS format): a versioned JSON envelope `{ "$carbon": 1, "epochNs": "…", "tz": "Asia/Karachi", "locale": "en", "class": "Carbon" | "CarbonImmutable", "settings": {...} }`. It is lossless for the instant (ns), tz id and locale.
- PHP `serialize()` byte strings and `__set_state` are not supported (Replaced; see inventory).
- `CarbonInterval`/`CarbonPeriod` get equivalent `toJSON`/envelope forms.

---

## D-15 Test clocks: scoped, async-aware

**As implemented (Milestone 5).** `withTestNow()` runs the callback in an `AsyncLocalStorage` scope when the runtime has one (Node, Bun, Deno; `process.getBuiltinModule('node:async_hooks')`). Concurrent async callbacks keep their own clock, and a `setTestNow()` inside a scope changes that scope only. Elsewhere the value is set and restored. `setTestNowAndTimezone()` ports Carbon's default-timezone switching, measured in §7 of measured-behaviours. `sleep()` is async and advances a frozen clock. `radiocarbon/testing` is a thin wrapper over the main entry (`travelTo`, `travelBack`, `withTestNow`), so it shares the default factory in both ESM and CJS.

**Original decision.**

- The clock abstraction is `interface Clock { now(): Temporal.Instant }`. Factories hold a clock. `setTestNow` sets a frozen or callback clock on the active factory.
- `withTestNow(date, fn)` / `factory.withTestNow` scope the change and restore it in `finally`. When `fn` returns a promise, the scope lasts until it settles.
- Async isolation: on Node, scope propagates through `AsyncLocalStorage`. In browsers, through the scope stack. Concurrent async scopes in a browser are documented as unsupported, so per-test factories are recommended there.
- Carbon's synchronous `sleep()` cannot block in JS, so it becomes `async sleep()`. Under a test clock it advances the clock synchronously, as Carbon does.
- `travelTo` / `travelBack` (named in spec §16) are Laravel helpers, not Carbon. They are provided as documented aliases in `radiocarbon/testing`: `travelTo(d) = setTestNow(d)`, `travelBack() = setTestNow(null)`.

---

## D-16 Period iteration safety

- `CarbonPeriod` implements `[Symbol.iterator]` as a lazy generator, and also keeps Carbon's `current/key/next/rewind/valid`.
- Endless periods (no end and no recurrences) iterate lazily. Eager operations (`toArray`, `count`) throw `EndlessPeriodError`, which mirrors Carbon's own `EndLessPeriodException("Endless period can't be converted to array nor counted.")` (**[source]** `CarbonPeriod.php:1697`). TS applies the same guard to `last()` and spread.
- Filter safety: Carbon's `NEXT_MAX_ATTEMPTS` (1000), `END_MAX_ATTEMPTS` (10000) and `PeriodFilterSafetyException` are reproduced (**[source]** `CarbonPeriod.php:238-245, 2017, 2418-2435, 2712`). TS adds a configurable `maxIterations` option (default 1,000,000; **[assumption]**, to be reviewed) as an extra guard on eager operations over very long finite periods.
- Zero or negative intervals that would never progress throw `InvalidPeriodError`, mirroring Carbon's `InvalidIntervalException`.

---

## D-17 Timezone database versions in tests

**[measured]** PHP 8.5.13 bundles tzdb **2026.6**. Node 24.21.0 reports ICU tz **2026c** (ICU 78.3). These differ. Historical or future rule changes between versions can change expected outputs.

**Decision.** Every fixture file records `tzdb_version` and `carbon_version`. Fixtures touching zones whose rules changed between the two versions are tagged. The test runner skips them, with a visible "tzdb mismatch" report rather than a pass or a silent skip, when host and fixture versions differ. Asia/Karachi, Europe/London, America/New_York and UTC fixtures prefer dates whose rules are stable across both versions, with explicit separate historical-change tests.

---

## D-18 Packaging

**As implemented (Milestone 6).**
- Each entry has separate ESM (`.js` + `.d.ts`) and CommonJS (`.cjs` + `.d.cts`) conditions. The `.d.cts` files are generated from the `.d.ts` files with relative specifiers, including `declare module` augmentations, rewritten to `.cjs`. `typesVersions` covers `moduleResolution: node`. `arethetypeswrong` reports no problems.
- Public class names are pinned (`src/core/classNames.ts`), and the build keeps names: `serialize()` and error messages use them, and application minifiers would otherwise rename them.
- `radiocarbon/testing` is a thin wrapper over the main entry, so it shares the default factory in both module systems.
- `tools/release/check-package.mjs` installs the packed tarball in a clean project. It runs ESM and CJS smoke tests, a minified application bundle, and TypeScript 5 and 7 consumers.

- Language: TypeScript 5.x, `strict: true`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`. No `any` in public types except macro argument bags, where it is documented.
- Output: ESM (primary) and CJS (via dual build), `.d.ts`, `sideEffects: false` except locale registration modules.
- Entry points: `radiocarbon` (default, polyfill-capable), `radiocarbon/native`, `radiocarbon/locales/<id>`, `radiocarbon/testing`, `radiocarbon/data/*`.
- Runtime dependencies: **one**, `temporal-polyfill` (purpose: Temporal implementation where native is missing or incomplete). Nothing else.
- Dev tooling: Vitest (tests), tsup (JS bundling), typescript (type check and `.d.ts` via `tsc -p tsconfig.build.json`, because TypeScript 7 has no JS API for tsup's dts plugin; measured in M2), `@js-temporal/polyfill` (engine matrix). Planned: ESLint, fast-check, tinybench. All dev-only.
- `sideEffects` lists the source and dist files that augment prototypes or install the engine (measured in M2: `"sideEffects": false` made esbuild drop the method-group imports).
- **Package name:** **`radiocarbon`** (owner decision 2026-12-25; unregistered on npm when checked that day). Public class names keep Carbon's names: `import { Carbon, CarbonImmutable, CarbonInterval, CarbonPeriod } from 'radiocarbon'`.
- Support baseline: Node ≥ 20 LTS with polyfill, native on Node ≥ 26; evergreen browsers. Safari is via polyfill until native support is verified.

---

## D-19 Error model

A typed hierarchy under `CarbonError extends Error`. Each class carries a stable `code` string so that Rust/other ports can map the same codes:

| TS error | Carbon equivalent | Code |
|---|---|---|
| `InvalidDateError` | `InvalidDateException` | `INVALID_DATE` |
| `InvalidFormatError` | `InvalidFormatException` | `INVALID_FORMAT` |
| `InvalidTimeZoneError` | `InvalidTimeZoneException` | `INVALID_TIMEZONE` |
| `InvalidIntervalError` | `InvalidIntervalException` | `INVALID_INTERVAL` |
| `InvalidPeriodError` | `InvalidPeriodDateException`, `InvalidPeriodParameterException` | `INVALID_PERIOD` |
| `InvalidLocaleError` | (TS strict-locale mode) | `INVALID_LOCALE` |
| `UnknownUnitError` | `UnknownUnitException`, `UnitException` | `UNKNOWN_UNIT` |
| `UnknownGetterError` / `UnknownSetterError` | same names | `UNKNOWN_GETTER` / `UNKNOWN_SETTER` |
| `UnknownMethodError` | `UnknownMethodException`, `BadMethodCallException` | `UNKNOWN_METHOD` |
| `ImmutableError` | `ImmutableException` | `IMMUTABLE` |
| `OutOfRangeError` | `OutOfRangeException` | `OUT_OF_RANGE` |
| `UnsupportedOperationError` | (TS: data module absent, mixed-sign Duration…) | `UNSUPPORTED` |
| `EndlessPeriodError` | `EndLessPeriodException` | `ENDLESS_PERIOD` |
| `PeriodFilterSafetyError` | `PeriodFilterSafetyException` | `PERIOD_FILTER_SAFETY` |
| `EngineUnavailableError` | (TS) | `ENGINE_UNAVAILABLE` |

Carbon 3.16.1 defines 31 exception classes in `src/Carbon/Exceptions` **[source]**. The remaining ones (`BadComparisonUnitException`, `BadFluentConstructorException`, `BadFluentSetterException`, `InvalidCastException`, `InvalidTypeException`, `NotACarbonClassException`, `NotAPeriodException`, `NotLocaleAwareException`, `ParseErrorException`, `UnitNotConfiguredException`, `UnreachableException`, `UnsupportedUnitException`) are mapped one-to-one in M2, using the same naming rule (`…Exception` → `…Error`).

---

## D-20 Public input types

`DateInput = CarbonInterface | Date | Temporal.ZonedDateTime | Temporal.Instant | Temporal.PlainDateTime | Temporal.PlainDate | string | number | null | undefined`. Number means a Unix timestamp in **seconds** (Carbon convention). For ms use `createFromTimestampMs`.
`TimeZoneInput = CarbonTimeZone | string | number`. Number means an hour offset (Carbon convention).
`IntervalInput = CarbonInterval | Temporal.Duration | Temporal.DurationLike | string` (ISO 8601 or Carbon `"1 day"` grammar).
`UnitInput = Unit | 'year' | 'years' | …`, a string-literal union generated from Carbon's unit list.

---

## D-21 Testing and compatibility strategy

**As implemented (Milestone 6).** 47,983 PHP-generated fixture cases in 15 areas, 135 unit tests, closure parity for 142 locale functions, release checks (package, types, examples, bundle size). No property-based testing library is used: the seeded `parse-random` area plays that role, with PHP as the oracle.

1. **Unit tests** (Vitest) per core module and per public method, covering the edge cases in spec §19.
2. **Compatibility fixtures** (spec §20). `tools/fixtures/generate.php` runs operation specs through PHP Carbon 3.16.1 and writes JSON `{operation, receiver, args, settings, expected | expectedError, carbon_version, tzdb_version}`. A TS runner replays them. **Expected values are only ever produced by PHP**: none are hand-written.
3. **Property tests** (fast-check): invariants such as mutable/immutable equivalence, `add(n).sub(n)` round-trips where Carbon guarantees them, and comparison transitivity.
4. **Engine matrix**: native, `temporal-polyfill`, `@js-temporal/polyfill`.
5. **Type tests** (`tsd`/`expect-type`) for overloads, generics and macros.

---

## D-22 Rust portability

- Language-independent behaviour lives in `specification/`: `api-inventory.json` (generated), operation specs (`specification/operations/*.md`: inputs, outputs, mutation, defaults, errors, tz semantics, precision, overflow, edge cases) and the shared JSON fixtures.
- The core avoids JS-specific behaviour: no reliance on `Date`, no float-formatting quirks (explicit formatting), integer µs/ns arithmetic via `bigint` where precision matters.

---

## D-23 Deprecated Carbon members are dropped (owner decision 2026-12-25)

Every member marked `@deprecated` in Carbon 3.16.1 is left out. The list comes from a grep of the source, cross-checked against the Reflection flag:

| Dropped | Where | Replacement |
|---|---|---|
| `addRealUnit`, `subRealUnit` | dates | `addUTCUnit`, `subUTCUnit` |
| static `useStrictMode`, `useMonthsOverflow`, `resetMonthsOverflow`, `useYearsOverflow`, `resetYearsOverflow`, `setToStringFormat`, `setWeekendDays`, `setMidDayAt`, `serializeUsing`, `setHumanDiffOptions`, `enableHumanDiffOption`, `disableHumanDiffOption` | Carbon, CarbonImmutable, CarbonInterval, CarbonPeriod statics; Factory magic `setMidDayAt` | the same-named **Factory instance methods** (not deprecated in Carbon), or `settings({...})`. Midday is fixed at 12:00, as Carbon's deprecation note advises |
| public `$start`, `$end`, `$current`, `$interval`, `$recurrences`, `$include_start_date`, `$include_end_date` | CarbonPeriod (`Traits/DeprecatedPeriodProperties.php`) | `getStartDate()`, `getEndDate()`, `current()`, `getDateInterval()`, `getRecurrences()`, `isStartIncluded()`, `isEndIncluded()` |
| `diffInReal*`, `floatDiffIn*` magic aliases | `__call` (trigger `E_USER_DEPRECATED`) | `diffInUTC*`, `diffIn*` |

Static **getters** that are not deprecated (`isStrictModeEnabled`, `shouldOverflowMonths`, `getHumanDiffOptions`, `getMidDayAt`, `resetToStringFormat`…) are kept and read the active factory.

## D-24 Deliberate deviations found while porting (Milestone 2)

Each one was found by reading Carbon 3.16.1 source and/or measuring it, and is recorded in API-COMPATIBILITY §5:

| # | Carbon 3.16.1 behaviour (measured) | radiocarbon | Reason |
|---|---|---|---|
| 1 | `$d->year()` with no argument **sets the year to 0** (the magic method is a setter; reads use the `->year` property) | `d.year()` returns the year | D-04 removes the properties, so the no-argument form must read |
| 2 | Documented getters `centuryOfMillennium`, `decadeOfCentury`, `centuriesInMillennium` (and similar) throw `UnknownGetterException` (no `diffInDecades`/`diffInCenturies`) | Implemented with the documented meaning (`diffInDecades = diffInYears/10`…) | Carbon's own docblocks advertise them; throwing would be a reproduced bug |
| 3 | `diffInUTCMicros`, `diffInUTCMillis`, `diffInUTCCenturies`… are listed in `@method` but do not resolve | Implemented (`micros` → microseconds etc.) | Same reasoning |
| 4 | `settings()` on CarbonImmutable writes the local settings onto the receiver itself | Returns a new instance | Immutability guarantee (spec §3.2) |
| 5 | PHP `toString()` (Carbon method) prints a JS-Date-like string, while `__toString` uses `toStringFormat` | `toString()` follows `__toString` (JS string conversion calls `toString`). The JS-Date-like format becomes `toJsDateString()` (Milestone 4, together with isoFormat) | JS language |

| 6 | `CarbonPeriod::equalTo()` against a period without an end date raises a PHP `TypeError` (`Carbon::eq(null)`) | returns `false` | PHP type-system artefact |
| 7 | `locale()` on `CarbonImmutable` and `CarbonPeriodImmutable` assigns the translator on the receiver and returns `$this` (measured: `$d === $d->locale('fr')`, and `$d->dayName` becomes French) | returns a copy; the receiver is unchanged. `Carbon` and `CarbonInterval` change in place, as in PHP | Immutability guarantee (spec §3.2), as #4 |
| 8 | `fromSerialized()` re-parses the wall time, so the second 01:30 of a DST fall-back day comes back one hour early (measured, §6 of measured-behaviours) | the envelope also stores `epochNs`; the instant is restored exactly. PHP-format input is still read like PHP (wall time + zone) | Restoring a different instant is a PHP bug, not Carbon semantics |
| 9 | `startOfTime()` / `endOfTime()` use years ±1.1×10¹⁸ | the earliest / latest instant Temporal can represent (-271821-04-20T00:00Z, +275760-09-13T00:00Z); `isStartOfTime()` / `isEndOfTime()` behave as in PHP (only the returned value, cleared by any copy) | Temporal's range is ±271,821 years |
| 10 | Inside a macro called statically, `$this` is unset (PHP binds the closure to the class scope only) | `this` is the class; `Class.context()` is `null` as in PHP | Closest JS equivalent of PHP's static scope |
| 11 | A macro named like a built-in method is accepted but can never be called | rejected with `InvalidArgumentError` at registration (ARCHITECTURE §7) | Turns a silent no-op into an explicit error |
| 16 | `FactoryImmutable::setClassName(Carbon::class)->now()` throws a `TypeError`: `now()` is declared to return `CarbonImmutable` (measured, M7) | returns the configured class, a `Carbon` | A PHP return-type artefact, like #6; the factory does what it was configured to do |
| 15 | `CarbonImmutable::setLocalTranslator()` changes the receiver and returns it (measured, M7) | returns a copy that has the translator | `CarbonImmutable` never changes (same reason as #7) |
| 14 | `CarbonPeriodImmutable::resetDateInterval()` keeps the old interval: it calls `setDateInterval()` on its copy and discards the result (measured) | resets the interval to 1 day, as the mutable class does | A Carbon bug: the method does not do what it is named for |
| 13 | `Translator::getMessages()` returns the nested arrays of the locale file | flattened with dot keys (`months.0`), the form Symfony catalogues use internally; same keys and values | One representation for locale data, custom messages and catalogues (D-13) |
| 12 | `CarbonInterval::toDuration()` throws `InvalidIntervalException` when the interval has years, months, weeks or days (PHP's `Time\Duration` holds only fixed-length units; measured) | converts to `Temporal.Duration`, which holds date units | The JS target type can represent the value; refusing would discard information for no reason |

Reproduced on purpose (Carbon quirks that are well-defined, not bugs to fix): `addUTC*` drops microseconds (`setTimestamp(int)`); `addUTCMicroseconds(1.5)` throws because Carbon re-parses `@ts.µs.5`; negative timestamps apply the µs fraction backwards in that path; `closest()`/`farthest()` return the argument as given (possibly a string); `createFromTimestamp()` returns a `+00:00` offset zone, not `UTC`.

## D-25 Linting with oxlint (M7)

**Decision:** lint with [oxlint](https://oxc.rs/docs/guide/usage/linter) 1.99.0 (pinned), default `correctness` rules, zero warnings allowed (`npm run lint`, part of `npm run check` and CI).

**Evidence:** typescript-eslint 8.77 supports TypeScript `>=4.8.4 <6.1.0`, and its type-aware rules need the TypeScript compiler API. The project uses TypeScript 7.1.2, whose package has no JS compiler API (`ts.createProgram` is undefined; measured). oxlint has no dependency on the TypeScript package.

**Configuration (`.oxlintrc.json`):** two rules are off because they flag intended patterns:
- `no-this-alias`: `let current = this` starts loops that walk to new instances;
- `no-unsafe-declaration-merging`: generated magic methods are declared by interface merging (D-05).

Generated code, locale data and the PHP reference checkout are ignored.

**Findings when introduced:** 49 warnings. Most were unused code and redundant fallbacks. Two were real defects that the test suite had not caught (see handoff M7):
- the timelib rule `timetiny24` was defined but never registered, so `"t10"` or `"2026-06-15T10"` failed to parse;
- reading it led to a second fix: `dateshortwithtime*` read seconds after `.`, where timelib reads only after `:`.

**Revisit:** when typescript-eslint supports TypeScript 7.

## Resolved review questions

All six questions from the M1 review are resolved in the decision record at the top of this file.
