# Architecture

Status: **Accepted 2026-12-25.** Package: `radiocarbon` (`import { Carbon } from 'radiocarbon'`).
Companion documents: [TECHNICAL-DECISIONS.md](TECHNICAL-DECISIONS.md) (the *why*), [API-COMPATIBILITY.md](API-COMPATIBILITY.md) (the *what*), [IMPLEMENTATION-PLAN.md](IMPLEMENTATION-PLAN.md) (the *when*).

---

## 1. Goals that shape the architecture

| Goal (spec §) | Architectural consequence |
|---|---|
| Carbon-compatible behaviour (§1, §20) | Behaviour ported from Carbon/timelib source; verified by PHP-generated fixtures |
| Mutable + immutable with identical behaviour (§3.1–3.2) | One shared shell; a single `commit` hook differs (D-02) |
| No monolithic class (§21, §26.6) | Pure core modules per concern; class files only delegate |
| Engine swappable (§2) | All Temporal access behind `src/engine/` (D-01) |
| No global mutable config (§3.6, §16) | Factories own settings/clock/macros; statics delegate to the active factory (D-09) |
| Strong typing, autocomplete (§17) | ~600 PHP magic members emitted as real generated methods (D-05) |
| Localization first-class (§11) | Locale data converted from Carbon's 824 files; Symfony-compatible message selection (D-13) |
| Rust portability (§24) | Language-neutral `specification/` + JSON fixtures; core free of JS quirks (D-22) |

---

## 2. Layered view

```text
┌────────────────────────────────────────────────────────────────────────────┐
│ Public API (src/index.ts, entry points)                                    │
│   Carbon · CarbonImmutable · CarbonInterval · CarbonPeriod(+Immutable)     │
│   CarbonTimeZone · Factory · FactoryImmutable · Translator · enums · errors│
├────────────────────────────────────────────────────────────────────────────┤
│ Class shell (src/carbon, src/interval, src/period, src/timezone, …)        │
│   CarbonBase (abstract) ── commit() hook ──► Carbon / CarbonImmutable      │
│   src/generated/*  (code-generated unit-family methods, D-05)              │
├────────────────────────────────────────────────────────────────────────────┤
│ Context layer (src/context)                                                │
│   Settings (frozen objects) · Factory scope stack · Clock · Macro registry │
├────────────────────────────────────────────────────────────────────────────┤
│ Pure core (src/core/*) — functions of (DateState, Settings) → value        │
│   units · arithmetic · overflow · boundaries · rounding · comparison       │
│   difference · week · calendar-helpers · human-diff · predicates           │
├───────────────────────┬──────────────────────┬─────────────────────────────┤
│ Parsing (src/parsing) │ Formatting (src/format)│ Localization (src/i18n)   │
│  timelib grammar port │  PHP date() tokens     │  Translator, message       │
│  createFromFormat     │  ISO/moment tokens     │  selector (Symfony rules), │
│  ISO-format parser    │  RFC/ISO presets       │  locale registry/loaders   │
│  interval grammars    │  interval format       │  locale data + functions   │
├───────────────────────┴──────────────────────┴─────────────────────────────┤
│ Engine adapter (src/engine) — the ONLY module that touches Temporal        │
│   resolve(): native (capability-probed) | injected | temporal-polyfill     │
│   zdt ops · instant ops · duration ops · tz transitions · tz validation    │
├────────────────────────────────────────────────────────────────────────────┤
│ Data (optional entry points): tz-abbreviations · tz-locations · locales/*  │
└────────────────────────────────────────────────────────────────────────────┘
```

**Dependency rule:** each layer may depend only on layers **below** it. In particular:
- `core/*` never imports a class from the shell. It receives and returns plain state.
- Only `engine/` imports Temporal. Other modules use the engine's types (`Zdt`, `Instant`, `Duration` aliases).
- `parsing/`, `format/` and `i18n/` depend on `core/` and `engine/`, never on the shell.

---

## 3. Repository layout

Adjusted from spec §21. Every change is justified in the right-hand column.

