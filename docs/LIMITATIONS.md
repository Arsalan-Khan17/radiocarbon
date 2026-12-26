# Known limitations

The current limits of radiocarbon 1.0.1, collected from the milestone log ([handoff.md](../handoff.md)). Behaviours that differ from PHP Carbon *on purpose* are listed separately in [API-COMPATIBILITY.md §5](../API-COMPATIBILITY.md#5-behavioural-differences-that-cannot-be-eliminated). Each entry says why the limit exists and whether it is planned to change.

Measured figures (from the test suite on Node 24.21 / temporal-polyfill 1.0.9): 50,494 of 50,636 fixture cases identical to PHP Carbon 3.16.1. Each of the 142 differences is explained by a rule in `tools/fixtures/classify-divergences.mjs`, which names the decision behind it. 95.1% of the public API members are called by a PHP-checked case; 2.1% by unit tests only; 2.8% (80 members, mostly ones that take callbacks or translator objects) by no test ([coverage.md](coverage.md)).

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
| The free-form parser (`parse()`, `modify()`) is a port of PHP's timelib grammar. It passes 4,454 differential cases: 215 hand-picked, 1,239 covering every format family on php.net and their combinations, and 3,000 seeded random combinations. A finite corpus cannot prove a grammar this large equivalent, so inputs outside these families may still differ. | Size of the php.net date grammar (D-10) | Report differences as issues; each becomes a fixture |
| In browsers, concurrent async `withTestNow()` scopes share one clock | No `AsyncLocalStorage` in browsers | Use one factory per test (D-15) |
| `CarbonInterval.setCascadeFactors()` is global, and interval/period macro registries are per class, as in Carbon (static in PHP) | Mirrors Carbon's static state | — |
| In CommonJS, `index.cjs` and `native.cjs` are separate bundles. Locale and timezone data and the test clock of `radiocarbon/testing` are shared, but other module state (factories, macros) is not. | Two entry bundles | Use one entry per application |
| An application bundle of the main entry is 101 KiB gzipped without the polyfill (120 KiB with it), measured in [bundle-size.md](bundle-size.md). It always contains English, the 142 locale functions and the language-name list; unused methods cannot be tree-shaken because they live on the class prototypes, as in Carbon. | Carbon's API is instance methods; the language list backs `Language` synchronously | Possible later: lazy language names |
| The polyfills have not been run against test262 by this project. Native Temporal was measured in Chromium 161, Firefox 162 and WebKit 27.2 (Playwright 1.66.1); other browser versions were not tested. | Not measured | Open |
| Speed: with temporal-polyfill most operations run at 40k–1.4M ops/s on the measured machine; with `@js-temporal/polyfill` they are 10–50× slower | Polyfill cost ([benchmarks.md](benchmarks.md)) | Native Temporal will be faster; not yet measured |

## Project status

| Item | Status |
|---|---|
| npm | Published: 1.0.1 (`latest`), 1.0.0 and the release candidates 1.0.0-rc.1 to rc.3. CI publishing (trusted publishing) is blocked by an npm registry bug for repositories that use GitHub's immutable OIDC subject format ([npm/cli#9969](https://github.com/npm/cli/issues/9969)), so versions are published by hand and have no provenance attestation |
| CI | Tests on Node 22/24/26 × two engines, browser tests (Chromium, Firefox, WebKit × native/polyfill), lint, package check, `arethetypeswrong`, examples, bundle size, API reference |
| Linting | oxlint, zero warnings (`npm run lint`). ESLint with typescript-eslint cannot run: it does not support TypeScript 7 (D-25) |
