# Measured behaviours (Milestone 1)

All values on this page were **measured on 2026-12-25** on the development machine (Windows 11, Node 24.21.0, PHP 8.5.13). They are not estimates. Each section names the script that reproduces it.

## 1. PHP Carbon 3.16.1

Script: `php -d date.timezone=Asia/Karachi tools/carbon-reference/probe-behaviours.php`. Raw output: `tools/carbon-reference/probe-output.txt`.

| Probe | Result | Used by |
|---|---|---|
| Carbon / PHP / tzdb | 3.16.1 / 8.5.13 / 2026.6 | all |
| `createFromTimestamp(0)->tzName` | `+00:00` (an offset zone, **not** `UTC`) | WP7a, D-20 |
| `parse("2026-01-01")->tzName` (default tz Asia/Karachi) | `Asia/Karachi` | D-09 |
| `json_encode(parse("2026-01-01 10:00:00.123456","UTC"))` | `"2026-01-01T10:00:00.123456Z"` | D-14 |
| `(string) parse("2026-01-01 10:00:00","UTC")` | `2026-01-01 10:00:00` | WP6 |
| `startOfWeek` of Wed 2026-01-07, locale `en` / `en_US` / `ar` | 2026-01-05 (Mon) / 2026-01-04 (Sun) / 2026-01-03 (Sat) | week start comes from the locale (WP5, WP14) |
| `diffForHumans` 2026-01-01 vs 2026-12-25, `en` / `ur` | `11 months before` / `11 ماہ پہلے` | WP13 |
| NY 2026-03-07 12:00 `addDay()` / `addHours(24)` | 2026-03-08T12:00−04:00 / 2026-03-08T13:00−04:00 | D-08 |
| NY `create(2026,3,8,2,30)` (gap) | 2026-03-08T03:30:00−04:00 | D-08 |
| NY `create(2026,11,1,1,30)` (overlap) | 2026-11-01T01:30:00−04:00 (earlier offset) | D-08 |
| London `create(2026,3,29,1,30)` (gap) | 2026-03-29T02:30:00+01:00 | D-08 |
| 2024-01-31 `addMonth()` / `addMonthNoOverflow()` | 2024-03-02 / 2024-02-29 | D-07 |
| 2024-02-29 `addYear()` / `addYearNoOverflow()` | 2025-03-01 / 2025-02-28 | D-07 |
| 2024-01-01 `diffInDays("2023-12-25")` | −7 (signed) | D-11 |
| 2024-01-01 `diffInMonths("2024-02-15")` | 1.4827586206897 (= 1 + 14/29; Feb 2024 has 29 days, 14 elapsed) | D-11 |
| `format("T e P")`, Asia/Karachi, 2026-06-01 | `PKT Asia/Karachi +05:00` | D-12 |
| `createFromFormat("Y-m-d","2021-02-30")` | 2021-03-02 (overflows) | WP7a |
| `createSafe(2021,2,30)` | `InvalidDateException: day : 30 is not a valid value.` | WP7a, D-19 |
| `parse("last day of next month")`, testNow 2026-01-15 10:00 | 2026-02-28 10:00:00 | D-10 |
| CarbonInterval `add()` returns same object | true (mutable) | D-02 |
| `CarbonInterval::days(3)->addHours(5)->addMinutes(30)->totalHours` | 77.5 (= 3×24 + 5 + 30/60) | WP9 |
| CarbonPeriod `excludeEndDate()` returns same object | true (mutable) | D-02 |
| CarbonPeriodImmutable `excludeEndDate()` returns same object | false (copy) | D-02 |
| CarbonPeriod 2026-01-01..2026-01-10 `every('2 days')` | 01-01, 01-03, 01-05, 01-07, 01-09 | WP11 |
| `CarbonInterval::getCascadeFactors()` | ms=1000µs, s=1000ms, min=60s, h=60min, dayz=24h, weeks=7dayz, months=4weeks, years=12months | WP9 |

## 1b. PHP `DateTime::diff` calibration (Milestone 3)

Measured with PHP 8.5.13 to decide the day-borrowing direction of the timelib diff port (`src/core/timelibDiff.ts`):

| one → two (UTC unless noted) | y m d h i s · invert · days |
|---|---|
| 2023-01-31 → 2023-02-28 | 0 0 28 0 0 0 · 0 · 28 |
| 2023-01-31 → 2023-03-01 | 0 0 29 0 0 0 · 0 · 29 |
| 2024-01-31 → 2024-03-01 | 0 0 30 0 0 0 · 0 · 30 |
| 2023-03-01 → 2023-01-31 | 0 1 1 0 0 0 · 1 · 29 |
| 2024-02-29 → 2025-02-28 | 0 11 30 0 0 0 · 0 · 365 |
| NY 2026-03-08 01:30 → 03:30 | 0 0 0 1 0 0 · 0 · 0 |
| NY 2026-11-01 00:30 → 01:30 EST | 0 0 0 2 0 0 · 0 · 0 |

