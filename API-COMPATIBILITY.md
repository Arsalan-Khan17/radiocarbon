# API compatibility — Carbon 3.x → TypeScript

Status: **Milestone 1 inventory — accepted 2026-12-25** (deprecated members dropped per TECHNICAL-DECISIONS D-23). No member is implemented yet. The "Reproducible" level is the **target** assessed from Carbon source. It is not a claim of implemented behaviour. The implementation status column is added from M2 onward.

Reference: **nesbot/carbon 3.16.1** (released 2026-12-21), Reflection-dumped under PHP 8.5.13 (tzdb 2026.6).

---

## 1. How this inventory was produced

1. `tools/carbon-reference/` is a Composer project pinning `nesbot/carbon ^3` (resolved: 3.16.1, commit `c4507bf2`).
2. `tools/carbon-reference/dump-api.php` uses PHP Reflection to dump, for 14 Carbon classes and 6 PHP native date classes:
   - every public real method (own, trait-provided, or inherited from PHP natives), with parameter types and defaults, return type, declaring trait/class, docblock summary and `@deprecated` flag;
   - every **magic** method declared by `@method` docblock tags. Carbon resolves these through `__call`/`__callStatic`, and the docblocks are Carbon's own published list (they also drive its IDE helpers and official API reference);
   - every magic property (`@property`, `@property-read`, `@property-write`), public property, constant and enum case.
   → `tools/carbon-reference/api-dump.json` (3.3 MB).
3. `tools/inventory/generate-inventory.mjs` classifies each member using rules (unit families, mutability by return type and class, PHP-runtime hooks). It then applies **hand-written overrides** (`tools/inventory/overrides.mjs`) for every member whose behaviour needed source reading: parsing, timezone data, serialization, translator, clocks and so on.
   → per-class tables in [`docs/api-inventory/`](docs/api-inventory/INDEX.md) and machine-readable [`specification/api-inventory.json`](specification/api-inventory.json).
4. Behaviours that drive decisions were **measured** with `tools/carbon-reference/probe-behaviours.php` → [`docs/research/measured-behaviours.md`](docs/research/measured-behaviours.md).

Regenerate: `php tools/carbon-reference/dump-api.php > tools/carbon-reference/api-dump.json && node tools/inventory/generate-inventory.mjs`.

