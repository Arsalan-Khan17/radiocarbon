# radiocarbon

A TypeScript/JavaScript port of [Carbon 3.x](https://carbonphp.github.io/carbon/), the PHP date library, built on the ECMAScript [Temporal](https://tc39.es/proposal-temporal/docs/) API.

```ts
import { CarbonImmutable } from 'radiocarbon';

CarbonImmutable.parse('2026-01-31').addMonthNoOverflow().toDateString();  // '2026-02-28'
CarbonImmutable.parse('2026-06-14 10:20:30').diffForHumans();           // '1 day ago'
CarbonImmutable.parse('2026-06-15 14:05').locale('fr').isoFormat('LLLL'); // 'lundi 15 juin 2026 14:05'
```

> **Status: v0.6.0, pre-release.** radiocarbon is not on npm yet; install it from GitHub (see below). Progress is recorded milestone by milestone in [handoff.md](handoff.md). The API follows Carbon 3.16.1, and every behaviour that differs from PHP is listed in [API-COMPATIBILITY.md §5](API-COMPATIBILITY.md#5-behavioural-differences-that-cannot-be-eliminated). Of 50,620 test cases whose expected output comes from real PHP Carbon, 50,478 match. The other 142 are documented one by one, and 112 of them come from differences between PHP's timezone database and the one the JavaScript engine uses. 95% of the public API members are tested against PHP ([docs/coverage.md](docs/coverage.md)).

The example outputs below are checked by `tests/unit/readme-examples.test.ts`. Unless stated otherwise, "now" is frozen at `2026-06-15 10:20:30` UTC.

## Contents

- [Installation](#installation)
- [Quick start](#quick-start)
- [Mutable and immutable dates](#mutable-and-immutable-dates)
- [Creating dates](#creating-dates)
- [Formatting](#formatting)
- [Arithmetic and boundaries](#arithmetic-and-boundaries)
- [Comparison](#comparison)
- [Differences and human-readable diffs](#differences-and-human-readable-diffs)
- [Time zones](#time-zones)
- [Localization](#localization)
- [Intervals (CarbonInterval)](#intervals-carboninterval)
- [Periods (CarbonPeriod)](#periods-carbonperiod)
- [Macros](#macros)
- [Testing with a fixed "now"](#testing-with-a-fixed-now)
- [Factories and settings](#factories-and-settings)
- [Serialization and JSON](#serialization-and-json)
- [Temporal engine](#temporal-engine)
- [Coming from PHP Carbon](#coming-from-php-carbon)
- [Development](#development)
- [Documentation](#documentation)

## Installation

radiocarbon needs Node.js 22 or later, or a modern browser or bundler. Its only runtime dependency is [`temporal-polyfill`](https://www.npmjs.com/package/temporal-polyfill), which is used until runtimes ship Temporal natively.

### From GitHub (until the npm release)

```sh
npm install github:Arsalan-Khan17/radiocarbon#v0.6.0
```

The package builds itself during installation (through its `prepare` script), so the first install takes a little longer. If your npm version blocks install scripts and `node_modules/radiocarbon/dist` is missing, run `npm install-scripts approve radiocarbon` (the command npm suggests), then install again. `#v0.6.0` pins the tagged release; use `#main` for the latest development version.

### From npm (after release)

```sh
npm install radiocarbon
```

### Importing

```ts
// ES modules
import { Carbon, CarbonImmutable, CarbonInterval, CarbonPeriod } from 'radiocarbon';

// CommonJS
const { Carbon, CarbonImmutable } = require('radiocarbon');
```

TypeScript declarations are included and do not need `@types/node`.

## Quick start

```ts
import { CarbonImmutable } from 'radiocarbon';

const now = CarbonImmutable.now('Asia/Karachi');
now.toDateTimeString();                       // '2026-06-15 15:20:30'

const d = CarbonImmutable.parse('2026-06-15 14:05:09');
d.addDays(10).toDateString();                 // '2026-06-25'
d.format('l jS \\of F Y h:i:s A');           // 'Monday 15th of June 2026 02:05:09 PM'
d.diffForHumans('2026-06-01');                // '2 weeks after'
d.locale('de').translatedFormat('l, j. F Y'); // 'Montag, 15. Juni 2026'
```

## Mutable and immutable dates

As in Carbon, there are two date classes:

- **`Carbon`** is mutable. Modifiers change the instance and return it.
- **`CarbonImmutable`** never changes. Every modifier returns a new instance. This is the recommended default.

```ts
const mutable = Carbon.parse('2026-01-31');
mutable.addMonth();
mutable.toDateString();   // '2026-03-03'  (Carbon's default month overflow)

const date = CarbonImmutable.parse('2026-01-31');
const next = date.addMonthNoOverflow();
date.toDateString();      // '2026-01-31'  (unchanged)
next.toDateString();      // '2026-02-28'
```

Both classes have the same methods. PHP magic properties become methods, because a JavaScript object cannot have a property and a method with the same name:

| PHP | radiocarbon |
|---|---|
| `$d->year` | `d.year()` |
| `$d->year = 2020` | `d.year(2020)` |
| `$d->dayName` | `d.dayName()` |
| `$d->age` | `d.age()` |

## Creating dates

```ts
CarbonImmutable.parse('2026-03-14 15:09:26', 'UTC').toIso8601String(); // '2026-03-14T15:09:26+00:00'
CarbonImmutable.parse('next friday 9am').toDateTimeString();           // '2026-06-19 09:00:00'
CarbonImmutable.create(2026, 2, 28, 18, 30, 0, 'Europe/London')?.toRfc2822String(); // 'Sat, 28 Feb 2026 18:30:00 +0000'
CarbonImmutable.createFromFormat('d/m/Y H:i', '31/12/2026 23:59', 'UTC')?.toDateTimeString(); // '2026-12-31 23:59:00'

CarbonImmutable.now();                    // current time, default timezone
CarbonImmutable.today(); CarbonImmutable.tomorrow(); CarbonImmutable.yesterday();
CarbonImmutable.createFromTimestamp(1781500830, 'Asia/Karachi');
CarbonImmutable.instance(new Date());     // from a JS Date or a Temporal object
```

`parse()` understands PHP's relative formats, such as `'first monday of next month'`, `'+2 weeks'` and `'last day of february'`. It is a port of PHP's own date parser (timelib), not a wrapper around `Date.parse`.

## Formatting

There are two format syntaxes: PHP's `format()` and Carbon's moment.js-style `isoFormat()`.

```ts
const d = CarbonImmutable.parse('2026-06-15 14:05:09');
d.format('Y-m-d H:i:s');                   // '2026-06-15 14:05:09'
d.isoFormat('dddd, MMMM Do YYYY, h:mm a'); // 'Monday, June 15th 2026, 2:05 pm'
d.toFormattedDateString();                 // 'Jun 15, 2026'
d.toDayDateTimeString();                   // 'Mon, Jun 15, 2026 2:05 PM'
String(d);                                 // '2026-06-15 14:05:09'
d.toIso8601String(); d.toAtomString(); d.toRfc2822String(); d.toCookieString();
```

## Arithmetic and boundaries

```ts
const d = CarbonImmutable.parse('2026-06-15 14:05:09');
d.addDays(10).toDateString();                    // '2026-06-25'
d.subWeeks(2).toDateString();                    // '2026-06-01'
d.addYears(1).startOfMonth().toDateTimeString(); // '2027-06-01 00:00:00'
d.endOfWeek().toDateTimeString();                // '2026-06-21 23:59:59'
d.next(Carbon.FRIDAY).toDateString();            // '2026-06-19'
d.addWeekdays(5).toDateString();                 // '2026-06-22'

d.addMonthsNoOverflow(1); d.addUnit('hour', 3); d.add(2, 'days'); d.add('P1DT2H');
d.startOfDay(); d.endOfQuarter(); d.firstOfMonth(Carbon.MONDAY); d.roundHour();
```

Month and year overflow follow Carbon: `addMonth()` overflows into the next month, while the `NoOverflow` variants stop at the end of the month.

## Comparison

```ts
const d = CarbonImmutable.parse('2026-06-15 14:05:09');
d.isWeekend();                                     // false
d.isMonday();                                      // true
d.gt('2026-01-01');                                // true
d.between('2026-06-01', '2026-06-30');             // true
d.isSameMonth('2026-06-30');                       // true
d.isBirthday(CarbonImmutable.parse('1990-06-15')); // true

d.eq('2026-06-15 14:05:09'); d.lte('2026-07-01'); d.isToday(); d.isFuture(); d.isLeapYear();
d.min('2026-01-01'); d.closest('2026-01-01', '2026-07-01');
```

## Differences and human-readable diffs

As in Carbon 3, the `diffIn*` methods return signed floats:

```ts
const d = CarbonImmutable.parse('2026-06-15 14:05:09');
d.diffInDays('2026-07-01');               // 15.413090277777778
d.diffInMonths('2026-08-01');             // 1.5294545250896057
d.diffInHours('2026-06-14 14:05:09');     // -24
Math.floor(d.diffInDays('2026-07-01'));   // 15
```

`diff()` returns a `CarbonInterval`:

```ts
const iv = d.diff('2027-08-20 16:00');
[iv.y, iv.m, iv.d];   // [1, 2, 5]
iv.forHumans();       // '1 year 2 months 5 days 1 hour 54 minutes 51 seconds'
```

Human-readable differences:

```ts
CarbonImmutable.parse('2026-06-14 10:20:30').diffForHumans();                // '1 day ago'
CarbonImmutable.parse('2026-06-15 13:00').diffForHumans();                   // '2 hours from now'
d.diffForHumans('2026-06-01');                                               // '2 weeks after'
CarbonImmutable.parse('2024-02-10').diffForHumans({ parts: 3 });             // '2 years 4 months 5 days ago'
CarbonImmutable.parse('2026-06-15 10:15:00').diffForHumans({ short: true }); // '5m ago'
d.ago(); d.fromNow(); d.toNow(); d.timespan('2025-01-01');
```

`diffForHumans()` accepts Carbon's options:

- `syntax`, `parts`, `join`, `short`, `aUnit`, `minimumUnit` and `skip`;
- `options` flags such as `Carbon.JUST_NOW`, `Carbon.ONE_DAY_WORDS` and `Carbon.ROUND`.

## Time zones

Time zones use IANA names. Offsets and daylight saving time come from the Temporal engine's time-zone database.

```ts
CarbonImmutable.parse('2026-06-15 12:00', 'UTC').setTimezone('Asia/Karachi').toDateTimeString(); // '2026-06-15 17:00:00'
CarbonImmutable.parse('2026-06-15 12:00', 'UTC').shiftTimezone('Asia/Karachi').toIso8601String(); // '2026-06-15T12:00:00+05:00'
CarbonImmutable.parse('2026-03-29 00:30', 'Europe/London').addHours(1).toIso8601String();          // '2026-03-29T02:30:00+01:00'
new CarbonTimeZone('America/New_York').toOffsetName(CarbonImmutable.parse('2026-01-01'));          // '-05:00'
```

- `setTimezone()` keeps the instant and changes the wall-clock time.
- `shiftTimezone()` keeps the wall-clock time and changes the instant.
- The London example adds one hour across the start of daylight saving time.

`setDefaultTimezone('Asia/Karachi')` sets the process-wide default time zone, like PHP's `date_default_timezone_set()`.

Timezone abbreviations (`format('T')`, for example `PKT` or `CEST`), `getLocation()`, `listIdentifiers()` and `listAbbreviations()` use a dataset extracted from PHP, about 300 KB. Node loads it automatically. In browsers and bundlers, add `import 'radiocarbon/data/tz'` if you need these features. Without the dataset, `T` falls back to the browser's short names (`GMT+5`, shown as `+05`), and the list and location methods throw an `UnsupportedOperationError`.

## Localization

All 824 Carbon locales are included. English is bundled; other locales load the first time they are used.

```ts
const d = CarbonImmutable.parse('2026-06-15 14:05:09');
d.locale('fr').isoFormat('LLLL');                    // 'lundi 15 juin 2026 14:05'
d.locale('fr').diffForHumans('2026-06-20');          // '4 jours avant'
d.locale('de').translatedFormat('l, j. F Y');        // 'Montag, 15. Juni 2026'
d.locale('ar').isoFormat('dddd D MMMM');             // 'الاثنين 15 يونيو'
d.locale('ur').diffForHumans('2026-06-15 16:05:09'); // '2 گھنٹے پہلے'
d.locale('ja').calendar('2026-06-14 09:00');         // '明日 14:05'

Carbon.setLocale('es');                                   // global default
Carbon.parse('2026-06-15').isoFormat('dddd D [de] MMMM'); // 'lunes 15 de junio'

CarbonImmutable.parseFromLocale('3 juin 2026', 'fr', 'UTC').toDateString(); // '2026-06-03'
Unit.Hour.plural('fr');                                                     // 'heures'
WeekDay.fromName('mercredi', 'fr');                                         // WeekDay.Wednesday
```

**Loading locales**

- **Node.js:** nothing to do. Locale data is read from the package the first time a locale is used.
- **Bundlers, browsers and edge runtimes:** import each locale you need once, for example in your entry file:

  ```ts
  import 'radiocarbon/locales/fr';
  import 'radiocarbon/locales/ur';
  ```

- **Custom locales and overrides:** use any of these:
  - `registerLocale({ locale: 'xx_Custom', messages: { ... } })`
  - `Translator.get('fr').setMessages('fr', { ... })`
  - `setLocaleLoader((id) => data)`

Locale names are normalised as in Carbon: `'fr-ca'` becomes `fr_CA`, and `'zh-hant'` becomes `zh_Hant`. An unknown regional variant falls back to its language. Test results for each locale are in [docs/locales.md](docs/locales.md).

## Intervals (CarbonInterval)

```ts
const iv = CarbonInterval.create('P1Y2M10DT2H30M');
iv.forHumans();                                      // '1 year 2 months 1 week 3 days 2 hours 30 minutes'
iv.locale('es').forHumans({ parts: 2, join: true }); // '1 año y 2 meses'
CarbonInterval.hours(36).cascade().forHumans();      // '1 day 12 hours'
CarbonInterval.minutes(90).totalHours();             // 1.5
CarbonInterval.fromString('2 weeks 3 days').forHumans({ short: true }); // '2w 3d'
CarbonImmutable.parse('2026-06-15').add(CarbonInterval.days(3));
```

`CarbonInterval` is mutable, as in Carbon. Call `copy()` before changing an interval that other code also uses.

## Periods (CarbonPeriod)

```ts
const period = CarbonPeriod.create('2026-06-01', '1 week', '2026-06-30');
period.toArray().map((d) => d.toDateString()); // ['2026-06-01', '2026-06-08', '2026-06-15', '2026-06-22', '2026-06-29']
period.count();                                // 5
String(period);                                // 'Every 1 week from 2026-06-01 to 2026-06-30'

for (const day of CarbonPeriod.create('2026-06-01', '2026-06-07')) {
  console.log(day.toDateString());
}

CarbonPeriod.create('2026-06-01', '2026-06-14').filter('isWeekday').count(); // 10
CarbonImmutable.parse('2026-06-01').daysUntil('2026-06-05');                 // a CarbonPeriod
```

Iteration is lazy. A period with no end date and no recurrence limit can still be iterated with `for…of`, but calling `toArray()` or `count()` on it throws `EndlessPeriodError`.

## Macros

As with `Carbon::macro()`, you can add your own methods:

```ts
CarbonImmutable.macro('isPayday', function (this: CarbonImmutable) {
  return this.day() === 25;
});
CarbonImmutable.parse('2026-06-25').isPayday(); // true

// Declare its type once, anywhere in your project:
declare module 'radiocarbon' {
  interface CarbonMacros {
    isPayday(): boolean;
  }
}
```

- **`this`:** inside a macro, `this` is the date. In a static call such as `CarbonImmutable.isPayday()`, it is the class.
- **`CarbonImmutable.this()`:** returns the date, or "now" in a static call.
- **Other macro methods:** `mixin(obj)`, `genericMacro(fn, priority)`, `hasMacro()`, `getMacro()` and `resetMacros()` work as in Carbon.
- **Intervals and periods:** `CarbonInterval` and `CarbonPeriod` have their own `macro()`. Declare their types in `CarbonIntervalMacros` and `CarbonPeriodMacros`.
- **Built-in names:** a macro named like an existing method is rejected with `InvalidArgumentError`. PHP Carbon accepts such a macro, but it can never be called.

## Testing with a fixed "now"

```ts
CarbonImmutable.setTestNow('2026-06-15 10:20:30'); // now(), today(), parse('tomorrow'), diffForHumans()…
CarbonImmutable.setTestNow(null);                  // back to the real clock

CarbonImmutable.withTestNow('2000-01-01 00:00:00', () => CarbonImmutable.now().toDateTimeString());
// '2000-01-01 00:00:00'
```

`withTestNow()` restores the previous clock afterwards, also when the callback throws or its promise rejects. On Node, Bun and Deno each async callback keeps its own clock, even when several run at the same time.

Laravel-style helpers are available from `radiocarbon/testing`:

```ts
import { travelTo, travelBack } from 'radiocarbon/testing';

travelTo('2026-06-15 10:20:30'); // same as CarbonImmutable.setTestNow(...)
travelBack();                    // same as CarbonImmutable.setTestNow(null)
```

`CarbonImmutable.setTestNowAndTimezone(date, 'Asia/Tokyo')` also switches the default time zone, as in Carbon. In browsers, concurrent async callbacks share one clock; give each test its own factory (see the next section) to keep tests independent.

## Factories and settings

A factory creates dates with its own settings: locale, time zone, test clock, macros, overflow rules, strict mode and string formats.

```ts
const paris = new FactoryImmutable({ locale: 'fr', timezone: 'Europe/Paris' });
paris.make('2026-06-15 12:00').isoFormat('LLLL'); // 'lundi 15 juin 2026 12:00'
paris.setTestNow('2026-01-01');
paris.now();

CarbonImmutable.parse('2026-01-31').settings({ monthOverflow: false }).addMonth(); // per instance
```

Static settings such as `Carbon.setLocale()` and `Carbon.setTestNow()` apply to the default factory.

## Serialization and JSON

```ts
JSON.stringify({ at: CarbonImmutable.parse('2026-06-15 10:20:30', 'UTC') });
// '{"at":"2026-06-15T10:20:30.000000Z"}'

const s = CarbonImmutable.parse('2026-06-15 10:20:30.123456', 'Asia/Karachi').serialize();
// '{"$carbon":1,"type":"date","class":"CarbonImmutable","date":"2026-06-15 10:20:30.123456","timezone_type":3,"timezone":"Asia/Karachi","epochNs":"1781500830123456000"}'
CarbonImmutable.fromSerialized(s).toIso8601String(); // '2026-06-15T10:20:30+05:00'
```

- **JSON format:** change it with `factory.serializeUsing(format)`, where `format` is a format string or a function.
- **PHP data:** `fromSerialized()` also reads PHP's `serialize()` output for `Carbon\Carbon` and `Carbon\CarbonImmutable`, for example values cached by a Laravel application.
- **Other types:** intervals, periods and time zones also have `serialize()` and `fromSerialized()`.
- **Not serialized:** settings and functions. PHP Carbon does not serialize them either.

## Temporal engine

By default, radiocarbon uses the runtime's native Temporal when it passes a capability check, and the bundled `temporal-polyfill` otherwise. `engineName()` returns the name of the engine in use.

- **Native only:** `import { … } from 'radiocarbon/native'` includes no polyfill. It throws at import time if the runtime has no usable Temporal.
- **Custom engine:** `configureEngine(TemporalImplementation, 'name')` switches to another implementation, such as `@js-temporal/polyfill`.

## Coming from PHP Carbon

Most code translates line by line: `$date->addDays(3)` becomes `date.addDays(3)`, and `Carbon::parse()` becomes `Carbon.parse()`. The main differences are:

- **Properties:** magic properties are methods (`d.year()`, `d.dayName()`).
- **Deprecated methods:** Carbon's deprecated methods are not provided.
- **Sleep:** `Carbon.sleep()` is asynchronous.
- **Comparison:** use `eq()`, `gt()` and the other comparison methods, because `==` compares object identity in JavaScript. `<` and `>` work, through `valueOf()`.
- **Immutability:** `CarbonImmutable` never changes the original instance. In PHP Carbon, `locale()` and `settings()` change the receiver even on immutable instances.

[API-COMPATIBILITY.md §5](API-COMPATIBILITY.md#5-behavioural-differences-that-cannot-be-eliminated) lists every difference with its reason, and [docs/LIMITATIONS.md](docs/LIMITATIONS.md) lists the current limitations.

## Development

```sh
npm install
npm run check                                   # type check, codegen check and all tests (50,620 PHP-generated cases)
npm run build                                   # dist/: ESM, CJS, .d.ts + .d.cts, locale modules, timezone data
RADIOCARBON_ENGINE=js-temporal npx vitest run   # run the tests on @js-temporal/polyfill
npm run check:package                           # pack, install in a clean project, smoke + type tests (needs network)
npm run examples                                # run examples/ (after build)
npm run size                                    # docs/bundle-size.md (after build)
npm run bench                                   # micro-benchmarks (after build), see docs/benchmarks.md
npm run docs:api                                # API reference in docs/api (TypeDoc)
```

Regenerating the PHP reference data (`npm run fixtures`) needs PHP 8.2 or later and Composer (see `tools/carbon-reference`). Runnable examples are in [examples/](examples/).

## Documentation

| Document | Purpose |
|---|---|
| [handoff.md](handoff.md) | Milestone log: status, verification, limitations, next steps |
| [API-COMPATIBILITY.md](API-COMPATIBILITY.md) | Carbon API compatibility, known differences and implementation status |
| [docs/LIMITATIONS.md](docs/LIMITATIONS.md) | Known limitations and why they exist |
| [docs/coverage.md](docs/coverage.md) | Which API members are tested against PHP |
| [docs/bundle-size.md](docs/bundle-size.md), [docs/benchmarks.md](docs/benchmarks.md) | Measured bundle sizes and micro-benchmarks |
| [examples/](examples/) | Runnable examples (JS, CommonJS, TypeScript) |
| [docs/locales.md](docs/locales.md) | Generated locale compatibility matrix |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Architecture |
| [TECHNICAL-DECISIONS.md](TECHNICAL-DECISIONS.md) | Decisions and the evidence behind them |
| [IMPLEMENTATION-PLAN.md](IMPLEMENTATION-PLAN.md) | Roadmap and milestones |
| [docs/api-inventory/](docs/api-inventory/INDEX.md) | Member-by-member inventory of Carbon 3.16.1 |
| [plan.md](plan.md) | Project specification |

## License

[MIT](LICENSE). Locale data comes from Carbon and parent-locale data from Symfony, both MIT; timezone data comes from the IANA tz database (public domain). See [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
