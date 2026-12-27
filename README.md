# radiocarbon

[![npm](https://img.shields.io/npm/v/radiocarbon)](https://www.npmjs.com/package/radiocarbon)
[![CI](https://github.com/Arsalan-Khan17/radiocarbon/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Arsalan-Khan17/radiocarbon/actions/workflows/ci.yml)
[![Port of PHP Carbon 3.16.1](https://img.shields.io/badge/port%20of-PHP%20Carbon%203.16.1-blue)](https://github.com/CarbonPHP/carbon)
[![Node.js](https://img.shields.io/node/v/radiocarbon)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/npm/l/radiocarbon)](https://github.com/Arsalan-Khan17/radiocarbon/blob/main/LICENSE)

**PHP Carbon for JavaScript and TypeScript.** radiocarbon is a port of [Carbon](https://carbonphp.github.io/carbon/) to TypeScript. Carbon is the PHP date library by Brian Nesbitt, kylekatarnls and contributors, and Laravel uses it for every date (`Illuminate\Support\Carbon` extends it). radiocarbon is built on the ECMAScript [Temporal](https://tc39.es/proposal-temporal/docs/) API.

**Documentation, with runnable examples: [radiocarbon.js.org](https://radiocarbon.js.org)**

```ts
import { Carbon } from 'radiocarbon';

Carbon.parse('2026-01-31').addMonthNoOverflow().toDateString();   // '2026-02-28'
Carbon.parse('2026-06-14 10:20:30').diffForHumans();             // '1 day ago'
Carbon.parse('2026-06-15 14:05').locale('fr').isoFormat('LLLL'); // 'lundi 15 juin 2026 14:05'
```

If you know Carbon from Laravel or PHP, you already know this library. The same API (`parse`, `addMonthNoOverflow`, `diffForHumans`, `isoFormat`, `startOfWeek`, `CarbonInterval`, `CarbonPeriod`…) behaves the same way, checked against real PHP Carbon by more than 50,000 test cases.

## Credits

radiocarbon would not exist without **[PHP Carbon](https://github.com/CarbonPHP/carbon)**, created by **[Brian Nesbitt](https://github.com/briannesbitt)** and maintained by **[kylekatarnls](https://github.com/kylekatarnls)**, with Carbon's many [contributors](https://github.com/CarbonPHP/carbon/graphs/contributors). The credit for what radiocarbon does belongs to them:

- the API design: every method name, option and constant;
- the behaviour, down to month overflow and rounding rules;
- the 824 translated locale files;
- the documentation that this port follows.

radiocarbon reproduces that work in JavaScript and checks itself against Carbon 3.16.1. Carbon is MIT-licensed; its license notice is in [THIRD-PARTY-NOTICES.md](https://github.com/Arsalan-Khan17/radiocarbon/blob/main/THIRD-PARTY-NOTICES.md).

- Carbon's documentation: [carbonphp.github.io/carbon](https://carbonphp.github.io/carbon/). Most of it applies to radiocarbon too; [Coming from PHP Carbon](#coming-from-php-carbon) lists the differences.
- If radiocarbon is useful to you, consider supporting Carbon through [GitHub Sponsors](https://github.com/sponsors/kylekatarnls) or [Open Collective](https://opencollective.com/Carbon#sponsor). These are the funding links in Carbon's own package metadata.
- Please report radiocarbon problems [here](https://github.com/Arsalan-Khan17/radiocarbon/issues), not to the Carbon project.

Also credited:
- [Symfony Translation](https://github.com/symfony/translation): the message-selection rules and the parent-locale map, which Carbon uses (MIT).
- The [IANA tz database](https://www.iana.org/time-zones) (public domain), through PHP's timezonedb, for timezone abbreviations and locations.
- [temporal-polyfill](https://github.com/fullcalendar/temporal-polyfill) (MIT), which provides Temporal where the runtime does not have it.
- PHP's date parser, [timelib](https://github.com/derickr/timelib) by Derick Rethans. radiocarbon's parser is a port of its grammar.

radiocarbon is an independent project. It is not affiliated with or endorsed by the Carbon project or Laravel.

## Status

**Version 1.2.0.** The public API is stable and follows [semantic versioning](https://semver.org/): breaking changes only in a new major version. Please report problems on the [issue tracker](https://github.com/Arsalan-Khan17/radiocarbon/issues).

- **Compatibility:** 50,494 of 50,636 test cases give exactly PHP Carbon's output. Each of the other 142 is a documented difference with a stated reason, and 112 of them come from differences between PHP's timezone database and the JavaScript engine's ([details](https://github.com/Arsalan-Khan17/radiocarbon/blob/main/API-COMPATIBILITY.md#5-behavioural-differences-that-cannot-be-eliminated)).
- **Coverage:** every public API member has a test. 95% are compared directly with PHP output ([coverage](https://github.com/Arsalan-Khan17/radiocarbon/blob/main/docs/coverage.md)).
- **Platforms:** Node.js 22, 24 and 26; Chromium, Firefox and WebKit (Safari's engine), each on its native Temporal and on the polyfill.
- **Known limitations:** [docs/LIMITATIONS.md](https://github.com/Arsalan-Khan17/radiocarbon/blob/main/docs/LIMITATIONS.md).

## Contents

- [Installation](#installation)
- [Quick start](#quick-start)
- [Carbon and CarbonImmutable](#carbon-and-carbonimmutable)
- [Creating dates](#creating-dates)
- [Getters and setters](#getters-and-setters)
- [Formatting](#formatting)
- [Arithmetic](#arithmetic)
- [Start and end of units, navigation, rounding](#start-and-end-of-units-navigation-rounding)
- [Comparison](#comparison)
- [Differences and human-readable output](#differences-and-human-readable-output)
- [Time zones](#time-zones)
- [Localization](#localization)
- [Intervals (CarbonInterval)](#intervals-carboninterval)
- [Periods (CarbonPeriod)](#periods-carbonperiod)
- [Enums](#enums)
- [Macros](#macros)
- [Testing: freezing "now"](#testing-freezing-now)
- [Factories and settings](#factories-and-settings)
- [Serialization and JSON](#serialization-and-json)
- [Errors](#errors)
- [Browsers, bundlers and the Temporal engine](#browsers-bundlers-and-the-temporal-engine)
- [Coming from PHP Carbon](#coming-from-php-carbon)
- [Development](#development)
- [Documentation](#documentation)
- [License](#license)

## Installation

### From npm

```sh
npm install radiocarbon
```

```sh
pnpm add radiocarbon
yarn add radiocarbon
bun add radiocarbon
```

Only the npm command is tested by this project; the others are the standard commands of those package managers.

### From GitHub

You can also install straight from the [GitHub repository](https://github.com/Arsalan-Khan17/radiocarbon), for example to try a fix before it is published:

```sh
npm install github:Arsalan-Khan17/radiocarbon#v1.2.0   # a release tag (recommended)
npm install github:Arsalan-Khan17/radiocarbon#main          # the latest commit on main
npm install github:Arsalan-Khan17/radiocarbon#<commit-sha>  # one exact commit
```

In `package.json`, the same reference looks like this:

```json
{
  "dependencies": {
    "radiocarbon": "github:Arsalan-Khan17/radiocarbon#v1.2.0"
  }
}
```

- **What happens:** npm clones the repository and builds the package on install (the `prepare` script). This takes about half a minute and needs Git. Measured with npm 11.19 on Node 24, from both the tag and `main`.
- **Warnings:** npm may print an `install-scripts` warning during the build; the install still completes.
- **Tags and versions:** each [release](https://github.com/Arsalan-Khan17/radiocarbon/releases) has a tag. Pin a tag or commit rather than `main` so installs are reproducible.

### Requirements

radiocarbon needs **Node.js 22 or later**, or any current browser or bundler. Its only runtime dependency is [`temporal-polyfill`](https://www.npmjs.com/package/temporal-polyfill), which is used when the runtime has no usable native Temporal.

```ts
// ES modules
import { Carbon, CarbonImmutable, CarbonInterval, CarbonPeriod } from 'radiocarbon';

// CommonJS
const { Carbon } = require('radiocarbon');
```

TypeScript declarations are included, for both ES modules and CommonJS. They do not require `@types/node`.

### In a web page

`radiocarbon/lite` has the methods most pages need in 8.7 KiB gzipped, with the same names and results:

```ts
import { CarbonImmutable } from 'radiocarbon/lite';

CarbonImmutable.parse('2026-03-29T09:00:00Z').setTimezone('Asia/Karachi').isoFormat('LLLL');
// Sunday, March 29, 2026 2:00 PM
```

It leaves out periods, intervals, macros and phrases such as `next friday`. [What it has and what it does not](https://github.com/Arsalan-Khan17/radiocarbon/blob/main/docs/LITE.md).

## Quick start

In the examples below, "now" is frozen at `2026-06-15 10:20:30` UTC and the default timezone is UTC. Every output shown is checked by an automated test ([tests/unit/readme-examples.test.ts](https://github.com/Arsalan-Khan17/radiocarbon/blob/main/tests/unit/readme-examples.test.ts)).

```ts
import { Carbon } from 'radiocarbon';

const now = Carbon.now('Asia/Karachi');
now.toDateTimeString();                             // '2026-06-15 15:20:30'

const date = Carbon.parse('2026-06-15 14:05:09');
date.format('l jS \\of F Y h:i:s A');              // 'Monday 15th of June 2026 02:05:09 PM'
date.diffForHumans('2026-06-01');                   // '2 weeks after'

date.addDays(10);                                   // Carbon is mutable: date itself changes
date.toDateString();                                // '2026-06-25'
date.locale('de').translatedFormat('l, j. F Y');    // 'Donnerstag, 25. Juni 2026'
```

## Carbon and CarbonImmutable

As in PHP Carbon, there are two date classes with the same methods:

- **`Carbon`** is mutable. Methods such as `addDays()`, `setTimezone()` or `startOfMonth()` change the date they are called on and return it, so calls can be chained. This is the class this README uses, as most Laravel code does.
- **`CarbonImmutable`** never changes. The same methods return a new date and leave the original untouched.

```ts
const a = Carbon.parse('2026-01-31');
const b = a.addMonth();             // changes a, and returns a
b === a;                            // true
a.toDateString();                   // '2026-03-03' (Carbon's default month overflow)

const c = Carbon.parse('2026-01-31');
const d = c.copy().addMonthNoOverflow();  // copy() first to keep c
c.toDateString();                   // '2026-01-31'
d.toDateString();                   // '2026-02-28'

const e = CarbonImmutable.parse('2026-01-31');
const f = e.addMonthNoOverflow();   // a new date; e is unchanged
e.toDateString();                   // '2026-01-31'
f.toDateString();                   // '2026-02-28'

Carbon.parse('2026-06-15').toImmutable();          // a CarbonImmutable
CarbonImmutable.parse('2026-06-15').toMutable();   // a Carbon
```

Use `copy()` (or `clone()`) on a `Carbon` before changing it whenever other code still needs the original value. If you would rather never think about it, use `CarbonImmutable` everywhere; everything in this README works the same with it.

**PHP properties are methods.** In PHP you read `$date->year` and write `$date->year = 2027`. JavaScript cannot have a property and a method with the same name, so radiocarbon uses one method for both: `date.year()` reads, and `date.year(2027)` sets. The same applies to `month()`, `day()`, `hour()`, `dayOfWeek()`, `dayName()`, `age()`, `timestamp()` and every other Carbon property.

## Creating dates

```ts
Carbon.parse('2026-03-14 15:09:26', 'UTC').toIso8601String();  // '2026-03-14T15:09:26+00:00'
Carbon.parse('next friday 9am').toDateTimeString();             // '2026-06-19 09:00:00'
Carbon.parse('first monday of next month').toDateString();      // '2026-07-06'
Carbon.parse('last day of february 2024').toDateString();       // '2024-02-29'
new Carbon('2026-06-15 10:00', 'Asia/Tokyo').toIso8601String(); // '2026-06-15T10:00:00+09:00'

Carbon.create(2026, 2, 28, 18, 30, 0, 'Europe/London')?.toRfc2822String(); // 'Sat, 28 Feb 2026 18:30:00 +0000'
Carbon.createFromDate(2026, 12, 25)?.toDateString();            // '2026-12-25'
Carbon.createFromTime(9, 30)?.toDateTimeString();               // '2026-06-15 09:30:00' (today)
Carbon.createFromFormat('d/m/Y H:i', '31/12/2026 23:59', 'UTC')?.toDateTimeString(); // '2026-12-31 23:59:00'
Carbon.createFromTimestamp(1781500830, 'Asia/Karachi').toDateTimeString();         // '2026-06-15 10:20:30'
Carbon.createFromTimestampMs(1781500830123).format('Y-m-d H:i:s.v');               // '2026-06-15 05:20:30.123'
Carbon.instance(new Date('2026-06-15T05:20:30Z')).toIso8601String();                // '2026-06-15T05:20:30+00:00'

Carbon.today().toDateTimeString();      // '2026-06-15 00:00:00'
Carbon.tomorrow().toDateString();       // '2026-06-16'
Carbon.yesterday().toDateString();      // '2026-06-14'

Carbon.make('2026-06-15')?.toDateString();  // '2026-06-15'
Carbon.make(null);                          // null
```

- **`parse()`** understands PHP's relative and absolute formats, such as `'+2 weeks'`, `'last day of next month'`, `'tomorrow noon'`, RFC 2822 and ISO 8601. It is a port of PHP's own date parser, not a wrapper around `Date.parse`, and it is checked against PHP on 4,454 inputs.
- **`instance()`** also accepts Temporal objects.
- **Invalid values:** out-of-range values overflow as in PHP, so `Carbon.create(2026, 2, 30)` gives `2026-03-02`. `Carbon.createSafe(2026, 2, 30)` throws instead. Unparsable strings throw `InvalidFormatError`.

## Getters and setters

```ts
const d = Carbon.parse('2026-06-15 14:05:09.123456');

d.year();        // 2026
d.month();       // 6
d.day();         // 15
d.hour();        // 14
d.minute();      // 5
d.second();      // 9
d.micro();       // 123456
d.dayOfWeek();   // 1 (0 = Sunday)
d.dayOfYear();   // 166
d.weekOfYear();  // 25 (ISO week)
d.daysInMonth(); // 30
d.quarter();     // 2
d.dayName();     // 'Monday'
d.monthName();   // 'June'
d.timestamp();   // 1781532309
d.tzName();      // 'UTC'
d.get('dayOfYear'); // 166

d.year(2027).month(1).day(10);   // setters change d and can be chained
d.toDateString();                // '2027-01-10'
d.setTime(8, 0);
d.toDateTimeString();            // '2027-01-10 08:00:00'
d.set({ hour: 20, minute: 30 });
d.format('H:i');                 // '20:30'

Carbon.parse('2026-06-15').isWeekday(); // true
Carbon.parse('2024-01-01').isLeapYear(); // true
```

## Formatting

There are two format syntaxes, as in Carbon:

- PHP's `format()` (`Y-m-d H:i:s`);
- Carbon's moment.js-style `isoFormat()` (`dddd, MMMM Do YYYY`), which is localized.

```ts
const d = Carbon.parse('2026-06-15 14:05:09');

d.format('Y-m-d H:i:s');                    // '2026-06-15 14:05:09'
d.format('D, d M Y');                       // 'Mon, 15 Jun 2026'
d.isoFormat('dddd, MMMM Do YYYY, h:mm a');  // 'Monday, June 15th 2026, 2:05 pm'
d.isoFormat('LL');                          // 'June 15, 2026'

d.toDateString();          // '2026-06-15'
d.toTimeString();          // '14:05:09'
d.toDateTimeString();      // '2026-06-15 14:05:09'
d.toFormattedDateString(); // 'Jun 15, 2026'
d.toDayDateTimeString();   // 'Mon, Jun 15, 2026 2:05 PM'
d.toIso8601String();       // '2026-06-15T14:05:09+00:00'
d.toISOString();           // '2026-06-15T14:05:09.000000Z'
d.toRfc2822String();       // 'Mon, 15 Jun 2026 14:05:09 +0000'
d.toCookieString();        // 'Monday, 15-Jun-2026 14:05:09 UTC'
d.toArray();               // { year: 2026, month: 6, day: 15, dayOfWeek: 1, hour: 14, … }

String(d);                 // '2026-06-15 14:05:09'
FactoryImmutable.getDefaultInstance().setToStringFormat('jS F Y');
String(d);                 // '15th June 2026'
Carbon.resetToStringFormat();
```

## Arithmetic

`Carbon` is mutable, so each line below changes `d`:

```ts
const d = Carbon.parse('2026-06-15 14:05:09');

d.addDays(10);                  // 2026-06-25 14:05:09
d.subWeeks(2);                  // 2026-06-11 14:05:09
d.addHours(3).addMinutes(30);   // 2026-06-11 17:35:09
d.add(1, 'year').sub('2 months');
d.toDateString();               // '2027-04-11'
d.add(CarbonInterval.days(3));
d.toDateString();               // '2027-04-14'
```

Every unit has `add…`, `sub…` and singular forms: `addYears`, `addMonths`, `addWeeks`, `addDays`, `addHours`, `addMinutes`, `addSeconds`, `addMilliseconds`, `addMicroseconds`, `addQuarters`, `addDecades`, `addCenturies`, `addWeekdays`… Fractions and negative values work where Carbon supports them.

**Month overflow** follows Carbon. `addMonth()` overflows into the next month, while the `NoOverflow` variants stop at the end of the month:

```ts
Carbon.parse('2026-01-31').addMonth().toDateString();           // '2026-03-03'
Carbon.parse('2026-01-31').addMonthNoOverflow().toDateString(); // '2026-02-28'
Carbon.parse('2024-02-29').addYear().toDateString();            // '2025-03-01'
Carbon.parse('2024-02-29').addYearNoOverflow().toDateString();  // '2025-02-28'
Carbon.parse('2026-06-19').addWeekdays(1).toDateString();       // '2026-06-22' (Friday → Monday)
Carbon.parse('2026-06-15').addDays(-1).toDateString();          // '2026-06-14'
Carbon.parse('2026-06-15 10:00').addHours(1.5).toDateTimeString(); // '2026-06-15 11:30:00'
```

The default overflow can be changed per factory or per date with `settings({ monthOverflow: false })`.

## Start and end of units, navigation, rounding

Each line below starts with `d.copy()`, so `d` itself stays at Wednesday, 17 June:

```ts
const d = Carbon.parse('2026-06-17 14:05:09');

d.copy().startOfDay().toDateTimeString();        // '2026-06-17 00:00:00'
d.copy().endOfMonth().toDateTimeString();        // '2026-06-30 23:59:59'
d.copy().startOfWeek().toDateString();           // '2026-06-15' (Monday)
d.copy().startOfQuarter().toDateString();        // '2026-04-01'

d.copy().next(Carbon.FRIDAY).toDateString();     // '2026-06-19'
d.copy().previous('monday').toDateString();      // '2026-06-15'
d.copy().firstOfMonth(Carbon.MONDAY).toDateString();  // '2026-06-01'
d.copy().lastOfMonth(Carbon.FRIDAY).toDateString();   // '2026-06-26'
d.copy().nthOfMonth(2, Carbon.TUESDAY);          // the 2nd Tuesday, 2026-06-09
d.copy().nthOfMonth(5, Carbon.FRIDAY);           // false (June 2026 has only four Fridays)

d.copy().roundHour().toDateTimeString();         // '2026-06-17 14:00:00'
d.copy().ceilMinutes(15).toDateTimeString();     // '2026-06-17 14:15:00'
d.copy().floorDay().toDateTimeString();          // '2026-06-17 00:00:00'
```

`startOf…` and `endOf…` exist for every unit, from microsecond to millennium.

## Comparison

```ts
const d = Carbon.parse('2026-06-15 14:05:09');

d.eq('2026-06-15 14:05:09');           // true
d.gt('2026-01-01');                    // true
d.lte('2026-06-15');                   // false ('2026-06-15' means midnight)
d.between('2026-06-01', '2026-06-30'); // true

d.isSameDay('2026-06-15 23:00');       // true
d.isSameMonth('2026-06-30');           // true
d.isMonday();                          // true
d.isWeekend();                         // false
d.isToday();                           // true
d.isFuture();                          // true (now is 10:20:30)
d.isCurrentMonth();                    // true
d.isBirthday(Carbon.parse('1990-06-15')); // true

d.closest(Carbon.parse('2026-01-01'), Carbon.parse('2026-07-01')).toDateString(); // '2026-07-01'
d.min(Carbon.parse('2026-01-01')).toDateString();                                 // '2026-01-01'

// the same instant in two timezones
Carbon.parse('2026-06-15 12:00', 'UTC').eq(Carbon.parse('2026-06-15 17:00', 'Asia/Karachi')); // true
d > Carbon.parse('2026-01-01');        // true (< and > compare through valueOf())
```

Use `eq()` and the other comparison methods rather than `==`, which compares object identity in JavaScript. Every unit has its `isSame…`, `isCurrent…`, `isNext…` and `isLast…` checks, for example `isSameQuarter()`, `isCurrentYear()` and `isNextWeek()`.

## Differences and human-readable output

As in Carbon 3, the `diffIn…` methods return **signed floats**. A difference into the past is negative unless you pass `true` for an absolute value:

```ts
const d = Carbon.parse('2026-06-15 14:05:09');

d.diffInDays('2026-07-01');              // 15.413090277777778
d.diffInDays('2026-06-01');              // -14.586909722222222
d.diffInDays('2026-06-01', true);        // 14.586909722222222
Math.floor(d.diffInDays('2026-07-01'));  // 15
d.diffInMonths('2026-08-01');            // 1.5294545250896057
d.diffInHours('2026-06-14 14:05:09');    // -24
```

`diff()` returns a [`CarbonInterval`](#intervals-carboninterval):

```ts
const iv = d.diff('2027-08-20 16:00');
[iv.y, iv.m, iv.d, iv.h];   // [1, 2, 5, 1]
iv.forHumans();             // '1 year 2 months 5 days 1 hour 54 minutes 51 seconds'
```

Human-readable differences:

```ts
Carbon.parse('2026-06-14 10:20:30').diffForHumans();                       // '1 day ago'
Carbon.parse('2026-06-15 13:00').diffForHumans();                          // '2 hours from now'
d.diffForHumans('2026-06-01');                                             // '2 weeks after'
Carbon.parse('2024-02-10').diffForHumans({ parts: 3 });                    // '2 years 4 months 5 days ago'
Carbon.parse('2024-02-10').diffForHumans({ parts: 3, join: true });        // '2 years, 4 months and 5 days ago'
Carbon.parse('2026-06-15 10:15:00').diffForHumans({ short: true });        // '5m ago'
Carbon.parse('2026-06-14').diffForHumans({ options: Carbon.ONE_DAY_WORDS }); // 'yesterday'

Carbon.parse('2026-06-12 08:30').ago();               // '3 days ago'
Carbon.parse('2026-06-14 09:00').calendar();          // 'Yesterday at 9:00 AM'
Carbon.parse('2025-03-01').timespan('2026-06-15');    // '1 year, 3 months, 2 weeks'
```

`diffForHumans()` accepts all of Carbon's options:

- `syntax`, `parts`, `join`, `short`, `aUnit`, `minimumUnit` and `skip`;
- the `options` flags, such as `Carbon.JUST_NOW`, `Carbon.ONE_DAY_WORDS`, `Carbon.TWO_DAY_WORDS` and `Carbon.ROUND`.

## Time zones

Time zones use IANA names; offsets (`'+05:30'`) and PHP abbreviations also work. Daylight saving time is handled by the Temporal engine.

```ts
const d = Carbon.parse('2026-06-15 12:00', 'UTC');
d.setTimezone('Asia/Karachi');      // same instant, new wall-clock time
d.toDateTimeString();               // '2026-06-15 17:00:00'

const e = Carbon.parse('2026-06-15 12:00', 'UTC');
e.shiftTimezone('Asia/Karachi');    // same wall-clock time, new instant
e.toIso8601String();                // '2026-06-15T12:00:00+05:00'

Carbon.parse('2026-03-29 00:30', 'Europe/London').addHours(1).toIso8601String(); // '2026-03-29T02:30:00+01:00' (across the DST gap)
Carbon.parse('2026-07-15', 'Europe/Paris').format('T P e');     // 'CEST +02:00 Europe/Paris'
Carbon.parse('2026-06-15', 'Asia/Karachi').utc().tzName();      // 'UTC'
Carbon.parse('2026-06-15 12:00', '+05:30').tzName();            // '+05:30'

new CarbonTimeZone('America/New_York').toOffsetName(Carbon.parse('2026-01-01')); // '-05:00'
new CarbonTimeZone('Asia/Karachi').getLocation();               // { country_code: 'PK', latitude: …, longitude: …, comments: '' }

setDefaultTimezone('Asia/Karachi');  // like PHP's date_default_timezone_set()
Carbon.parse('2026-06-15 12:00').tzName(); // 'Asia/Karachi'
```

PHP's timezone abbreviations (`PKT`, `CEST`, `EST`…), locations and identifier lists come from a dataset extracted from PHP, about 300 KB.

- **Node:** loads the dataset automatically.
- **Browsers and bundlers:** add `import 'radiocarbon/data/tz'` if you need these features.
- **Without the dataset:** `format('T')` falls back to the browser's short names, so Asia/Karachi shows `+05` instead of `PKT`.

## Localization

All **824 Carbon locales** are included. English is built in.

```ts
const d = Carbon.parse('2026-06-15 14:05:09');

d.copy().locale('fr').isoFormat('LLLL');                       // 'lundi 15 juin 2026 14:05'
d.copy().locale('fr').diffForHumans('2026-06-20');             // '4 jours avant'
d.copy().locale('de').translatedFormat('l, j. F Y');           // 'Montag, 15. Juni 2026'
d.copy().locale('ar').isoFormat('dddd D MMMM');                // 'الاثنين 15 يونيو'
d.copy().locale('ur').diffForHumans('2026-06-15 16:05:09');    // '2 گھنٹے پہلے'
d.copy().locale('ja').calendar('2026-06-14 09:00');            // '明日 14:05'
d.copy().locale('es').dayName();                               // 'lunes'

Carbon.setLocale('es');                                        // the global default
Carbon.parse('2026-06-15').isoFormat('dddd D [de] MMMM');      // 'lunes 15 de junio'
Carbon.setLocale('en');

Carbon.parseFromLocale('3 juin 2026', 'fr', 'UTC').toDateString();                       // '2026-06-03'
Carbon.createFromLocaleIsoFormat('D MMMM YYYY', 'fr', '3 juin 2026', 'UTC')?.toDateString(); // '2026-06-03'
Unit.Hour.plural('fr');                                        // 'heures'
WeekDay.fromName('mercredi', 'fr');                            // WeekDay.Wednesday
```

(`locale()` on a `Carbon` changes that date, which is why the examples use `copy()`.)

**Loading locales**

- **Node.js:** nothing to do. A locale is read from the package the first time it is used.
- **Browsers and bundlers:** import each locale you use once, for example in your entry file. Each one adds 1 to 2 KiB gzipped for most languages (French: 1.5 KiB).

  ```ts
  import 'radiocarbon/locales/fr';
  import 'radiocarbon/locales/ur';
  ```

- **Custom locales and overrides:**

  ```ts
  registerLocale({ locale: 'en_Pirate', messages: { ago: ':time back, arr' } });
  Carbon.parse('2026-06-12 10:20:30').locale('en_Pirate').diffForHumans(); // '3 days back, arr'

  Translator.get('fr').setMessages('fr', { ago: 'il y a :time (!)' });
  Carbon.parse('2026-06-12 10:20:30').locale('fr').diffForHumans();        // 'il y a 3 jours (!)'
  ```

  `setLocaleLoader((id) => data)` plugs in your own loader. On Node, `Translator.addDirectory()` reads folders of `<locale>.json` files.

Locale names are normalised as in Carbon: `'fr-ca'` becomes `fr_CA`, and `'zh-hant'` becomes `zh_Hant`. An unknown regional variant falls back to its language. The [locale matrix](https://github.com/Arsalan-Khan17/radiocarbon/blob/main/docs/locales.md) shows the test results for every locale.

## Intervals (CarbonInterval)

```ts
const iv = CarbonInterval.create('P1Y2M10DT2H30M');
iv.forHumans();                                              // '1 year 2 months 1 week 3 days 2 hours 30 minutes'
iv.copy().locale('es').forHumans({ parts: 2, join: true });  // '1 año y 2 meses'

CarbonInterval.hours(36).cascade().forHumans();              // '1 day 12 hours'
CarbonInterval.minutes(90).totalHours();                     // 1.5
CarbonInterval.fromString('2 weeks 3 days').forHumans({ short: true }); // '2w 3d'
CarbonInterval.days(3).addHours(5).spec();                   // 'P3DT5H'
CarbonInterval.make('PT90M')?.format('%h:%I');               // '0:90'
CarbonInterval.days(2).gt(CarbonInterval.hours(47));         // true
Carbon.parse('2026-06-15').add(CarbonInterval.weeks(2)).toDateString(); // '2026-06-29'
```

`CarbonInterval` is mutable, as in Carbon. Use `copy()` before changing an interval that other code also uses.

## Periods (CarbonPeriod)

```ts
const period = CarbonPeriod.create('2026-06-01', '1 week', '2026-06-30');
period.toArray().map((d) => d.toDateString()); // ['2026-06-01', '2026-06-08', '2026-06-15', '2026-06-22', '2026-06-29']
period.count();                                // 5
String(period);                                // 'Every 1 week from 2026-06-01 to 2026-06-30'

for (const day of CarbonPeriod.create('2026-06-01', '2026-06-07')) {
  console.log(day.format('D d'));              // 'Mon 01', 'Tue 02', … 'Sun 07'
}

CarbonPeriod.create('2026-06-01', '2026-06-14').filter('isWeekday').count();   // 10
CarbonPeriod.create('2026-06-01', '2026-06-30').excludeEndDate().count();      // 29
CarbonPeriod.create('R3/2026-06-01T00:00:00Z/P1M').toArray().map((d) => d.toDateString()); // ['2026-06-01', '2026-07-01', '2026-08-01']
Carbon.parse('2026-06-01').daysUntil('2026-06-05').count();                    // 5
CarbonPeriod.create('2026-06-01', '2026-06-10').overlaps('2026-06-05', '2026-06-20'); // true
```

Iteration is lazy. A period with no end date and no recurrence limit can still be iterated with `for…of`, but `toArray()` and `count()` on it throw `EndlessPeriodError`.

## Enums

```ts
Carbon.parse('2026-06-15').dayOfWeek() === WeekDay.Monday.value;     // true
Month.February.ofTheYear(2026).toDateString();                       // '2026-02-01'
Unit.Day.interval(3).forHumans();                                    // '3 days'
WeekDay.Friday.next(Carbon.parse('2026-06-15')).toDateString();      // '2026-06-19'
```

`WeekDay`, `Month` and `Unit` mirror Carbon's PHP enums. They work wherever Carbon accepts them, for example `Carbon.parse(…).startOf(Unit.Week)`.

## Macros

You can add your own methods, as with `Carbon::macro()` in PHP:

```ts
Carbon.macro('isPayday', function (this: Carbon) {
  return this.day() === 25;
});

Carbon.parse('2026-06-25').isPayday();           // true
CarbonImmutable.parse('2026-06-24').isPayday();  // false (macros are shared by both classes)
Carbon.hasMacro('isPayday');                     // true

// Declare the type once, anywhere in your project:
declare module 'radiocarbon' {
  interface CarbonMacros {
    isPayday(): boolean;
  }
}
```

- **`this`:** inside a macro, `this` is the date. In a static call such as `Carbon.isPayday()`, it is the class, and `Carbon.this()` returns "now".
- **Other macro methods:** `mixin()`, `genericMacro()`, `getMacro()` and `resetMacros()` work as in Carbon.
- **Intervals and periods:** `CarbonInterval` and `CarbonPeriod` have their own `macro()`. Declare their types in `CarbonIntervalMacros` and `CarbonPeriodMacros`.
- **Built-in names:** a macro named like an existing method is rejected with an error. PHP Carbon would accept it but never call it.

## Testing: freezing "now"

```ts
Carbon.setTestNow('2026-02-28 23:00:00');
Carbon.now().toDateTimeString();         // '2026-02-28 23:00:00'
Carbon.parse('tomorrow').toDateString(); // '2026-03-01'
Carbon.setTestNow(null);                 // back to the real clock

Carbon.withTestNow('2000-01-01 00:00:00', () => Carbon.now().toDateTimeString()); // '2000-01-01 00:00:00'
```

The frozen time affects `now()`, `today()`, relative strings such as `'tomorrow'`, and `diffForHumans()`. `withTestNow()` restores the previous clock afterwards, even when the callback throws or its promise rejects.

On Node, Bun and Deno, concurrent async callbacks each keep their own clock. In browsers they share one clock, so give each test its own factory (next section) to keep tests independent.

`Carbon.setTestNowAndTimezone(date, 'Asia/Tokyo')` also switches the default timezone. Laravel-style helpers are in `radiocarbon/testing`:

```ts
import { travelTo, travelBack } from 'radiocarbon/testing';

travelTo('2026-06-15 10:20:30');   // same as Carbon.setTestNow(...)
travelBack();                      // same as Carbon.setTestNow(null)
```

## Factories and settings

A factory creates dates with its own settings: locale, timezone, test clock, macros, overflow rules, strict mode and string formats.

```ts
const paris = new FactoryImmutable({ locale: 'fr', timezone: 'Europe/Paris' });
paris.make('2026-06-15 12:00').isoFormat('LLLL'); // 'lundi 15 juin 2026 12:00'
paris.setTestNow('2026-01-01');
paris.now().toDateString();                       // '2026-01-01'

// settings for a single date
Carbon.parse('2026-01-31').settings({ monthOverflow: false }).addMonth().toDateString(); // '2026-02-28'
String(Carbon.parse('2026-06-15').settings({ toStringFormat: 'd/m/Y' }));                // '15/06/2026'
```

Static settings such as `Carbon.setLocale()` and `Carbon.setTestNow()` apply to the default factory.

## Serialization and JSON

```ts
JSON.stringify({ at: Carbon.parse('2026-06-15 10:20:30', 'UTC') });
// '{"at":"2026-06-15T10:20:30.000000Z"}'

const s = Carbon.parse('2026-06-15 10:20:30.123456', 'Asia/Karachi').serialize();
// '{"$carbon":1,"type":"date","class":"Carbon","date":"2026-06-15 10:20:30.123456","timezone_type":3,"timezone":"Asia/Karachi","epochNs":"1781500830123456000"}'
Carbon.fromSerialized(s).toIso8601String();   // '2026-06-15T10:20:30+05:00'

// PHP serialize() output, e.g. a date cached by a Laravel application:
Carbon.fromSerialized('O:13:"Carbon\\Carbon":3:{s:4:"date";s:26:"2026-06-15 10:20:30.000000";s:13:"timezone_type";i:3;s:8:"timezone";s:3:"UTC";}').toDateTimeString();
// '2026-06-15 10:20:30'

FactoryImmutable.getDefaultInstance().serializeUsing('Y-m-d');
JSON.stringify(Carbon.parse('2026-06-15'));   // '"2026-06-15"'
```

- **Other types:** intervals, periods and timezones also have `serialize()` and `fromSerialized()`.
- **Not serialized:** settings and functions. PHP Carbon does not serialize them either.

## Errors

Every Carbon exception has a matching error class. Each one carries a stable `code`:

```ts
try {
  Carbon.parse('2026-13-45');
} catch (e) {
  if (e instanceof InvalidFormatError) {
    e.code;      // 'INVALID_FORMAT'
    e.message;   // PHP Carbon's message
  }
}
```

For example: `InvalidFormatError`, `InvalidTimeZoneError`, `UnknownUnitError`, `UnknownMethodError`, `EndlessPeriodError` and `InvalidIntervalError`. All of them extend `CarbonError`.

## Browsers, bundlers and the Temporal engine

radiocarbon runs in every current browser engine. CI runs the test suite in Chromium, Firefox and WebKit.

**Temporal engine.** radiocarbon uses the runtime's native Temporal when it passes a capability check, and the bundled polyfill otherwise. `engineName()` tells you which one is active. Chromium 161, Firefox 162 and WebKit 27.2 were all measured using native Temporal.

- **`radiocarbon/native`:** includes no polyfill. It throws at import time if the runtime has no usable Temporal.
- **`configureEngine(TemporalImplementation, 'name')`:** switches to another implementation, such as `@js-temporal/polyfill`.

**Bundle size.** `radiocarbon/lite` is 8.7 KiB gzipped. The main entry is about 87 KiB gzipped, plus 19 KiB for the polyfill. An extra locale such as French adds 1.5 KiB, and the timezone dataset 48 KiB ([details](https://github.com/Arsalan-Khan17/radiocarbon/blob/main/docs/bundle-size.md)). Carbon's methods live on the class prototypes, so unused methods cannot be tree-shaken.

## Coming from PHP Carbon

Most code translates line by line: `$date->addDays(3)` becomes `date.addDays(3)`, and `Carbon::parse()` becomes `Carbon.parse()`. The main differences are:

| PHP Carbon | radiocarbon | Why |
|---|---|---|
| `$d->year`, `$d->year = 2027` | `d.year()`, `d.year(2027)` | A JS object cannot have a property and a method with the same name |
| `$d == $other` | `d.eq(other)` | `==` compares object identity in JS |
| `Carbon::sleep(5)` | `await Carbon.sleep(5)` | JS cannot block |
| `$d->anyName()` reaching a generic macro | `d.callMacro('anyName')` | JS has no catch-all for unknown methods |
| deprecated methods (`diffInRealDays`…) | not provided | removed on purpose; use the current equivalents (`diffInUTCDays`…) |
| `CarbonImmutable::locale()` / `settings()` change the receiver | return a new date | `CarbonImmutable` never changes |
| UTC offsets from PHP's timezone database | from the JS engine's timezone database | arithmetic follows the engine; abbreviations still match PHP |

The complete list, with the reason for each difference, is in [API-COMPATIBILITY.md §5](https://github.com/Arsalan-Khan17/radiocarbon/blob/main/API-COMPATIBILITY.md#5-behavioural-differences-that-cannot-be-eliminated).

## Development

```sh
npm install
npm run check                                   # type check, codegen check and all tests (50,636 PHP-generated cases)
npm run build                                   # dist/: ESM, CJS, .d.ts + .d.cts, locale modules, timezone data
RADIOCARBON_ENGINE=js-temporal npx vitest run   # run the tests on @js-temporal/polyfill
npm run test:browser                            # Chromium, Firefox and WebKit (needs: npx playwright install)
npm run check:package                           # pack, install in a clean project, smoke and type tests
npm run examples                                # run examples/ (after build)
npm run size                                    # bundle-size report (after build)
npm run bench                                   # micro-benchmarks (after build)
npm run docs:api                                # API reference in docs/api (TypeDoc)
```

Regenerating the PHP reference data (`npm run fixtures`) needs PHP 8.2 or later and Composer (see `tools/carbon-reference`). Runnable examples are in [examples/](https://github.com/Arsalan-Khan17/radiocarbon/tree/main/examples).

## Documentation

| Document | Purpose |
|---|---|
| [radiocarbon.js.org](https://radiocarbon.js.org) | The documentation site: guides, API reference and examples you can run in the browser |
| [API-COMPATIBILITY.md](https://github.com/Arsalan-Khan17/radiocarbon/blob/main/API-COMPATIBILITY.md) | Carbon API compatibility, every known difference and its reason |
| [docs/LIMITATIONS.md](https://github.com/Arsalan-Khan17/radiocarbon/blob/main/docs/LIMITATIONS.md) | Known limitations |
| [docs/coverage.md](https://github.com/Arsalan-Khan17/radiocarbon/blob/main/docs/coverage.md) | Which API members are tested against PHP |
| [docs/locales.md](https://github.com/Arsalan-Khan17/radiocarbon/blob/main/docs/locales.md) | Test results per locale |
| [docs/bundle-size.md](https://github.com/Arsalan-Khan17/radiocarbon/blob/main/docs/bundle-size.md), [docs/benchmarks.md](https://github.com/Arsalan-Khan17/radiocarbon/blob/main/docs/benchmarks.md) | Measured sizes and speed |
| [CHANGELOG.md](https://github.com/Arsalan-Khan17/radiocarbon/blob/main/CHANGELOG.md) | Release notes |
| [TECHNICAL-DECISIONS.md](https://github.com/Arsalan-Khan17/radiocarbon/blob/main/TECHNICAL-DECISIONS.md), [ARCHITECTURE.md](https://github.com/Arsalan-Khan17/radiocarbon/blob/main/ARCHITECTURE.md) | Design decisions and their evidence |
| [handoff.md](https://github.com/Arsalan-Khan17/radiocarbon/blob/main/handoff.md) | Development log, milestone by milestone |

## License

[MIT](https://github.com/Arsalan-Khan17/radiocarbon/blob/main/LICENSE). radiocarbon contains data derived from Carbon and Symfony (both MIT) and from the IANA tz database (public domain); see [THIRD-PARTY-NOTICES.md](https://github.com/Arsalan-Khan17/radiocarbon/blob/main/THIRD-PARTY-NOTICES.md).
