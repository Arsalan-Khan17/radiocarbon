# Implementation plan

Status: **Accepted 2026-12-25.** Milestones 2–6 follow the project specification §25, refined into work packages (WP) with explicit dependencies. Sizes are **relative estimates (S < M < L < XL)**, not schedule commitments. No durations are given, because none have been measured.

---

## 1. Module dependency graph

```text
                         ┌───────────────┐
                         │ WP0 Tooling   │  repo, TS, Vitest, lint, CI skeleton, PHP fixture harness
                         └──────┬────────┘
                                ▼
                         ┌───────────────┐
                         │ WP1 Engine    │  adapter, capability probe, polyfill resolution
                         └──────┬────────┘
                    ┌───────────┼──────────────────────────┐
                    ▼           ▼                          ▼
           ┌──────────────┐ ┌──────────────┐        ┌──────────────┐
           │ WP2 Errors + │ │ WP3 Units +  │        │ WP4 TimeZone │
           │ enums        │ │ context      │        │ (core)       │
           └──────┬───────┘ │ (settings,   │        └──────┬───────┘
                  │         │ factory scope│               │
                  │         │ clock)       │               │
                  │         └──────┬───────┘               │
                  └────────────────┼───────────────────────┘
                                   ▼
                         ┌───────────────────┐
                         │ WP5 Core date ops │ arithmetic+overflow, boundaries, rounding,
                         │                   │ comparison, getters, week, calendar helpers
                         └─────────┬─────────┘
               ┌───────────────────┼────────────────────────┐
               ▼                   ▼                        ▼
      ┌────────────────┐  ┌────────────────┐       ┌──────────────────┐
      │ WP6 Format     │  │ WP7 Parsing    │       │ WP8 Class shell  │
      │ (PHP tokens,   │  │ (ISO/RFC/SQL,  │       │ Carbon/Immutable │
      │ presets)       │  │ fromFormat,    │       │ + codegen        │
      └───────┬────────┘  │ timelib port)  │       └────────┬─────────┘
              │           └───────┬────────┘                │
              └───────────────────┼─────────────────────────┘
                                  ▼
                       ┌─────────────────────┐
                       │ WP9 Interval        │  CarbonInterval (needs format+parse+core)
                       └──────────┬──────────┘
                                  ▼
            ┌─────────────────────┼─────────────────────┐
            ▼                     ▼                     ▼
   ┌────────────────┐   ┌──────────────────┐   ┌────────────────┐
   │ WP10 Difference│   │ WP11 Period      │   │ WP12 i18n core │ Translator, selector,
   │ (diffIn*, diff)│   │ (CarbonPeriod)   │   │                │ registry, en locale
   └───────┬────────┘   └────────┬─────────┘   └───────┬────────┘
           └─────────────────────┼─────────────────────┘
                                 ▼
                    ┌──────────────────────────┐
                    │ WP13 Humanize + isoFormat│ diffForHumans, forHumans, calendar,
                    │ + translatedFormat       │ isoFormat, locale-aware parsing
                    └────────────┬─────────────┘
                                 ▼
                    ┌──────────────────────────┐
                    │ WP14 Locale conversion   │ 824 files → data; closures ported
                    └────────────┬─────────────┘
                                 ▼
     ┌──────────────────┬────────┴─────────┬─────────────────────┐
     ▼                  ▼                  ▼                     ▼
┌──────────┐    ┌──────────────┐   ┌──────────────┐    ┌──────────────────┐
│WP15 Macro│    │WP16 Serialize│   │WP17 Test     │    │WP18 tz datasets  │
│          │    │              │   │clocks scoped │    │(abbr, locations) │
└────┬─────┘    └──────┬───────┘   └──────┬───────┘    └────────┬─────────┘
     └─────────────────┴──────────┬───────┴─────────────────────┘
                                  ▼
                    ┌──────────────────────────┐
                    │ WP19 Compatibility suite │ full PHP fixture corpus, engine matrix
                    │ WP20 Benchmarks, docs,   │ build, ESM/CJS, d.ts validation, CI
                    │      release             │
                    └──────────────────────────┘
```