Conclusions: non-inverted diffs borrow from the months **before** the later date, walking backwards. Inverted diffs borrow forwards from the earlier date's month. The spring-forward correction looks up the transition at the later date's own instant; this was confirmed for both America/New_York and Australia/Sydney by fixture `interval.json`.

## 2. Temporal (native Node 24 flagged and polyfills)

Scripts: `tools/research/temporal-parity.mjs`, `tools/research/measure-polyfills.cjs`.

| Probe | native (Node 24.21, `--harmony-temporal`) | @js-temporal/polyfill 0.5.1 | temporal-polyfill 1.0.9 |
|---|---|---|---|
| `PlainDate 2024-01-31 + {months:1}` (default constrain) | 2024-02-29 | 2024-02-29 | 2024-02-29 |
| NY 2026-03-07T12:00 + 1 day | 2026-03-08T12:00−04:00 | same | same |
| NY 2026-03-08T02:30 → zoned (compatible) | 03:30−04:00 | same | same |
| NY 2026-11-01T01:30 → zoned (compatible) | 01:30−04:00 | (not run) | (not run) |
| Asia/Karachi offset on 1951-06-01 | +05:30 | +05:30 | +05:30 |
| `getTimeZoneTransition('next')` London from 2026-01-01 | **not a function** | 2026-03-29T02:00+01:00 | 2026-03-29T02:00+01:00 (when no native Temporal is present) |
| `Instant.fromEpochNanoseconds(1n)` | …00.000000001Z | same | same |
| until(2024-01-01 → 2024-02-15).total(months) | 1.4827586206896552 | same | same |
| Bundle (esbuild 0.28.2, minified ESM, browser) | — | 162,090 B; gzip-9 47,069 B; brotli 40,641 B | 55,852 B; gzip-9 19,345 B; brotli 17,392 B |
| Latest publish (npm registry) | — | 2025-03-31 | 2026-11-29 |
| Runtime deps | — | `jsbi` | `temporal-spec`, `temporal-utils` |

Observations:
- `temporal-polyfill`'s default entry returns the **native** Temporal whenever one exists (`const Temporal = NativeTemporal || Temporal$1` in its `index.js`). Under `--harmony-temporal` on Node 24 it therefore returned the incomplete native build, and `getTimeZoneTransition` failed. The library must capability-probe and load the polyfill implementation directly when native is incomplete (D-01). **Verified:** the package's `temporal-polyfill/implementation` export does not defer. Under `--harmony-temporal` it returned a separate implementation (`impl === native: false`), and `getTimeZoneTransition('next')` gave 2026-03-29T02:00:00+01:00[Europe/London].
- The Carbon month-interpolation result (1.4827586206897) and `Temporal.Duration.total` agree **for this one probe**. That is not evidence that the algorithms are equivalent, so D-11 still ports Carbon's algorithm.

## 3. Host timezone data

| Item | Value |
|---|---|
| PHP bundled tzdb | 2026.6 |
| Node 24.21.0 `process.versions.tz` / ICU | 2026c / 78.3 |
| `Intl.supportedValuesOf('timeZone').length` | 418 |
| Intl short tz name, Asia/Karachi (en-US) | `GMT+5` (PHP: `PKT`) |
| Intl short tz name, Europe/London 2026-07-01 (en-GB) | `BST` |

## 4. Carbon locale corpus

Measured with `grep` over `vendor/nesbot/carbon/src/Carbon/Lang`:

| Item | Count |
|---|---|
| Locale files | 824 |
| Files that `require` a parent locale | 702 |
| Files containing PHP closures (`function (` / `fn (`) | 76 |
| Closure count in priority locales | en 1, fr 1, de 1, es 5, tr 1, ru 9, pl 3, pt 1, it 2, nl 2, ja 3, hi 1, bn 2, id 1; ar 0, ur 0, zh 0, fa 0 |

## 5. Macros (Milestone 5)

Measured on PHP Carbon 3.16.1 with `tools/research/probe-macros.php` (test clock 2026-06-15 10:20:30 UTC). The expected values in `tests/unit/macros.test.ts` come from this run.