**Per-member fields recorded** (as requested): original name · purpose (Carbon's own docblock text) · PHP parameters · PHP return type · mutable/immutable behaviour · reproducibility level · proposed TS signature/implementation · behavioural differences/limitations. Each table also records the member's source (trait/class or `magic`) and deprecation.

**Known limitations of the inventory itself**
- Purpose text is Carbon's docblock. 24 CarbonImmutable members have none, so a category label is shown instead.
- Proposed TS signatures for rule-classified rows are **mechanically mapped** from PHP types. `unknown` appears where PHP declares `mixed` or nothing: 362 of 4,174 rows across all classes, including duplicates for Carbon/CarbonInterface/Factory. These are narrowed during implementation. The overrides carry the hand-designed signatures for the important members.
- Methods Carbon handles through `__call` but does **not** list in `@method` docblocks (for example arbitrary `isSameX` units beyond the documented ones, or `floatDiffIn*` deprecated aliases) are covered by the resolution-chain analysis in §4, not by table rows.

---

## 2. Reproducibility levels

| Level | Meaning |
|---|---|
| **Exact** | Same observable result as PHP Carbon for equivalent inputs. Verified by PHP-generated fixtures before being marked done. |
| **Adapted** | Same capability and results. The signature or shape follows JS conventions (e.g. property → method, `Closure` → function, PHP `DateTime` → `Temporal.ZonedDateTime`). The difference is documented in the row. |
| **Partial** | Reproducible for a documented subset. Inputs outside it raise a typed error; they never produce a guessed result. |
| **Replaced** | A PHP-runtime concept (`__call`, `__set_state`, `serialize()` format, Symfony loaders) that has no JS meaning. The *capability* is provided by a different, documented mechanism. |
| **Omitted** | Not provided, with a stated reason. Used only for PHP implementation artefacts that are public by accident, never for difficult features. |

---

## 3. Summary

Counts are from the generated inventory (methods only; properties and constants are listed separately in each document).

| Class | Methods | of which magic | Exact | Adapted | Partial | Replaced | Omitted | Properties | Constants / cases |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Carbon / CarbonImmutable / CarbonInterface ¹ | 1003 | 595 | 770 | 185 | 7 | 14 | 27 | 217 | 73 |
| CarbonInterval | 265 | 117 | 227 | 16 | 1 | 10 | 11 | 23 | 47 |
| CarbonPeriod / CarbonPeriodImmutable ¹ | 271 | 119 | 231 | 18 | 0 | 10 | 12 | 7 | 44 |
| CarbonTimeZone | 26 | 0 | 11 | 4 | 7 | 4 | 0 | 0 | 15 |
| Factory / FactoryImmutable ¹ | 105 | 57 | 55 | 43 | 4 | 2 | 1 | 0 | 0 |
| Translator | 28 | 0 | 14 | 3 | 0 | 9 | 2 | 0 | 1 |
| Language | 22 | 0 | 19 | 3 | 0 | 0 | 0 | 0 | 0 |
| WeekDay / Month / Unit | 8 / 8 / 12 | 0 | 5 / 5 / 9 | 3 / 3 / 3 | 0 | 0 | 0 | 2 each | 7 / 12 / 13 |
| PHP natives (DateTime, DateTimeImmutable, DateTimeZone, DateInterval, DatePeriod) | 79 | — | see [PHP-native-inherited.md](docs/api-inventory/PHP-native-inherited.md) | | | | | | |

¹ Counted on the primary class (CarbonImmutable, CarbonPeriod, FactoryImmutable). Reflection shows the paired classes have the same member set except: `Carbon::createFromImmutable` versus `CarbonImmutable::createFromMutable`; CarbonImmutable's 12 `dateTrait*` aliases (PHP implementation artefacts, Omitted); and Factory lacking `getDefaultInstance/getInstance/get|setCurrentClock/now/sleep`, which FactoryImmutable has.
Omitted rows for CarbonInterval (`baseMixin`, `convertDate`) and CarbonPeriod (`baseDebugInfo`, `baseMixin`, `calculateEnd`) are internal helpers. Factory's 43 Adapted rows are mostly creation methods that PHP routes through `Factory::__call` and TS emits as real methods.

**Members that are not Exact/Adapted, in full:**

| Member(s) | Level | Reason (summary — full text in the inventory row) |
|---|---|---|
| `parse`, `rawParse`, `make` (string path), `modify`, `parseFromLocale`, `new Carbon(string)`, Factory equivalents, `CarbonInterval::createFromDateString` | Partial | Depend on PHP timelib free-form grammar. TS ports the php.net-documented grammar with differential tests (D-10). Partial until parity is shown. |
| `getAvailableLocales`, `getAvailableLocalesInfo` | Partial | Return registered and fully ported locales only. 76 of 824 Carbon locale files contain closures that need hand porting (D-13). |
| `CarbonTimeZone::getAbbr`, `getAbbreviatedName`, `listAbbreviations`, `toRegionName`, `toRegionTimeZone` | Partial | Need a tz abbreviation table that JS hosts do not expose; provided by an optional generated dataset (D-12). |
| `CarbonTimeZone::getLocation`, `listIdentifiers(PER_COUNTRY / ALL_WITH_BC)` | Partial | Need tzdata zone.tab/backward data; optional dataset. Without it they throw `UnsupportedOperationError`; no fabricated values. |
| `__call`, `__callStatic`, `__get`, `__set`, `__isset` | Replaced | Static generation of every dynamic member (D-05). |
| `__serialize`, `__unserialize`, `__wakeup`, `__set_state`, `serialize`, `fromSerialized` | Replaced | Versioned JSON envelope (D-14). |
| `__clone`, `__debugInfo`, `cleanupDumpProperties` | Replaced | `copy()`/`clone()`; `util.inspect.custom`. |
| `CarbonInterval::toDateInterval`, `CarbonPeriod::toDatePeriod` | Replaced | No native DateInterval/DatePeriod in JS; return Carbon objects / Temporal equivalents. |
| Translator `addLoader`, `setConfigCacheFactory` | Omitted | Symfony infrastructure with no JS counterpart; locales are JS modules. |
| Translator `addResource`, `addDirectory`, `removeDirectory`, `setDirectories`, `getDirectories`, `getLocalesFiles` | Replaced | In-memory/async locale registration (D-13). |
| All `@deprecated` members (14 on dates, 9 on CarbonInterval, 9 on CarbonPeriod, Factory `setMidDayAt`, 7 CarbonPeriod public properties) | Omitted | Owner decision 2026-12-25 (D-23); replacements listed per row |
| `dateTrait*` (12), `resolveCarbon`, `baseMixin`, `convertDate`, `baseDebugInfo`, `calculateEnd` | Omitted | PHP implementation artefacts that are public only because of trait aliasing/visibility mechanics; not documented Carbon API. |

---

## 4. Family-level compatibility matrix (Carbon / CarbonImmutable)

| Family | Members (examples) | Count | Level | Implementation approach | Notable differences |
|---|---|---:|---|---|---|
| Calendar arithmetic | `add{Years,Quarters,Months,…}`, `…NoOverflow`, `…WithOverflow`, `…WithoutOverflow`, `…WithNoOverflow`, decades/centuries/millennia | 156 | Exact | Carbon overflow algorithm (D-07) | none intended |
| Elapsed (UTC) arithmetic | `addUTC*`, `subUTC*`, `addRealUnit` (deprecated) | 60 | Exact | Instant arithmetic | none intended |
| Fixed-unit / generic arithmetic | `add`, `sub`, `subtract`, `plus`, `minus`, `addUnit`, `addUnitNoOverflow`, `rawAdd`, hours/minutes/seconds/ms/µs | 15 + part of 156 | Exact | Engine ops | ns extension in nanosecond precision mode |
| Business days | `addWeekday(s)`, `subWeekday(s)`, `nextWeekday`, `previousWeekendDay`… | 4 + modifiers | Exact | Weekend days from factory | |
| Boundaries | `startOf*`/`endOf*` (incl. millennium, millisecond) + `startOf(unit)` | 28 | Exact | core/boundaries | µs/ns end precision (D-03) |
| Boundary predicates | `isStartOf*`, `isEndOf*` (+ `isStartOfTime`) | 28 | Exact | | |
| Rounding | `round/floor/ceil` + 78 unit variants, `roundWeek`… | 81 | Exact | core/rounding | |
| Unit comparisons | `isSame*`, `isCurrent*`, `isNext*`, `isLast*` | 63 | Exact | core/comparison | |
| Comparisons | `eq/ne/gt/gte/lt/lte`, `between*`, `isBetween`, `min/max`, `closest/farthest`, `is(string)` | 25 | Exact | epochNs compare | JS `==` on objects is identity; use `eq()` |
| Predicates | `isToday`, `isWeekend`, `isBirthday`, `isLeapYear`, `isLongIsoYear`, `isDST`, `isUtc`… | 28 | Exact | | |
| Differences | `diffIn*` (signed float, Carbon 3), `diffInUTC*`, `diffInUnit`, filtered, weekdays | 31 | Exact | Port of Difference.php (D-11) | floats compared ≤1 ULP where op order differs |
| `diff()` intervals | `diff`, `diffAsCarbonInterval`, `diffAsDateInterval`, `diffAsDuration` | 4 | Exact / Adapted | timelib_diff port | `diffAsDuration` returns `Temporal.Duration` |
| Human differences | `diffForHumans`, `ago`, `from`, `since`, `fromNow`, `until`, `to`, `toNow`, `timespan`, 8 `short/long…DiffForHumans` | 17 | Exact (per ported locale) | core/humanize + Translator | |
| Period shortcuts | `daysUntil`, `hoursUntil`, …, `range`, `toPeriod` | 17 | Exact | | |
| Unit getters/setters | `year()`, `month(v)`, `setDay()`, `hours()`, `micro()`… | 40 | Exact | | properties → methods (D-04) |
| Unit position / count getters | `dayOfYear`, `weekOfMonth`, `hourOfCentury`…, `daysInMonth`, `weeksInYear`, `minutesInDecade`… | 154 | Adapted | Generated | property → method (D-04) |
| Modifiers | `setDate`, `setTime`, `setISODate`, `setTimezone`, `shiftTimezone`, `next`, `previous`, `nthOfMonth`, `firstOfQuarter`, `average`, `change`, `modify` | 49 | Exact (modify: Partial) | | |
| Creation / parsing | `create*`, `make`, `instance`, `now/today/…`, `createFromFormat`, `createFromIsoFormat`, `createSafe`, `createStrict` | 29 | Exact except parse family (Partial) and JS-input adaptations | parsing/* | `instance()` accepts JS `Date`, Temporal objects |
| Formatting | `format`, `rawFormat`, `isoFormat`, `translatedFormat`, 25 `to*String` presets, `toArray`, `toObject`, `calendar` | 45 | Exact (+ `toDate`/`toDateTime` Adapted) | format/* | `T` token needs tz dataset (D-12) |
| Localization | `locale`, `getTranslated*`, `translate*`, `localeHas*`, `executeWithLocale`, eras | 34 | Exact (2 Partial) | i18n/* | Coverage per locale matrix |
| Settings / statics | `settings`, `getSettings`, `use*Overflow`, `useStrictMode`, `setToStringFormat`, `setWeekendDays`, `getWeekStartsAt`… | 35 | Exact | Factory-scoped (D-09) | deprecated statics act on default factory only |
| Macros | `macro`, `mixin`, `genericMacro`, `hasMacro`, `getMacro`, `resetMacros`, local variants | 8 | Adapted | Factory-scoped registry | typing via declaration merging |
| Testing / clock | `setTestNow`, `getTestNow`, `hasTestNow`, `withTestNow`, `setTestNowAndTimezone`, `sleep`, `getClock` | 7 | Adapted | Scoped clocks (D-15) | `sleep()` is async |

Equivalent family matrices for CarbonInterval and CarbonPeriod are at the top of their inventory documents (category counts are generated).

### 4.1 Magic-call resolution not enumerated in docblocks

`Traits/Date.php::__call` also resolves patterns that the `@method` list does not enumerate exhaustively. The TS generator covers each pattern for the **documented unit set**:

| Resolver | Pattern | TS coverage |
|---|---|---|
| callDiffAlias | `diffIn(Real\|UTC\|Utc)?<Unit>`, deprecated `floatDiffIn*` | `diffInUTC*` generated; `diffInReal*`/`floatDiffIn*` (deprecated in Carbon; they trigger `E_USER_DEPRECATED`) are **not** generated. Listed as intentional omissions of deprecated aliases |
| callIsMethod | `is<DayName>`, `isUtc/isUTC`, `isLocal`, `isValid`, `isDST`, `isSame/Current/Next/Last<Unit>` | all generated |
| callModifierMethod | `set<Unit>`, `<unit>(v)`, `add/sub(UTC\|Real)?<Unit>(s)?(No\|With\|Without\|WithNo)Overflow` | all generated except `addReal*`/`subReal*` magic aliases (deprecated) |
| callPeriodMethod | `<units>Until` | generated |
| callGetOrSetMethod | `<x>(In\|Of)<Y>` getters/setters | generated |
| callHumanDiffAlias | `(short\|long)(Absolute\|Relative\|RelativeToNow\|RelativeToOther)DiffForHumans` | generated |
| callMacroMethod | macros, generic macros | registry (§7 of ARCHITECTURE) |

**Decided 2026-12-25:** deprecated aliases are not generated (D-23).

---

## 5. Behavioural differences that cannot be eliminated

| # | Area | PHP Carbon | TypeScript | Why |
|---|---|---|---|---|
| 1 | Magic properties | `$d->year`, `$d->year = 2020` | `d.year()`, `d.year(2020)` | JS forbids same-named property and method (D-04) |
| 2 | Case-insensitive methods | `isutc()` works | only documented spellings | JS is case-sensitive (D-05) |
| 3 | Object equality | `$a == $b` compares dates | `a == b` is identity; `a < b` works via `valueOf()` | JS language |
| 4 | Discarded immutable results | PHP 8.5 `#[NoDiscard]` warns when an immutable result is ignored ([source] `CarbonImmutable.php:875`) | No language equivalent; provide an ESLint rule recommendation in docs | JS language |
| 5 | `sleep()` | blocks | `async`, returns `Promise` | JS cannot block the main thread portably |
| 6 | Native interop | returns `DateTime`/`DateInterval`/`DatePeriod` | returns `Temporal.ZonedDateTime` / `Temporal.Duration` / Carbon objects; `toDate()` → JS `Date` (lossy: ms, no tz) | different platform types |
| 7 | Precision | µs | ns storage; µs behaviour by default (D-03) | Temporal is ns |
| 8 | Free-form parsing | full timelib | documented php.net grammar; other input → `InvalidFormatError` (D-10) | no timelib in JS |
| 9 | Timezone database | PHP bundled tzdb (2026.6 here) | host ICU tzdb (2026c on Node 24.21 here) | versions differ per host; fixtures pin and tag (D-17) |
| 10 | tz abbreviations / locations | built-in timelib tables | optional dataset modules (D-12) | not exposed by JS hosts |
| 11 | Global static config | process-global (mostly deprecated in Carbon 3) | default-factory scoped; per-test factories recommended (D-09) | spec §26.8 |
| 12 | Serialization | PHP `serialize()` strings | JSON envelope (D-14) | PHP format meaningless in JS |
| 13 | Symfony translator integration | any Symfony TranslatorInterface | TS translator with Carbon message syntax; custom translators implement a TS interface | no Symfony in JS |
| 14 | `CarbonInterval` → `Temporal.Duration` | DateInterval allows mixed signs | `toDuration()` throws `UnsupportedOperationError` for mixed-sign intervals | Temporal.Duration requires uniform sign |
| 15 | Float output | PHP `echo` shows 14 significant digits | JS shows shortest round-trip repr | presentation only; values compared as doubles |
| 16 | `year()` / `month()` … without argument | sets the unit to 0 (measured) | returns the value | D-04, TECHNICAL-DECISIONS D-24 #1 |
| 17 | `centuryOfMillennium`, `decadeOfCentury`, `diffInUTCMicros` and others | throw although documented | implemented as documented | D-24 #2, #3 |
| 18 | `settings()` on CarbonImmutable | mutates the receiver | returns a new instance | D-24 #4 |
| 19 | `toString()` | Carbon's method prints a JS-Date-like string | follows `__toString`/`toStringFormat`; the JS-Date-like form becomes `toJsDateString()` | D-24 #5 |
| 20 | Timezone abbreviations with sub-minute offsets (e.g. `AMT` −03:50:40) | supported as fixed offsets | `UnsupportedOperationError` | Temporal offset zones have minute precision |
| 21 | `locale()` on CarbonImmutable / CarbonPeriodImmutable | mutates the receiver's translator and returns `$this` (measured) | returns a new instance; the receiver keeps its locale | D-24 #7 (immutability) |
| 22 | Enum `from()` with an unknown value | PHP native `ValueError` | `ValueError`, a subclass of `InvalidArgumentError` | no native equivalent in JS |
| 23 | Ambiguous wall time restored by `fromSerialized()` | one hour off (measured) | exact (`epochNs`) | D-24 #8 |
| 24 | `startOfTime()` / `endOfTime()` | years ±1.1×10¹⁸ | Temporal's limits (±271,821 years) | D-24 #9 |
| 25 | `$this` in a macro called statically | unset | the class | D-24 #10 |
| 26 | Macro named like a built-in method | accepted, never called | `InvalidArgumentError` | D-24 #11 |
| 27 | Calling a macro that has no shim (registered only as a generic macro) | `$d->anything()` through `__call` | `d.callMacro('anything')` (JS has no catch-all method hook) | ARCHITECTURE §7 |
| 33 | `FactoryImmutable::setClassName(Carbon::class)->now()` | `TypeError` (the return type is declared `CarbonImmutable`) | returns a `Carbon` | D-24 #16 |
| 32 | `CarbonImmutable::setLocalTranslator()` | changes the receiver and returns it | returns a copy with the translator; the receiver is unchanged | D-24 #15 |
| 31 | `CarbonPeriodImmutable::resetDateInterval()` | keeps the old interval (Carbon bug) | resets to 1 day | D-24 #14 |
| 30 | `Translator::getMessages()` | nested arrays as in the locale file | flattened dot keys (`months.0`) | D-24 #13 |
| 29 | `CarbonInterval::toDuration()` with year/month/week/day units | `InvalidIntervalException` | converts to `Temporal.Duration` | D-24 #12 |
| 28 | UTC offsets where the engine's tz database differs from PHP's (pre-1970 history of linked zones; rule changes newer than the engine's tzdata) | PHP's bundled timezonedb | the Temporal engine's database; abbreviations still match PHP | D-12, D-17; 112 documented fixture cases |

---

## 5a. Implementation status (updated at the end of each milestone)

**Milestone 2 (2026-12-25):** 5,972 PHP-generated fixture cases across arithmetic, parsing, creation, boundaries, rounding, calendar helpers, comparison, differences, formatting and getters/setters. **5,970 match exactly**. 2 are documented known divergences (timezone abbreviation `T` = `PKT` for identifier zones, pending WP18). Identical results on `temporal-polyfill`, `@js-temporal/polyfill` and the Node 24 flagged native build (which the probe rejects, falling back to the polyfill).

| Area | Status | Not yet |
|---|---|---|
| Carbon / CarbonImmutable shell, mutability, copies | Implemented | macro invocation shims (M5) |
| Creation (`now`, `parse`, `create*`, `createFromFormat`, timestamps, `make`, `instance`, `createSafe`, `createStrict`) | Implemented, fixture-verified | `createFromIsoFormat`, `createFromLocale*`, `parseFromLocale` (M4) |
| Free-form parsing (timelib port), `modify()`, `change()` | Implemented (Partial: 215 parse cases + modify/change cases pass; the corpus does not yet cover the whole php.net grammar) | larger differential corpus (WP7b continues) |
| Arithmetic (all 220 generated add/sub families, overflow modes, anchor day, weekdays, UTC units, `add`/`sub` forms, `plus`/`minus`) | Implemented, 2,578 cases pass | interval objects as arguments beyond ISO/Carbon strings and Temporal.Duration (M3) |
| Boundaries, rounding (72 generated), calendar helpers (`next`/`previous`/`nthOf*`…), week functions | Implemented, 876 cases pass | — |
| Comparisons and predicates (58 generated) incl. `is(string)` | Implemented, 602 cases pass | — |
| `diffIn*` (Carbon 3 signed floats), `diffInUTC*`, `secondsSinceMidnight` | Implemented, 752 cases pass | `diff()`/`diffAsCarbonInterval`, filtered diffs, `diffForHumans` (M3/M4) |
| PHP `format()` and the 25 `to*String` presets, `toArray`, `toJSON`, `toISOString` | Implemented, 214/216 (abbreviation gap) | `isoFormat`, `translatedFormat`, `calendar` (M4) |
| Getters/setters (`get`/`set`, 151 generated xOfY/xInY, unit setters, `setUnitNoOverflow`…) | Implemented, 600 cases pass | localized names (`dayName`, `monthName`, M4) |
| CarbonTimeZone | Constructors, types, names, offsets, transitions | abbreviation/location datasets (WP18) |
| Factory / FactoryImmutable | Settings, creation methods with timezone injection, test clocks (scoped, async-aware) | AsyncLocalStorage propagation (WP17) |

**Milestone 3 (2026-12-25):** fixture corpus grown to **7,488 cases**, of which **7,484 are identical** to PHP Carbon 3.16.1. The 4 documented divergences are 2 × `T` abbreviation (WP18) and 2 × PHP `TypeError` artefact (D-24 #6). New areas: `interval` 890/890 and `period` 624/626.

| Area | Status (M3) | Not yet |
|---|---|---|
| `diff()` / `diffAsCarbonInterval` / `diffAsDateInterval` (timelib port incl. DST corrections) | Implemented, fixture-verified in 4 zones | — |
| CarbonInterval: constructors (positional, ISO incl. decimals/negatives, `fromString`, `make`, `createFromDateString`, `createFromFormat`), unit statics/setters, arithmetic, `times`/`multiply`/`divide`, `cascade`, `total*`, comparisons, `spec`, `format`, rounding, stepped intervals, `toDuration`/`fromDuration` | Implemented, 890 cases pass | `forHumans()`, locale (M4); `__toString` falls back to the ISO spec until `forHumans` exists |
| CarbonPeriod / CarbonPeriodImmutable: argument-sorting constructor, ISO 8601 repeating intervals, recurrences, options, filters (incl. `END_ITERATION`, attempt limits), lazy iteration and PHP iterator API, monthly/quarterly/yearly, comparisons, rounding, timezone, `from`/`to` aliases | Implemented, 624/626 | localized `toString()` (M4); `toString()` returns the ISO form meanwhile |
| Date ↔ period: `toPeriod`, `range`, 15 `*Until` methods, `diffFiltered`, `diffInDaysFiltered`, `diffInHoursFiltered`, `diffInWeekdays`, `diffInWeekendDays`; `add()`/`sub()` with intervals (incl. stepped) | Implemented, fixture-verified | — |
| Enum helpers: `WeekDay.next`, `Month.ofTheYear`, `fromName` (English), `Unit.interval/toPeriod/stepBy/singular/plural` | Implemented | locale-aware variants (M4) |

**Milestone 4 (2026-12-25):** fixture corpus grown to **37,450 cases**, of which **37,446 are identical** to PHP Carbon 3.16.1. The 4 differences are the same documented divergences as in M3. New areas: `locale` 29,840/29,840 (all 824 locales) and `locale-members` 122/122. The 142 hand-ported locale closures match PHP on 47,504 evaluated inputs. The per-locale matrix is in [docs/locales.md](docs/locales.md). Results are identical with `@js-temporal/polyfill`.

| Area | Status (M4) | Not yet |
|---|---|---|
| Translator: Symfony message selection (intervals, legacy plural index table, `strtr`), Carbon `setLocale` normalisation/aliases/macro fallback, fallback catalogues, `setMessages`/`resetMessages`, global parameters, `getCatalogue(s)`, `Translator.get()` singletons | Implemented, fixture-verified | — |
| Locale data: 824 files converted (`tools/locales/convert.php`), 142 closures ported; Node loads JSON on demand; `radiocarbon/locales/<id>` modules for bundlers/browsers; `registerLocale`, `setLocaleLoader` | Implemented | lazy async loading (only synchronous loaders, D-13) |
| `isoFormat` (all `getIsoUnits` tokens, L-macros, eras), `translatedFormat`, `calendar`, localized names, `meridiem`, `ordinal`, alt numbers, `toJsDateString` | Implemented, all locales | — |
| `diffForHumans` (all syntax modes, parts, join, short, options bitmask, `aUnit`, `minimumUnit`, `skip`, one/two-day words), `ago`/`from`/`since`/`to`/`until`/`fromNow`/`toNow`/`timespan`, the 8 generated `*DiffForHumans` methods, `CarbonInterval::forHumans`, localized `CarbonPeriod::toString` | Implemented, fixture-verified | — |
| `translateTimeString`, `parseFromLocale`, `createFromIsoFormat`, `createFromLocaleFormat`, `createFromLocaleIsoFormat`, `CarbonInterval::parseFromLocale` | Implemented, every locale with string names | — |
| Static localization/options members on CarbonInterval, CarbonPeriod, Factory; `Language`; locale-aware enum `fromName`/`locale`/`singular`/`plural` | Implemented | — |

Members still missing from the inventory at the end of M4 (all implemented in M5): `mixin`, `hasLocalMacro`, `getLocalMacro`, `getClock`, `carbonize`, `cast`, `getPaddedUnit`, `getTimeFormatByPrecision`, `getWeekStartsAt`, `getWeekEndsAt`, `startOfTime`, `endOfTime`, `setTestNowAndTimezone`, `handleTestNowClosure`, and CarbonTimeZone `getAbbr`, `getAbbreviatedName`, `getLocation`, `listAbbreviations`, `listIdentifiers`, `toRegionTimeZone`.

**Milestone 5 (2026-12-25):** fixture corpus at **43,760 cases**, of which **43,646 are identical** to PHP Carbon 3.16.1. The 114 documented differences are 2 PHP `TypeError` artefacts (D-24 #6) and 112 timezone-database cases (row 28). The two `T` = `PKT` divergences from M2–M4 are fixed. The new area `timezone` covers 6,310 cases over every zone. The inventory check (every non-omitted member present at runtime) reports **2,949 of 2,951**; the remaining 2 are `cleanupDumpProperties`, replaced as planned by `debugInfo()` and Node's inspect hook.

| Area | Status (M5) | Not yet |
|---|---|---|
| Macros: `macro`, `mixin`, `genericMacro`, `hasMacro`, `getMacro`, `resetMacros`, local macros, `callMacro`, `context()`/`this()`, interval and period registries, typing through `CarbonMacros` | Implemented; behaviour measured on PHP | — |
| Serialization: envelope `serialize()`/`fromSerialized()` (dates, intervals, periods, timezones), PHP `serialize()` input, `toJSON`/`serializeUsing` | Implemented | — |
| Test clocks: `setTestNow`, `withTestNow` (async-scoped), `setTestNowAndTimezone`, `handleTestNowClosure`, `sleep`, `radiocarbon/testing` | Implemented | — |
| Timezone datasets: `T`/`I`, `getAbbr`, `getLocation`, `listIdentifiers`, `listAbbreviations`, `toRegionName`/`toRegionTimeZone`, `getTransitions` abbreviations | Implemented, 6,198/6,310 (112 documented database differences) | — |
| Remaining statics/helpers: `carbonize`, `cast`, `getPaddedUnit`, `getTimeFormatByPrecision`, `getWeekStartsAt`/`EndsAt`, `startOfTime`/`endOfTime`, `getClock`, translator directories, `addResource` | Implemented | — |

**Milestone 6 (2026-12-25):** **50,620 cases, 50,478 identical**. The 142 documented differences are explained by explicit rules (`tools/fixtures/classify-divergences.mjs`). The new rows 29–31 in §5 were found by the every-member area.

- **Parser:** two new areas, `parse-corpus` (1,223) and `parse-random` (3,000), are both at 100% after 12 fixes in the timelib port. The free-form parser moves from *Partial* to *differentially tested on 4,438 inputs* (D-10).
- **Every member:** the `members` area (2,581 generated calls) and `members-extra` (56) call every public member with arguments derived from its PHP signature. This found 9 more bugs, all fixed. **95.1% of public API members are tested against PHP** ([docs/coverage.md](docs/coverage.md)).
- **Packaging:** verified by `arethetypeswrong` (no problems) and a clean-install check of ESM, CommonJS, a minified application bundle, and TypeScript 5/7 consumers.

**Milestone 7 (2026-12-25):** **50,636 cases, 50,494 identical**; the same 142 documented differences.

- **Coverage:** every public member now has a test; 2,713 of 2,854 (95.1%) are compared with PHP and the other 141 are checked by unit tests ([docs/coverage.md](docs/coverage.md)). New §5 rows 32–33 were found while writing those tests.
- **Parser:** the linter found two timelib rules that were not ported faithfully: `timetiny24` (`"t10"`, `"2026-06-15T10"`) and the seconds/zone part of `dateshortwithtime*`. 16 new corpus cases cover them (4,454 parser inputs in total).
- **Browsers:** the test suite runs in Chromium, Firefox and WebKit with both native Temporal and the polyfill (126 tests).

## 6. Locale compatibility matrix

- Source: 824 Carbon locale files (281 languages per Carbon's package description). 702 inherit from a parent; 76 contain closures **[measured]**.
- **Published:** [docs/locales.md](docs/locales.md), generated by `tools/locales/build-matrix.mjs` from the fixture results. As of M4 every one of the 824 locales passes all of its fixture cases.
- Priority locales (spec §19): `en`, `fr`, `de`, `ar`, `ur`, `es`, then `zh`, `ja`, `ru`, `pt`, `hi`, `tr`, `it`, `nl`, `pl`, `fa`, `bn`, `id`. **[measured]** Of these, `en`, `fr`, `de`, `es`, `tr`, `ru`, `pl`, `pt`, `it`, `nl`, `ja`, `hi`, `bn`, `id` contain PHP closures that need hand-porting. `ar`, `ur`, `zh` and `fa` contain none, though `ar` uses complex plural interval strings.

---

## 7. Spec-listed APIs that are not Carbon API

The project specification lists a few names that do not exist in Carbon 3.16.1 (checked against the Reflection dump). They are handled as follows:

| Spec name | Carbon reality | Outcome (2026-12-25) |
|---|---|---|
| `createFromDateTime()` | not in Carbon (closest: `instance()`, `createFromInterface()`) | **Dropped** (duplicate of `instance()`) |
| `makeFromDate()`, `makeFromTime()`, `makeFromTimestamp()` | not in Carbon | **Dropped** (duplicates; spec §17) |
| `toTimestamp()` | not in Carbon (Carbon: `getTimestamp()`, `timestamp`, `unix()`) | **Dropped**; use `getTimestamp()` / `unix()` |
| `toRfc3339ExtendedString()` | Carbon: `toRfc3339String(bool $extended = false)` | **Dropped**; use `toRfc3339String(true)` |
| `addUnits()`, `subUnits()`, `addRealUnits()`, `subRealUnits()` | Not in Carbon. Carbon has singular `addUnit(unit, value)`, `addRealUnit` (deprecated) and `addUTCUnit` | **Dropped** (duplicates) |
| `isSameOrBefore()`, `isSameOrAfter()` | Not in Carbon (Moment.js names). Carbon equivalents: `lte()`/`lessThanOrEqualTo()`, `gte()`/`greaterThanOrEqualTo()`, `isSameUnit()` | **Dropped** (duplicates of `lte`/`gte`) |
| `isLastOfQuarter()`, `isLastOfYear()` | Not in Carbon (Carbon has `isLastOfMonth()`, and time-based `isEndOfQuarter()`/`isEndOfYear()`) | **Added** as TS extensions |
| `daysSince()` | Not in Carbon (Carbon has `daysUntil()`, which returns a CarbonPeriod) | **Dropped** |
| `firstOfWeek()`, `lastOfWeek()` | Not in Carbon (Carbon: `startOfWeek()`/`endOfWeek()`; `firstOfMonth(dayOfWeek)` etc.) | **Dropped**; use `startOfWeek()`/`endOfWeek()` |
| `resetSettings()` | Not in Carbon (Carbon: `setSettings()`/`mergeSettings()` on factories; `resetToStringFormat()`, `resetMonthsOverflow()`, `resetYearsOverflow()`, `resetMacros()`) | **Dropped**; create a new factory for clean settings |
| `toStringFormat()` | A settings key (`toStringFormat`) plus static `setToStringFormat()`/`resetToStringFormat()` | Provided as the settings key and those methods; no separate method |
| `age`, `offset` (spec lists as methods) | Carbon magic **properties** (`$d->age`, `$d->offset`) | Methods `age()`, `offset()` per D-04 |
| `setNanosecond()`, nanosecond units | not in Carbon (µs max) | TS extension (D-03) |
| `travelTo()`, `travelBack()` | Laravel testing helpers, not Carbon | `radiocarbon/testing` aliases (D-15) |
| `diffInRealDays()` … `diffInRealMicroseconds()` | Carbon 3: `Real` variants deprecated aliases of `UTC` variants (trigger `E_USER_DEPRECATED`) | `diffInUTC*` provided; `Real` variants **dropped** (D-23) |
| `isSameAs()` "with unit and format support" | Carbon `isSameAs(format, date)` compares formatted strings; unit comparison is `isSameUnit(unit, date)` | Both provided, as in Carbon |
| `subtract()` | exists (alias of `sub`) | provided |
| `CarbonInterval::total*()` methods (spec example `interval.totalHours()`) | Carbon: `totalHours` is a **property**; method is `total('hours')` | `totalHours()` method per D-04, plus `total('hours')` |
| `CarbonPeriod.from()` / `to()` | Not in Carbon. **[source]** `CarbonPeriod::__call` (line 1767+) resolves `start`/`since`, `end`/`until`, `sinceNow`, `untilNow`, `dates`/`between`, `recurrences`/`times`, `options`, `toggle`, `filter`/`push`, `prepend`, `filters`, with no `from`/`to` | **Added** as documented TS aliases of `since()`/`until()` (spec §14 requires them; Carbon already uses alias pairs here) |

---

## 8. Inventory documents

- [Index](docs/api-inventory/INDEX.md)
- [Carbon, CarbonImmutable, CarbonInterface](docs/api-inventory/Carbon.md)
- [CarbonInterval](docs/api-inventory/CarbonInterval.md)
- [CarbonPeriod, CarbonPeriodImmutable](docs/api-inventory/CarbonPeriod.md)
- [CarbonTimeZone](docs/api-inventory/CarbonTimeZone.md)
- [Factory, FactoryImmutable](docs/api-inventory/Factory.md)
- [Translator](docs/api-inventory/Translator.md)
- [Language](docs/api-inventory/Language.md)
- [WeekDay, Month, Unit](docs/api-inventory/Enums.md)
- [PHP native inherited functionality](docs/api-inventory/PHP-native-inherited.md)
