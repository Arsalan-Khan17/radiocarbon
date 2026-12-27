# radiocarbon/lite

The part of Carbon that web pages use, without Temporal or a polyfill: 8.7 KiB gzipped, or 10.0 KiB with French ([measured](bundle-size.md)). The full library is 106 KiB in the same test.

```ts
import { Carbon, CarbonImmutable } from 'radiocarbon/lite';
import 'radiocarbon/locales/fr'; // each language you show

const start = CarbonImmutable.parse('2026-03-29T09:00:00Z').setTimezone('Asia/Karachi').locale('fr');

start.isoFormat('LLLL');                                      // dimanche 29 mars 2026 14:00
start.addMonthsNoOverflow(1).toDateString();                  // 2026-04-29
start.diffForHumans('2026-03-27 11:30', { parts: 2 });        // 2 jours 2 heures après
```

Names, arguments and results are those of the full library, so code moves between the two by changing the import. `import … from 'radiocarbon'` is unchanged.

## What it has

| | |
|---|---|
| Create | `parse`, `now`, `today`, `tomorrow`, `yesterday`, `create`, `createFromTimestamp`, `createFromTimestampMs`, `new Carbon()`, `setTestNow` |
| Change | `add`, `sub` and `addDays()`-style methods from milliseconds to millennia, weekdays, `…NoOverflow()`, `startOf…()`, `endOf…()`, `setDate`, `setTime`, `year(2027)`-style setters, `setTimezone`, `utc` |
| Read | `year()` to `second()`, `dayOfWeek`, `dayOfWeekIso`, `dayOfYear`, `daysInMonth`, `quarter`, `week`, `isoWeek`, `timestamp`, `isLeapYear`, `tzName` |
| Compare | `eq`, `ne`, `gt`, `gte`, `lt`, `lte` and their long names, `isBefore`, `isAfter`, `between`, `isSame…()`, `isToday`, `isTomorrow`, `isYesterday`, `isPast`, `isFuture`, `isWeekend`, `isWeekday`, `isMonday()`… |
| Difference | `diffInMilliseconds()` to `diffInMillennia()`, `diffForHumans` with `parts`, `join`, `short`, `syntax` and `aUnit`, `from`, `fromNow`, `ago` |
| Text | `format`, `isoFormat`, `calendar`, `toDateString` and similar, `toISOString`, `toJSON`, all 824 locales |

## What needs the full library

Lite throws an error that says so. It does not guess.

- Phrases and other date formats: `parse()` reads ISO-like text only (`2026-03-29`, `2026-03-29 14:30`, `2026-03-29T14:30:00Z`, `…+05:00`), not `next friday` or `29/03/2026`. There is no `createFromFormat`.
- `CarbonInterval`, `CarbonPeriod`, macros, factories, settings and serialization.
- `format()` codes `T`, `I`, `B`, `x` and `X`, and the era and week-year tokens of `isoFormat()`.
- The timezone names `CET`, `EET`, `MET` and `WET`. PHP reads them as fixed offsets and browsers as places with summer time. Use a city.

## Differences to know

- **Milliseconds, not microseconds.** `endOfDay()` is `23:59:59.999`, and JSON ends in `.999000Z` where the full library gives `.999999Z`.
- **Languages are never loaded for you**, on Node.js either. Without the import you get English.
- **Its own state.** `setTestNow()`, `setLocale()` and `setDefaultTimezone()` of one library do not affect the other. Lite accepts dates of the full library, and compares them with its own.
- **Timezones come from the platform** (Intl), as in the full library.

## How it is tested

- Every PHP Carbon 3.16.1 result in the test suite that lite can express: 22,053 cases. 103 of them differ from PHP in the way already documented for the full library, mostly timezone history before 1970. The rest are identical.
- 4,000 random samples for each of 15 groups of methods against the full library, half of them next to clock changes and month ends, in 18 timezones and 20 languages: identical.
- Differences and offsets in Chromium, Firefox and WebKit.
- `npm run size` fails if lite grows over 9 KiB gzipped.
