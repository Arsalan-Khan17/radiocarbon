# Changelog

## Unreleased (planned as 1.2.0)

- **New: `radiocarbon/lite`** for web pages: the common Carbon methods in 8.7 KiB gzipped, where the full library is 106 KiB. Same names, arguments and results, all 824 locales, no Temporal polyfill. What it leaves out throws an error. See [docs/LITE.md](docs/LITE.md).
- `radiocarbon` and `radiocarbon/native` are unchanged.

## 1.1.0 — 2026-12-28

A smaller package and bundle, and fixes for bundlers and CommonJS. The public API is unchanged.

- **Fixed: webpack** could not build an application that imports radiocarbon (`Can't resolve '../data/tz.json'`).
- **Fixed: Next.js** server components rendered empty or English text for locales other than English, because the locale files were not found.
- **Fixed: Vite** copied dozens of unused locale and timezone files into the build output.
- **Fixed: `require('radiocarbon')`** failed with `ERR_REQUIRE_ESM` in Jest and on early Node 22 versions (measured on 22.3), because `temporal-polyfill` is published as ES modules only. The CommonJS build now contains it.

- **npm package:** 2.9 MB unpacked instead of 15.5 MB, 0.55 MB to download instead of 2.1 MB, 702 files instead of 2,762. Each locale and the timezone dataset ship once instead of three times, the 411 locales whose messages equal another locale's share its file, the two CommonJS entries share one core, and source maps are no longer included.
- **Application bundle:** 87 KiB gzipped instead of 101 KiB without the polyfill (106 KiB instead of 120 KiB with it). The ported functions of other languages moved from the main bundle into their `radiocarbon/locales/<id>` modules, so French is now 1.5 KiB instead of 1.1 KiB.
- **`registerLocale()`:** raw Carbon locale data with `{"$fn": …}` references resolves only for English and for locales already loaded. Importing `radiocarbon/locales/<id>` is unaffected.
- **CommonJS:** `radiocarbon` and `radiocarbon/native` now share factories and macros when both are loaded.

## 1.0.1 — 2026-12-27

Documentation only; the library code is unchanged from 1.0.0.