```text
radiocarbon/
├── src/
│   ├── index.ts                      public exports
│   ├── native.ts                     entry without polyfill (D-01)
│   ├── testing.ts                    travelTo/travelBack, scoped clocks (D-15)
│   ├── engine/                       Temporal adapter, capability probe (D-01)
│   │   ├── resolve.ts  probe.ts  types.ts  zdt.ts  instant.ts  duration.ts  tz.ts
│   ├── context/                      settings, factory scope, clock, macros (D-09, D-15)
│   │   ├── Settings.ts  scope.ts  Clock.ts  MacroRegistry.ts
│   ├── core/                         pure behaviour, one folder per concern
│   │   ├── units/                    unit tables, singular/plural, factors (source of codegen)
│   │   ├── arithmetic/               add/sub, real/UTC units, weekdays, overflow.ts (D-07)
│   │   ├── boundaries/               startOf/endOf/isStartOf/isEndOf
│   │   ├── rounding/                 round/floor/ceil (+ week)
│   │   ├── comparison/               eq/gt/…, between, isSameUnit, is(string) grammar
│   │   ├── difference/               diffIn* (Carbon 3), timelib_diff port (D-11)
│   │   ├── week/                     week/isoWeek/weekYear/weeksInYear, week start rules
│   │   ├── calendar/                 next/previous/nthOf*/firstOf*/lastOf*, eras
│   │   ├── humanize/                 diffForHumans engine (locale-agnostic)
│   │   └── getters/                  xOfY / xInY computations, dayName, etc.
│   ├── parsing/
│   │   ├── timelib/                  free-form grammar port (D-10)
│   │   ├── fromFormat/               PHP createFromFormat + getLastErrors
│   │   ├── fromIsoFormat/            moment-token parser
│   │   └── interval/                 ISO 8601 durations, Carbon "1h 30m", createFromFormat
│   ├── format/
│   │   ├── php/                      date() tokens (+ translatedFormat)
│   │   ├── iso/                      isoFormat tokens, L/LL/LLL, ordinals
│   │   ├── presets.ts                toAtomString … toW3cString
│   │   └── interval.ts               DateInterval::format, spec()
│   ├── i18n/
│   │   ├── Translator.ts  selector.ts (Symfony plural rules)  registry.ts  loaders.ts
│   │   └── Language.ts               ISO 639 / region metadata (D-13)
│   ├── locales/                      one module per locale (generated data + hand-ported functions)
│   │   ├── data/<id>.ts  functions/<id>.ts  index/<id>.ts
│   ├── carbon/                       class shell
│   │   ├── CarbonBase.ts  Carbon.ts  CarbonImmutable.ts  CarbonInterface.ts
│   ├── interval/CarbonInterval.ts
│   ├── period/  CarbonPeriodBase.ts  CarbonPeriod.ts  CarbonPeriodImmutable.ts
│   ├── timezone/CarbonTimeZone.ts
│   ├── factory/ Factory.ts  FactoryImmutable.ts
│   ├── enums/   WeekDay.ts  Month.ts  Unit.ts  OverflowMode.ts
│   ├── errors/  index.ts (hierarchy, codes — D-19)
│   └── generated/                    codegen output (committed; CI checks freshness — D-05)
├── data/                             generated datasets (tz abbreviations, tz locations) (D-12)
├── specification/
│   ├── api-inventory.json            generated from Carbon reflection
│   └── operations/*.md               language-neutral operation specs (D-22)
├── tests/
│   ├── unit/  integration/  compatibility/  types/  property/
│   └── fixtures/<area>/*.json        PHP-generated expected values (D-21)
├── tools/
│   ├── carbon-reference/             composer project pinning nesbot/carbon 3.16.1, dump/probe scripts
│   ├── inventory/                    API inventory generator (Milestone 1)
│   ├── codegen/                      generated-method emitter (M2)
│   ├── fixtures/                     PHP fixture generators (M2+)
│   ├── locales/                      PHP → TS locale converter (M4)
│   └── data/                         tz dataset extractors (M2/M3)
├── benchmarks/  docs/  examples/
├── ARCHITECTURE.md  API-COMPATIBILITY.md  IMPLEMENTATION-PLAN.md  TECHNICAL-DECISIONS.md  handoff.md
└── package.json  tsconfig.json  vitest.config.ts  README.md
```