| Case | PHP result |
|---|---|
| `CarbonImmutable::macro()`, then call on `Carbon` | shared registry (default factory): works on both classes |
| `self::context()` in an instance call / static call | the instance / `null`; `$this` unset in a static call |
| Unknown macro, strict | `UnknownMethodException`: "Method noSuchMacro does not exist."; static: "Method Carbon\CarbonImmutable::noSuchMacro does not exist." |
| Unknown macro, `strictMode => false` | `null` |
| Generic macros | priority order, highest first; `BadMethodCallException` passes to the next one; also used for static calls |
| Local `macros` / `genericMacros` settings | override the registry; local generic macros are a flat list |
| Macro on a custom factory | visible to its dates only; dates of the default factory do not see it, and its dates do not see default macros |
| `mixin($object)` | registers the callables returned by its methods; non-callable results are ignored |
| `macro('addDay', …)` | registered (`hasMacro` true) but never called: the real method runs |
| `CarbonInterval::twice()` (static) | runs on a zero interval ("0 seconds") |
| Unknown interval macro | `BadFluentSetterException` "Unknown fluent setter 'x'"; static: `BadFluentConstructorException` "Unknown fluent constructor 'x'." |
| `CarbonPeriod` macros | registry shared with `CarbonPeriodImmutable`; unknown: `UnknownMethodException` |

## 6. Serialization (Milestone 5)

Measured with `tools/research/probe-serialization.php`.

| Case | PHP result |
|---|---|
| `serialize(CarbonImmutable)` | `O:22:"Carbon\CarbonImmutable":3:{date, timezone_type, timezone}`; `dumpLocale` added only with a local translator |
| Offset zone | `timezone_type` 1, `timezone` "+05:30"; round-trips |
| `CarbonImmutable::fromSerialized(serialize(Carbon))` and the reverse | `InvalidFormatException` "Invalid serialized value: …" |
| Second 01:30 of 2026-11-01 in America/New_York (EST, ts 1793514600) | restored as 01:30 EDT (ts 1793511000): PHP re-parses the wall time and loses one hour |
| `CarbonInterval` / `CarbonPeriod` `serialize()` / `fromSerialized()` | do not exist (only PHP's native `serialize()`); `CarbonInterval::fromSerialized` → `BadFluentConstructorException` |

## 7. Test clock, time bounds and timezone data (Milestone 5)

| Case | PHP result |
|---|---|
| `setTestNowAndTimezone('2026-06-15 10:00')` | default timezone unchanged (UTC); now 10:00+00:00 |
| `setTestNowAndTimezone('2026-06-15 10:00', 'Asia/Tokyo')` | default timezone Asia/Tokyo; now 19:00+09:00 (parsed in UTC, then converted) |
| `setTestNowAndTimezone(Carbon in America/New_York)` | default timezone America/New_York |
| `setTestNowAndTimezone(null)` | default timezone restored (UTC) |
| `setTestNowAndTimezone(closure)` | default timezone unchanged |
| `getWeekStartsAt()` / `('ar_EG')` / `getWeekEndsAt('fr')` | 1 / 6 / 0 |
| `getPaddedUnit('day')`, `('year', 6)`, `('hour', 3, 'x', STR_PAD_RIGHT)` on 2026-06-05 07:00 | "05", "002026", "7xx" |
| `CarbonImmutable::startOfTime()` / `endOfTime()` | years -1118290769066898816 / 1118290769066902787; the flag is cleared by any copy (`__clone`); `Carbon` has neither method |
| `CarbonImmutable::next(WeekDay::Friday)` | `TypeError` (only int or string modifiers are accepted) |
| Timezone database | PHP 8.5.13 bundles timezonedb **2026.6**; Node 24.21's ICU 78.3 uses tzdata **2026c** |
| Africa/Accra, Africa/Bamako, Africa/Addis_Ababa at 1900-07-01 | PHP -00:00 / -00:32 / +02:35 (own history, tzdb backzone); engine -00:16 / -00:16 / +02:27 (the linked zones Abidjan, Abidjan, Nairobi) |
| America/Winnipeg 2040-01-15 | PHP EST -05:00 (2026.6 rules); engine -06:00 (2026c) |
| `new DateTimeZone('GMT+0')` / `'GMT-0'` | type 1, `+00:00` (not the Etc identifiers) |
| `getTransitions()` with no arguments | explicit transitions up to 2037; 598 zones, 40,028 transitions; 11 legacy zones (CET, EST, …) return none |
| `listIdentifiers(PER_COUNTRY, 'pk')` | `[]` (country codes are uppercase); `'??'` includes the legacy zones |
| `listIdentifiers()` ordering | case-insensitive (`Australia/North` before `Australia/NSW`) |