- README: links the documentation site, [radiocarbon.js.org](https://radiocarbon.js.org).
- `package.json`: `homepage` points to the documentation site, so npm links it.

## 1.0.0 — 2026-12-26

The first stable release. The public API follows semantic versioning from here on. Changes since 1.0.0-rc.3:

- **Types:** the generated methods (`addMonthNoOverflow()`, `isMonday()`, `isSameDay()`, `floorMinutes()`, `daysUntil()`…) are now declared for TypeScript users. `dist/generated/magic.d.ts` was published, but no other declaration file referenced it, so calls to these methods failed to compile although they worked at run time. `npm run check:package` now covers every generated family.

## 1.0.0-rc.3 — 2026-12-26 (release candidate)

Documentation only; the library code is unchanged from 1.0.0-rc.1.

- README: the Brian Nesbitt credit now links to his GitHub profile. The homepage listed in Carbon's package metadata, markido.com, is now an unrelated product site.

## 1.0.0-rc.2 — 2026-12-26 (release candidate, npm dist-tag `next`)

Documentation only; the library code is unchanged from 1.0.0-rc.1.

- README: badges, an expanded Credits section for PHP Carbon (authors, documentation, Carbon's funding links), and a GitHub installation guide (tags, commits, `package.json`).
- First release published by CI through npm trusted publishing, with a provenance attestation.

## 1.0.0-rc.1 — 2026-12-25 (release candidate, npm dist-tag `next`)

The first version prepared for npm. The API is intended to be final for 1.0.0.

- **Compatibility:** 50,636 PHP-generated cases (50,494 identical; 142 documented by rule). Every public API member now has a test: 95.1% are compared with PHP output, and the rest are checked by unit tests.
- **Browsers:** the test suite runs in Chromium, Firefox and WebKit, on native Temporal and on the polyfill (`npm run test:browser`, in CI).
- **Linting:** oxlint, zero warnings (`npm run lint`, in CI). See D-25 for why not ESLint.
- **Parser fixes** (found by the linter, checked against PHP):
  - `"t10"`, `"T4"` and `"2026-06-15T10"` now parse; timelib's `timetiny24` rule was missing.
  - `"Sept 22 04.08.37"` now fails as in PHP (".37" is read as a timezone).
- **Fixes:**
  - `Translator.setFallbackLocales()` no longer loads the fallback's messages into the translator, matching Symfony.
  - `getFromCatalogue()` accepts a `MessageCatalogue`.
  - Type declarations added for 18 `CarbonInterval` and `CarbonPeriod` statics.
  - Error classes are exported as types too (`e as InvalidFormatError`).
- **Documented differences:** §5 rows 32–33 (`CarbonImmutable.setLocalTranslator()` returns a copy; `FactoryImmutable.setClassName(Carbon)` is honoured).
- **Package:** README rewritten for npm, with credits to Carbon; package description and keywords; `publishConfig.access`; a tag-triggered publish workflow using npm trusted publishing (`.github/workflows/release.yml`).

## v0.6.0 — 2026-12-25 (pre-release, not on npm)

- **Compatibility:** 50,620 PHP-generated cases (50,478 identical; 142 documented by rule); 95.1% of public API members tested against PHP.
- **Parser:** differentially tested on 4,438 inputs. Fixes to the timelib port:
  - the test-clock path for relative strings;
  - microseconds when a time is parsed;
  - `datetextual` separators;
  - no standalone `iso8601normtz` rule;
  - `msec` matched before `ms`;
  - case-sensitive `GMT` prefix;
  - a second timezone skipped without a lookup;
  - the double first/last-day-of pass;
  - `ago` without microseconds;
  - zones inside time tokens not counted.
- **Fixes:**
  - `add('day')`/`sub('day')`;
  - the `dayOfWeek(value)` setter;
  - `getPaddedUnit` pad constants;
  - `weekOfYear()` and the other `xOfY` getters read Carbon properties first;
  - `canBeCreatedFromFormat` with objects;
  - `Factory.make` timezone;
  - lazy `Factory.getTranslator`;
  - timezone defaults use the test clock;
  - `DateMalformedIntervalStringError`.
- **Packaging:** separate CommonJS type declarations (`.d.cts`); `arethetypeswrong` clean; class names survive minification; Node ≥ 22.
- **New:** `examples/`, `docs/coverage.md`, `docs/bundle-size.md`, `docs/benchmarks.md`, an API reference (`npm run docs:api`), and release checks in CI.

## v0.5.0 — 2026-12-25 (pre-release, not on npm)

First tagged version. It covers Carbon 3.16.1's API except the members dropped as deprecated (D-23); 2,949 of 2,951 inventory members are present, and the other 2 are replaced by planned equivalents. Fixture results: 43,646 of 43,760 cases identical to PHP Carbon. The 114 differences are documented one by one; 112 of them come from timezone-database differences. Known limitations: [docs/LIMITATIONS.md](docs/LIMITATIONS.md).

- **Core (M2):** `Carbon` (mutable) and `CarbonImmutable` on Temporal; parsing (port of PHP's timelib parser), `createFromFormat`, arithmetic with Carbon's overflow rules, boundaries, rounding, comparison, `diffIn*`, PHP `format()`, factories and settings.
- **Intervals and periods (M3):** `CarbonInterval`, `CarbonPeriod`/`CarbonPeriodImmutable`, `diff()` (port of PHP's diff algorithm), `toPeriod`, `range`, the `*Until` methods.
- **Localization (M4):** all 824 Carbon locales, Symfony-compatible message selection, `isoFormat`, `translatedFormat`, `calendar()`, `diffForHumans`, `forHumans`, locale-aware parsing.
- **Advanced features (M5):** macros, serialization (also reads PHP `serialize()` output), async-scoped test clocks, `radiocarbon/testing`, PHP timezone datasets (`T`, locations, identifier lists).