Changes versus spec §21 layout:
- `core/` added between shell and engine. This keeps class files thin and gives the Rust port a clear boundary.
- `arithmetic/` and `comparison/` move under `core/`, alongside the other behaviour modules.
- `localization/` → `i18n/` (engine) + `locales/` (data), because data must tree-shake separately from the engine.
- `engine/`, `context/`, `generated/`, `enums/` and `tools/` added. Reasons: D-01, D-09, D-05, Carbon enums, and reproducible generators respectively.
- `clock/` merged into `context/`, because the clock is one of the factory-owned context objects.

---

## 4. Core state model

```ts
// internal — not exported
interface DateState {
  readonly zdt: Zdt;                 // Temporal.ZonedDateTime via engine alias
}
interface InstanceContext {
  readonly settings: Settings;       // frozen; replaced (never mutated) on change
  readonly factory: FactoryImmutable | Factory;
}
```

- A `Carbon` instance holds `#zdt`, `#ctx`. `Carbon.#commit(zdt)` reassigns `#zdt` and returns `this`. `CarbonImmutable.#commit(zdt)` constructs a new instance sharing `#ctx`.
- Settings changes (`locale('fr')`, `settings({...})`) create a new frozen `Settings` object. On mutable classes the instance swaps its `#ctx`; on immutable classes a new instance is returned.
- Copying (`copy()`, `clone()`) shares the frozen objects, which is safe because they are immutable, and takes a new `#zdt` reference, which is safe because Temporal values are immutable. This satisfies spec §19 "copying does not create accidental shared state".

`CarbonInterval` state: `{ years, months, weeks, days, hours, minutes, seconds, microseconds, nanosecondsExt, invert, daysTotal: number | false, start?, end?, step?, settings }`. Fields are stored separately (not as a Temporal.Duration) because PHP DateInterval permits mixed signs and Temporal.Duration does not.

`CarbonPeriod` state: `{ start, end | null, interval, recurrences | null, options bitmask, filters[], dateClass, settings, tz }` + iteration cursor (`current`, `key`, attempts) for the PHP-style iterator API.

---

## 5. Call flow examples

### 5.1 `CarbonImmutable.parse('2024-01-31', 'Asia/Karachi').addMonthNoOverflow()`

1. `CarbonImmutable.parse` (static, shell) gets the active factory from `context/scope.ts`.
2. The factory calls `parsing/timelib.parse(input, tz, clock.now(), settings)`. It returns a `Zdt`, or throws `InvalidFormatError`.
3. The shell constructs `CarbonImmutable(zdt, ctx)`.
4. `addMonthNoOverflow` (generated, `src/generated/arithmetic.ts`) delegates to `this.addUnit('month', 1, OverflowMode.NoOverflow)`.
5. `CarbonBase.addUnit` calls `core/arithmetic.addCalendarUnit(zdt, 'month', 1, mode, settings)`. Inside, `overflow.ts` applies Carbon's algorithm via engine ops.
6. The result `Zdt` goes to `#commit`. CarbonImmutable returns a new instance.

### 5.2 `Carbon.now().diffForHumans()`

1. `now` comes from the factory clock (a test clock if set).
2. `diffForHumans(other?, syntax?, short?, parts?, options?)` normalises arguments exactly as Carbon (`Traits/Difference.php:542`).
3. `core/humanize` computes the unit breakdown, which is locale-agnostic.
4. `i18n/Translator` selects messages (`ago`, `from_now`, `before`, `after`, `diff_now`, `diff_yesterday`…) with Symfony plural selection, then joins parts using the locale `list` data.

---

## 6. Factories, scope and clocks

```text
FactoryImmutable.getDefaultInstance()   ← module singleton (the only "global"; replaceable, resettable)
        ▲
        │ active factory = top of scope stack, else default
withFactory(f, fn) / withTestNow(d, fn) ── push scope ─► fn() ─► pop in finally
        │                                   (AsyncLocalStorage on Node; stack in browsers)
        ▼
Carbon.now()  ──►  activeFactory().now()  ──►  clock.now()  (test clock | system clock)
```

