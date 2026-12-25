# Temporal API and polyfill evaluation (Milestone 1)

Decision summary: see [TECHNICAL-DECISIONS.md D-01](../../TECHNICAL-DECISIONS.md#d-01-datetime-engine-temporal-behind-an-adapter-with-capability-detection--review).

## 1. Why Temporal

Carbon's behaviour depends on four engine capabilities. Native `Date` lacks all of them; Temporal provides all of them:

| Required capability (spec §2) | `Date` | Temporal |
|---|---|---|
| IANA tz-aware wall-clock ↔ instant conversion with gap/overlap control | No (local or UTC only) | `ZonedDateTime`, `disambiguation`, `offset` options |
| Calendar arithmetic with explicit overflow | No | `add`/`with` + `overflow: 'constrain' \| 'reject'` |
| Sub-millisecond precision (Carbon needs µs) | ms only | ns (`epochNanoseconds: bigint`) |
| tz transition enumeration (`CarbonTimeZone::getTransitions`) | No | `getTimeZoneTransition('next' \| 'previous')` |
| Deterministic ISO 8601 parsing | `Date.parse` is implementation-defined for non-ISO input | strict RFC 9557 / ISO 8601 parsing |

Temporal does **not** provide what Carbon gets from PHP timelib:
- free-form relative parsing (`next monday`, `last day of next month`) → D-10;
- PHP `date()` and moment-style format tokens → `src/format`;
- timezone abbreviations (`PKT`) and zone.tab locations → D-12;
- PHP DateInterval semantics (mixed-sign components, `days` total, timelib day-borrowing) → D-11 and the CarbonInterval state model;
- Carbon's month/year overflow **default** (Temporal defaults to `constrain`) → D-07.

## 2. Platform status (as of 2026-12-25)

| Platform | Status | Evidence |
|---|---|---|
| TC39 | Stage 4, March 2026; ES2026 | [external] secondary sources (see Sources) |
| Node.js 26+ | on by default (V8 14.6) | [external] nodejs.org v26.0.0 release notes |
| Node.js 24 | behind `--harmony-temporal`; **incomplete** (no `getTimeZoneTransition`) | [measured] |
| Chrome/Edge 144+ | shipped | [external] |
| Firefox 139+ | shipped | [external] |
| Safari | **conflicting reports** (27.3 per one Dec-2026 source; "not shipped" per earlier-2026 sources) | [external], unverified |

## 3. Polyfills compared

| Criterion | @js-temporal/polyfill | temporal-polyfill | Notes |
|---|---|---|---|
| Version / last publish | 0.5.1 / 2025-03-31 | 1.0.9 / 2026-11-29 | [measured] npm registry |
| Licence | ISC | MIT | [measured] |
| Runtime deps | jsbi | temporal-spec, temporal-utils | [measured] |
| Min+gzip (esbuild, ESM) | 47,069 B | 19,345 B (2.43× smaller) | [measured] |
| Spec tracking | changelog says 0.5.0 includes TC39 changes to Mar 2025 | README claims near-complete compliance with "4 intentional deviations" | [external] READMEs; not verified with test262 |
| Behaviour on 7 Carbon-relevant probes | identical to native | identical to native | [measured] |
| Defers to native if present | no (ponyfill) | **yes, even when native is incomplete**; non-deferring `implementation` entry exists | [measured] |
| Origin | TC39 champions' reference polyfill | FullCalendar project | [external] |

**Recommendation:** `temporal-polyfill` as default, loaded through its non-deferring implementation entry after a capability probe of any native Temporal. `@js-temporal/polyfill` stays supported via engine injection and in CI. Before release, run the test262 Temporal subset against both, to replace the README claims above with measurements (added to WP20).

## 4. Sources

- [Node.js v26.0.0 release notes](https://nodejs.org/en/blog/release/v26.0.0)
- [Help Net Security — Node.js 26 ships with Temporal enabled by default](https://www.helpnetsecurity.com/2026/05/07/node-js-26-released/)
- [Socket — Temporal API ships in Chrome 144](https://socket.dev/blog/temporal-api-ships-in-chrome-144-major-shift-for-javascript-date-handling)
- [iocombats — Temporal reached Stage 4](https://iocombats.com/blogs/javascript-temporal-api-stage-4-replacing-date)
- [reptile.haus — Safari gap (2026)](https://reptile.haus/journal/javascript-temporal-api-2026-safari-gap-adoption/)
- [temporal-polyfill on npm](https://www.npmjs.com/package/temporal-polyfill)
- [@js-temporal/polyfill changelog](https://raw.githubusercontent.com/js-temporal/temporal-polyfill/HEAD/CHANGELOG.md)
