# Changelog

## v0.5.0 — 2026-12-25 (pre-release, not on npm)

First tagged version. It covers Carbon 3.16.1's API except the members dropped as deprecated (D-23); 2,949 of 2,951 inventory members are present, and the other 2 are replaced by planned equivalents. Fixture results: 43,646 of 43,760 cases identical to PHP Carbon. The 114 differences are documented one by one; 112 of them come from timezone-database differences. Known limitations: [docs/LIMITATIONS.md](docs/LIMITATIONS.md).

- **Core (M2):** `Carbon` (mutable) and `CarbonImmutable` on Temporal; parsing (port of PHP's timelib parser), `createFromFormat`, arithmetic with Carbon's overflow rules, boundaries, rounding, comparison, `diffIn*`, PHP `format()`, factories and settings.
- **Intervals and periods (M3):** `CarbonInterval`, `CarbonPeriod`/`CarbonPeriodImmutable`, `diff()` (port of PHP's diff algorithm), `toPeriod`, `range`, the `*Until` methods.
- **Localization (M4):** all 824 Carbon locales, Symfony-compatible message selection, `isoFormat`, `translatedFormat`, `calendar()`, `diffForHumans`, `forHumans`, locale-aware parsing.
- **Advanced features (M5):** macros, serialization (also reads PHP `serialize()` output), async-scoped test clocks, `radiocarbon/testing`, PHP timezone datasets (`T`, locations, identifier lists).