Critical path: **WP0 → WP1 → WP3 → WP5 → WP8 → WP9 → WP10 → WP12 → WP13 → WP14 → WP19**.
WP7 (timelib port) is the largest risk and runs **in parallel** from WP5 onward. Only `parse`/`modify` with free-form strings depend on it. ISO/RFC/SQL parsing (WP7a) is on the critical path; the free-form grammar (WP7b) is not.

---

## 2. Work packages

Each WP is done only when: code is in place; unit tests cover every public method touched, including the spec §19 edge cases; PHP fixtures for the area pass on all three engines (or each divergence is documented in API-COMPATIBILITY.md §5); docs pages exist; `handoff.md` is updated.

### Milestone 2 — Core date engine — **complete 2026-12-25** (see handoff.md; deferred to later milestones: `createFromIsoFormat` → M4, tz abbreviation dataset → WP18, macro shims → WP15)

| WP | Content | Depends on | Size | Acceptance highlights |
|---|---|---|---|---|
| WP0 Tooling | `package.json`, TS strict config, Vitest, ESLint, git init, CI skeleton (Node 22/24/26 × engines), `tools/fixtures/` PHP harness emitting JSON with version stamps | — | M | `npm test` green on empty suite; one sample fixture round-trips PHP → JSON → TS runner |
| WP1 Engine | `src/engine/*`, capability probe (incl. `getTimeZoneTransition`, disambiguation, overflow options), resolution order, injection API, `radiocarbon/native` entry | WP0 | M | Probe rejects Node 24 flagged Temporal (lacks `getTimeZoneTransition`, [measured]); tests run on 3 engines |
| WP2 Errors + enums | Error hierarchy & codes (31 Carbon exceptions mapped), `WeekDay`, `Month`, `Unit`, `OverflowMode` | WP0 | S | Codes stable; enum values equal Carbon's ([source] cases) |
| WP3 Units + context | Unit tables (singular/plural/factors as Carbon), `Settings`, factory scope stack, `Clock`, default factory | WP1, WP2 | M | Settings keys = Carbon `Options::settings()` list + TS keys; scope restore on throw |
| WP4 TimeZone core | `CarbonTimeZone` constructors (IANA, offset, "UTC", int hours), `getName/getOffset/getType/toOffsetName/toOffsetTimeZone/getTransitions`, validation, `listIdentifiers` (groups) | WP1, WP2 | M | Fixtures: UTC, Asia/Karachi (incl. 1951 change), Europe/London, America/New_York |
| WP5 Core date ops | arithmetic + **overflow** (D-07), real/UTC units, weekdays; boundaries; rounding; comparison incl. `is(string)` grammar; getters (`xOfY`, `xInY`); week rules (locale week start, ISO); calendar helpers (`next/previous/nthOf*/firstOf*/lastOf*`) | WP3, WP4 | XL | Jan 31 + 1 month = Mar 2 (overflow) / Feb 29 (no overflow) [measured]; DST cases of D-08 |
| WP6 Formatting (non-locale) | PHP `format()` tokens incl. escapes; `rawFormat`; 25 `to*String` presets; `toArray/toObject/toJSON/toString`; Intl fallback for `T` | WP5 | M | Every token in spec §10.1 fixture-tested; `T` divergence documented until WP18 |
| WP7a Parsing (structured) | ISO 8601 (all forms), RFC 3339/2822/850/1036/7231, SQL, `@timestamp`, `createFromFormat` (+ `!`, `\|`, `+`, `*`, `?`, `#`, `\`), `getLastErrors`, `createFromIsoFormat` (en), `createSafe/createStrict`, strict mode | WP5 | L | Overflow-on-invalid matches PHP (`2021-02-30` → `2021-03-02` [measured]); `createSafe` throws [measured] |
| WP7b Parsing (free-form timelib port) | Tokenizer + grammar for php.net relative/compound formats; `modify()`; differential corpus | WP7a | XL | Corpus pass rate reported per grammar section; level stays Partial until 100% |
| WP8 Class shell + codegen | `CarbonBase`, `Carbon`, `CarbonImmutable`, `#commit` hook; generator for the ~595 magic members + 214 properties-as-methods; coverage gate against inventory; `Factory`/`FactoryImmutable` creators | WP5, WP6, WP7a | L | Generator fails on any un-mapped inventory member; mutable/immutable property tests |

**Milestone 2 exit:** creating, parsing (structured), arithmetic, comparisons, boundaries, formatting (non-localized) and timezone basics work for both classes. English only. API matrix "implementation status" column filled for these families.

### Milestone 3 — Advanced date functionality — **complete 2026-12-25** (see handoff.md; deferred to M4: `forHumans`, localized period `toString`, locale-aware enum helpers)

| WP | Content | Depends on | Size |
|---|---|---|---|
| WP9 CarbonInterval | Constructors (positional, ISO 8601, Carbon short grammar, `createFromFormat`), unit setters, arithmetic (mutable), `cascade` with factors (verified defaults [source]), `total*`, comparisons via reference date, `format`/`spec`, `toDuration`/`fromDuration`, rounding | WP5–WP8 | L |
| WP10 Difference | `diffIn*` port (signed floats, interpolation — [measured] 1.4827586206897), UTC variants, filtered diffs, weekdays/weekend days, `diff()` timelib_diff port incl. `days` | WP9 | L |
| WP11 CarbonPeriod (+Immutable) | All builders/setters, options bitmask, filters (+ END_ITERATION, attempts limits, PeriodFilterSafety), lazy iterator + PHP iterator methods, ISO 8601 repeating intervals, comparisons (`overlaps`, `follows`…), rounding, `EndlessPeriodError` | WP9 | L |
| WP5b Business days & week extras | `addWeekdays` edge cases with custom weekend days, `weekOfMonth`, `weekNumberInMonth`, `isoWeeksInYear`, `isLongIsoYear` | WP5 | S |

**Milestone 3 exit:** intervals, periods and differences are fixture-verified (English formatting).

### Milestone 4 — Localization — **complete 2026-12-25** (see handoff.md; all 824 locales at 100% of their fixture cases, matrix in docs/locales.md)

| WP | Content | Depends on | Size |
|---|---|---|---|
| WP12 i18n core | Translator (Symfony message selection, intervals, legacy plural index table), registry, fallback chain, loaders, `Language` metadata | WP3 | M |
| WP13 Humanize & localized formats | `diffForHumans` (all syntax modes, parts, join, short, options bitmask, `aUnit`, `minimumUnit`, `skip`, one/two-day words), `forHumans`, `calendar()`, `isoFormat` (all `getIsoUnits` tokens, L-formats, ordinals), `translatedFormat`, `createFromLocaleFormat`, `createFromLocaleIsoFormat`, `parseFromLocale`, `translateTimeString`, period `toString` translations | WP10, WP11, WP12 | L |
| WP14 Locale conversion | `tools/locales/convert.php`; all 824 files → data; port closures in priority order (en, fr, de, ar, ur, es, then the rest of §6 of API-COMPATIBILITY, then remaining); per-locale closure fixtures; generated `docs/locales.md` matrix | WP12 | XL (data: M; 76 closure files: L) |

**Milestone 4 exit:** priority locales (en, fr, de, ar, ur, es) at 100% fixture pass. The matrix is published and claims support only where 100% is reached.

### Milestone 5 — Advanced Carbon features — **complete 2026-12-25** (see handoff.md)

| WP | Content | Depends on | Size |
|---|---|---|---|
| WP15 Macros | Factory-scoped registry, `macro/mixin/genericMacro/hasMacro/getMacro/resetMacros`, local macros via settings, prototype shims, declaration-merging types, collision rejection | WP8 | M |
| WP16 Serialization | `toJSON` + `serializeUsing`/`toJsonFormat`, envelope `serialize()`/`fromSerialized()`, interval/period forms | WP8, WP9, WP11 | S |
| WP17 Test clocks | `setTestNow` (value/closure), `withTestNow` (sync/async), `setTestNowAndTimezone`, `sleep` (async), AsyncLocalStorage propagation, `radiocarbon/testing` (`travelTo/travelBack`) | WP3 | M |
| WP18 tz datasets | `tools/data/extract-tz.php` → abbreviations, locations, per-country lists; optional entry points; `format('T')`, `getAbbr`, `listAbbreviations`, `getLocation`, `toRegionName` switch to dataset | WP4, WP6 | M |
| WP8b Settings completion | instance `settings()`, deprecated static setters on default factory, `getSettings`, strict mode effects on string APIs | WP8 | S |

### Milestone 6 — Compatibility and release — **complete 2026-12-25** (see handoff.md; npm publication pending the owner's decision)

| WP | Content | Depends on | Size |
|---|---|---|---|
| WP19 Compatibility suite | Full fixture corpus generation (all inventory families, every §19 edge case), engine matrix, tzdb-mismatch tagging, coverage report = inventory rows × fixture presence | all | L |
| WP20 Release prep | Benchmarks (tinybench, native vs polyfill), API reference (TypeDoc) + guides listed in spec §22, migration guide from PHP Carbon (from API-COMPATIBILITY §5/§7), examples (JS+TS), dual ESM/CJS build, `d.ts` validation (`attw`, `tsd`), CI pipeline, bundle-size report | WP19 | L |

---

## 3. Prioritisation rationale

1. **Engine and context first.** Every other module needs the adapter and settings scope. Building them later would mean refactoring global state out.
2. **Core arithmetic before formatting/parsing.** Overflow and DST correctness (D-07, D-08) are the highest-value, highest-risk behaviours, and they underpin intervals, periods and differences.
3. **Structured parsing before free-form.** It unblocks tests and fixtures; free-form timelib grammar proceeds in parallel and is not allowed to block milestones.
4. **Codegen inside M2.** Generating the magic members early forces the inventory to stay an executable completeness gate from the start.
5. **Localization after differences and periods.** `diffForHumans` and period strings need their numeric engines. English-only formatting in M2–M3 keeps tests deterministic.

---

## 4. Risks

| Risk | Impact | Likelihood | Mitigation |
|---|---|---|---|
| timelib free-form grammar is large and quirky | `parse`/`modify` parity | High | Differential corpus; Partial label until parity; strict mode for structured input; no guessing |
| tzdb drift between PHP (2026.6) and host ICU (2026c) [measured] | flaky fixtures | Medium | Version-stamped fixtures, mismatch tagging (D-17); option of bundling own tzdb (D-01 rejected alternative) |
| Native Temporal implementations incomplete/buggy across hosts | wrong results on some hosts | Medium (one gap already measured on Node 24) | Capability probe + 3-engine CI matrix (D-01) |
| Safari native Temporal status unverified [external, conflicting] | polyfill size on Safari | Low (polyfill works) | Verify before release; probe makes it safe either way |
| 76 locale files with closures; Symfony plural table | localization parity | Medium | Script-converted data; per-closure fixtures; support claimed only at 100% |
| Float differences in `diffIn*` | test flakiness | Low | Reproduce PHP operation order; ≤1 ULP tolerance documented (D-11) |
| Bundle size of ~1,000 generated methods | browser cost | Medium | Measure in WP8; delegate one-liners; optional "lite" class without generated families if needed (would be documented) |
| Spec items that are not Carbon API (API-COMPATIBILITY §7) | scope creep / duplicate APIs | Medium | Reviewer decisions requested before WP8 |

---

## 5. Pre-M2 decisions

All resolved on 2026-12-25. See the decision record at the top of [TECHNICAL-DECISIONS.md](TECHNICAL-DECISIONS.md). Package `radiocarbon`; deprecated Carbon members dropped (D-23).
