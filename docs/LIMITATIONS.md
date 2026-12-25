# Known limitations

The current limits of radiocarbon v0.5.0, collected from the milestone log ([handoff.md](../handoff.md)). Behaviours that differ from PHP Carbon *on purpose* are listed separately in [API-COMPATIBILITY.md §5](../API-COMPATIBILITY.md#5-behavioural-differences-that-cannot-be-eliminated). Each entry says why the limit exists and whether it is planned to change.

Measured figures (from the test suite on Node 24.21 / temporal-polyfill 1.0.9): 43,646 of 43,760 fixture cases identical to PHP Carbon 3.16.1. Each of the 114 differences is documented in `tests/compatibility/known-divergences.json`.

## Language and runtime limits (cannot be removed)

| Limit | Why | What to do instead |
|---|---|---|
| PHP magic properties are methods (`d.year()`, not `d.year`) | A JS object cannot have a property and a method with the same name (D-04) | Call the method |
| No catch-all method calls: a generic macro does not run for an arbitrary name (`d.anything()`) | JS has no equivalent of PHP's `__call` without a `Proxy` on every instance | `d.callMacro('anything', …)`; registered macros get real methods |
| `Carbon.sleep()` is asynchronous | JS cannot block a thread | `await Carbon.sleep(n)` |
| `==` compares object identity | JS semantics | `eq()`, `gt()`, `lt()` …; `<` and `>` work through `valueOf()` |
| Dates are limited to ±271,821 years; `startOfTime()`/`endOfTime()` return Temporal's limits | Temporal's representable range | — |
| Precision is microseconds by default (nanoseconds stored; D-03) | Carbon/PHP precision | `settings({ precision: 'nanosecond' })` |

## Data sources

| Limit | Why | Status |
|---|---|---|
| UTC offsets follow the Temporal engine's timezone database. When it differs from PHP's, offsets differ: 112 fixture cases on Node 24. Most are pre-1970 history of zones that IANA made aliases (e.g. Africa/Accra → Africa/Abidjan); 4 are rule changes newer than Node's tzdata 2026c; 10 involve PHP's `Factory` pseudo-zone. Abbreviations still match PHP. | Arithmetic must use the engine's rules; PHP bundles its own timezonedb (2026.6) | Shrinks as engines update tzdata; tracked per case |
| Timezone abbreviations, locations and identifier lists need a 314 KB dataset. Node loads it automatically. Browsers and bundlers must `import 'radiocarbon/data/tz'`; without it, `T` falls back to Intl names and the list/location methods throw `UnsupportedOperationError`. | Size; JS hosts expose none of this data | By design (D-12) |
| Locales load synchronously: Node reads them from disk; elsewhere `import 'radiocarbon/locales/<id>'` is required | Carbon's `locale()` is synchronous, so an async loader cannot back it | By design (D-13) |
| Locale fallback strips the last subtag instead of calling ICU's `locale_parse`. Same result for underscore tags; `@variant` tags were only tested with the shipped files. | No ICU locale parser in JS | — |

## Behaviour and coverage

| Limit | Why | Status |
|---|---|---|
| The free-form parser (`parse()`, `modify()`) is a port of PHP's timelib grammar and passes 215 parse cases plus the modify/change cases. The grammar is large, so the parser is rated **Partial** until a wider differential corpus has run. | Size of the php.net date grammar (D-10) | Corpus expansion in Milestone 6 |
| In browsers, concurrent async `withTestNow()` scopes share one clock | No `AsyncLocalStorage` in browsers | Use one factory per test (D-15) |
| `CarbonInterval.setCascadeFactors()` is global, and interval/period macro registries are per class, as in Carbon (static in PHP) | Mirrors Carbon's static state | — |
| In CommonJS, `index.cjs` and `native.cjs` are separate bundles. Locale and timezone data and the test clock of `radiocarbon/testing` are shared, but other module state (factories, macros) is not. | Two entry bundles | Use one entry per application |
| The main bundle always contains English and all 142 locale functions (496 KB unminified, 120 KB gzipped, temporal-polyfill excluded) | Not optimised yet | Bundle-size work in Milestone 6 |
| Native Temporal on Safari is unverified; the polyfills have not been run against test262 | Not measured yet | Milestone 6 |

## Project status

| Item | Status |
|---|---|
| npm | Not published yet; install from GitHub (README) |
| CI, ESLint, property-based tests, API reference | Milestone 6 |