- Every created date stores its factory. Operations that need "now" (`isToday`, `diffForHumans()` with no argument, `isCurrentMonth`…) use the date's factory clock, which matches Carbon's `transmitFactory`.
- `Factory` creates `Carbon` (mutable) by default. `FactoryImmutable` creates `CarbonImmutable`. `setClassName()` accepts a user subclass.

---

## 7. Macros

- `MacroRegistry` lives on each factory, inheriting from the default. `macro(name, fn)` / `mixin(obj)` / `genericMacro(fn)` / `hasMacro` / `getMacro` / `resetMacros` are scoped there.
- Invocation: `instance.callMacro(name, ...args)` always works. Property-style invocation (`d.isPayday()`) is enabled by installing a prototype function **on registration**. The registry installs a shim on `CarbonBase.prototype` once per name, which resolves the macro through the instance's factory at call time. Scoped macros therefore stay scoped even though the shim is shared.
- Typing: declaration merging into an exported `CarbonMacros` interface, which `CarbonBase` extends.
- A macro name that collides with a built-in method (real or generated) is rejected with `InvalidArgumentError`. This matches Carbon's effective behaviour. **[source]** `Traits/Date.php` `__call` tries every built-in magic resolver before `callMacroMethod`, and PHP real methods never reach `__call`, so a macro named like a built-in can never be invoked in Carbon. Rejecting it up front turns a silent no-op into an explicit error.

---

## 8. Localization pipeline

```text
Carbon Lang/*.php ──(tools/locales/convert.php, run in PHP)──► JSON data + closures-todo list
        │                                                             │
        ▼                                                             ▼
src/locales/data/<id>.ts (generated)                 src/locales/functions/<id>.ts (hand-ported)
        └───────────────┬─────────────────────────────────────────────┘
                        ▼
              src/locales/index/<id>.ts  (merges parent chain, exports LocaleDefinition)
                        ▼
registerLocale(def) / setLocaleLoader(id => import(...)) ──► i18n/registry ──► Translator
```

Locale fallback follows Carbon: `fr_CA` → `fr` → fallback locale (`en`). The selector reproduces Symfony's plural index table (D-13).

---

## 9. Code generation

- Input: `core/units` tables, plus the magic-method list in `specification/api-inventory.json`, which comes from Carbon's own `@method` docblocks.
- Output: `src/generated/{arithmetic,rounding,predicates,getters,periodShortcuts,humanDiff,intervalUnits,periodBuilders,factoryCreators}.ts` and matching `.d.ts` interface fragments.
- A coverage check: the generator fails if any magic method in the inventory has neither a generated method nor an explicit "Omitted/Replaced" override. This is how the inventory turns into an executable completeness gate.

---

## 10. Testing architecture

```text
tests/
├── unit/<module>/             hand-written edge cases (spec §19 list)
├── compatibility/runner.ts    replays tests/fixtures/**/*.json against the TS build
├── fixtures/                  generated by tools/fixtures/*.php from Carbon 3.16.1 (never hand-edited)
├── property/                  fast-check invariants
├── types/                     expect-type assertions
└── engine-matrix              same suite × {native, temporal-polyfill, @js-temporal/polyfill}
```

Each fixture records `carbon_version`, `php_version`, `tzdb_version` and the default timezone used when it was generated (D-17).

---

## 11. Performance considerations (to be benchmarked, not assumed)

- `Intl.DateTimeFormat` instances are cached per (locale, options). They are needed only for fallbacks.
- Locale definitions are compiled once on registration (regexes, plural selectors).
- Comparisons (`eq`, `lt`…) compare `epochNanoseconds` bigints directly and never format or convert.
- Period iteration is lazy, one Temporal add per step, with no array materialisation unless requested.
- Benchmarks (tinybench) in M6 cover construction, `format`, `addMonths`, `diffInDays`, `diffForHumans`, 100k-step period iteration and `parse` (ISO and relative). Each runs on native and polyfill engines.

---

## 12. Rust portability boundary

The Rust port (future) re-implements **`core/`, `parsing/`, `format/`, `i18n/selector`** against:
- `specification/operations/*.md` (behavioural contracts),
- `tests/fixtures/**/*.json` (same expected values),
- `src/locales/data/*` (data is already language-neutral JSON-shaped).

The class shell, factory scoping and codegen are JS/TS-specific and are documented as such.
