# Project: A Complete TypeScript/JavaScript Port of Laravel Carbon

## 1. Project Overview

Build a comprehensive, production-quality date and time manipulation library for JavaScript and TypeScript, heavily inspired by and functionally compatible with Laravel Carbon (PHP).

The objective is to bring the Carbon developer experience to the JavaScript/TypeScript ecosystem.

This is not intended to be another lightweight date formatting library or a wrapper around an existing JavaScript date library.

It should be a serious implementation of Carbon's functionality, API philosophy, convenience methods, and developer experience, adapted appropriately for JavaScript and TypeScript.

### Primary reference

Official Carbon documentation:

https://carbonphp.github.io/carbon/

Official API reference:

https://carbonphp.github.io/carbon/develop/reference.html

Official repository:

https://github.com/CarbonPHP/carbon

Use the latest stable Carbon 3.x API as the primary compatibility reference.

Study the actual implementation and documentation before implementing functionality. Do not rely exclusively on memory or assumptions about Carbon.

### Core objectives

1. Reproduce Carbon's major functionality as comprehensively as possible.
2. Preserve familiar Carbon method names and signatures wherever practical.
3. Provide both mutable and immutable date objects.
4. Provide an extensive, fluent, chainable API.
5. Support internationalization, localization, timezones, intervals, and date periods.
6. Provide excellent TypeScript typings and JavaScript interoperability.
7. Support modern Node.js and browser environments.
8. Create a modular architecture that can eventually be reproduced in Rust.
9. Maintain a comprehensive test suite that verifies behavioral compatibility with PHP Carbon.

Do not sacrifice functionality simply to make the initial implementation smaller.

---

# 2. Technical Foundation

Before writing implementation code, investigate and document the best underlying date/time engine.

Preferred foundation:

- ECMAScript Temporal API.
- @js-temporal/polyfill where native Temporal support is unavailable.
- Intl.DateTimeFormat and Intl APIs for locale-aware formatting where appropriate.
- A reliable timezone database implementation.

Avoid implementing the core date/time engine using JavaScript's native Date alone.

Native Date has important limitations involving timezone handling, calendar arithmetic, parsing, and precision.

The underlying engine must support:

- Timezone-aware date/time calculations.
- Calendar-based arithmetic.
- Leap years.
- Month-end overflow behavior.
- Daylight-saving transitions.
- ISO calendar calculations.
- Millisecond, microsecond, and nanosecond precision where supported.
- Reliable date comparisons.
- Correct handling of UTC offsets.

Use a clean abstraction layer so the underlying engine can be changed without rewriting the public API.

Do not introduce unnecessary dependencies. Every dependency must have a documented purpose.

---

# 3. Public API and Class Architecture

Implement the following primary classes.

## 3.1 Carbon

The main mutable date/time class.

It should behave similarly to PHP Carbon.

Example:

```typescript
import { Carbon } from 'carbon';

const date = Carbon.now();

date.addDays(5);
date.subMonths(2);

date.startOfMonth();
date.endOfDay();

console.log(date.format('Y-m-d H:i:s'));
```

Mutating operations should modify the current instance and return it for chaining.

## 3.2 CarbonImmutable

The immutable equivalent.

All date modifications must return a new instance.

```typescript
import { CarbonImmutable } from 'carbon';

const date = CarbonImmutable.now();

const tomorrow = date.addDay();

console.log(date.isSameDay(tomorrow));
```

The original instance must remain unchanged.

## 3.3 CarbonInterval

Represent date/time intervals.

Support:

- Years.
- Months.
- Weeks.
- Days.
- Hours.
- Minutes.
- Seconds.
- Milliseconds.
- Microseconds.
- Nanoseconds where supported.

Example:

```typescript
const interval = CarbonInterval
    .days(3)
    .addHours(5)
    .addMinutes(30);

console.log(interval.totalHours());
```

Provide interval creation, arithmetic, comparison, conversion, formatting, and human-readable representations.

## 3.4 CarbonPeriod

Represent iterable periods between dates.

Example:

```typescript
const period = CarbonPeriod
    .create('2026-01-01', '2026-01-10')
    .every('2 days');

for (const date of period) {
    console.log(date.toDateString());
}
```

Support:

- Start and end dates.
- Recurrence counts.
- Custom intervals.
- Inclusive/exclusive boundaries.
- Filters.
- Iteration.
- Reverse iteration where appropriate.
- Empty periods.
- Period comparisons.
- Multiple date constraints.

## 3.5 CarbonTimeZone

Provide a timezone abstraction.

Support:

- IANA timezone identifiers.
- UTC.
- Fixed offsets.
- Timezone abbreviations where unambiguous.
- Offset retrieval.
- Timezone conversion.
- Timezone comparison.
- Timezone validation.
- Timezone enumeration where practical.

Example:

```typescript
const timezone = new CarbonTimeZone('Asia/Karachi');

const date = Carbon.now(timezone);
```

## 3.6 Factory and FactoryImmutable

Provide isolated configuration for creating dates.

Example:

```typescript
const factory = new Factory({
    locale: 'fr',
    timezone: 'Europe/Paris',
});

const date = factory.now();
```

Factories must support:

- Default timezone.
- Default locale.
- Date formatting settings.
- Week configuration.
- Overflow configuration.
- Custom clock.
- Other relevant Carbon settings.

Avoid uncontrolled global mutable configuration.

---

# 4. Date Instantiation and Parsing

Implement Carbon-style constructors and static creation methods.

Required methods:

- now()
- today()
- tomorrow()
- yesterday()
- parse()
- create()
- createSafe()
- createFromDate()
- createFromTime()
- createFromTimeString()
- createFromFormat()
- createFromIsoFormat()
- createFromTimestamp()
- createFromTimestampMs()
- createFromTimestampUTC()
- createFromTimestampMsUTC()
- createFromDateTime()
- instance()
- make()
- makeFromDate()
- makeFromTime()
- makeFromTimestamp()
- min()
- max()
- average()

Support the relevant Carbon constructor overloads and argument conventions.

Parsing should support:

- ISO 8601.
- RFC 3339.
- RFC 2822.
- Common date/time strings.
- Unix timestamps.
- Existing Carbon instances.
- Native JavaScript Date objects.
- Temporal objects.
- Explicit timezones.
- Date-only inputs.
- Time-only inputs.

Important:

Do not silently accept invalid dates.

Provide strict and permissive parsing modes.

Where JavaScript cannot faithfully reproduce PHP's natural-language date parser, document the difference and provide a predictable supported grammar.

Invalid inputs must produce meaningful, typed errors.

---

# 5. Date Arithmetic

This is one of the most important parts of the library.

Implement both generic arithmetic and Carbon-style convenience methods.

## Years

- addYear()
- addYears()
- subYear()
- subYears()

## Quarters

- addQuarter()
- addQuarters()
- subQuarter()
- subQuarters()

## Months

- addMonth()
- addMonths()
- subMonth()
- subMonths()

## Weeks

- addWeek()
- addWeeks()
- subWeek()
- subWeeks()

## Days

- addDay()
- addDays()
- subDay()
- subDays()

## Business days

- addWeekday()
- addWeekdays()
- subWeekday()
- subWeekdays()

## Hours

- addHour()
- addHours()
- subHour()
- subHours()

## Minutes

- addMinute()
- addMinutes()
- subMinute()
- subMinutes()

## Seconds

- addSecond()
- addSeconds()
- subSecond()
- subSeconds()

## Smaller units

Support milliseconds, microseconds, and nanoseconds where the engine permits.

Also implement:

- add()
- sub()
- subtract()
- addUnit()
- subUnit()
- addUnits()
- subUnits()
- addRealUnit()
- subRealUnit()
- addRealUnits()
- subRealUnits()
- change()

Support convenient compound operations.

Example:

```typescript
date.add({
    years: 1,
    months: 2,
    days: 5,
    hours: 3,
});
```

Clearly distinguish calendar arithmetic from elapsed-time arithmetic.

For example, adding one calendar day must not necessarily be equivalent to adding exactly 24 elapsed hours across daylight-saving transitions.

## Overflow handling

Implement explicit month/year overflow policies.

Support behavior equivalent to Carbon's monthOverflow and yearOverflow settings.

Test cases must include:

- January 31 plus one month.
- February 29 plus one year.
- Adding multiple months to end-of-month dates.
- Leap-year transitions.
- Negative arithmetic.

Do not leave overflow behavior dependent on undocumented Temporal defaults.

---

# 6. Date Manipulation and Boundaries

Implement:

- startOfDay()
- endOfDay()
- startOfWeek()
- endOfWeek()
- startOfMonth()
- endOfMonth()
- startOfQuarter()
- endOfQuarter()
- startOfYear()
- endOfYear()
- startOfDecade()
- endOfDecade()
- startOfCentury()
- endOfCentury()
- startOfHour()
- endOfHour()
- startOfMinute()
- endOfMinute()
- startOfSecond()
- endOfSecond()

Support week-start configuration.

Implement generic operations:

```typescript
date.startOf('month');
date.endOf('week');
date.startOf('quarter');
```

Also implement:

- set()
- setDate()
- setTime()
- setDateTime()
- setYear()
- setMonth()
- setDay()
- setHour()
- setMinute()
- setSecond()
- setMillisecond()
- setMicrosecond()
- setNanosecond()
- round()
- floor()
- ceil()

Follow Carbon's semantics wherever applicable.

---

# 7. Date Comparisons and Predicates

Implement comprehensive comparison functionality.

## Basic comparisons

- isBefore()
- isAfter()
- isSameAs()
- isSameOrBefore()
- isSameOrAfter()
- equalTo()
- notEqualTo()
- greaterThan()
- greaterThanOrEqualTo()
- lessThan()
- lessThanOrEqualTo()

## Calendar comparisons

- isSameDay()
- isSameMonth()
- isSameYear()
- isSameWeek()
- isSameQuarter()
- isSameHour()
- isSameMinute()
- isSameSecond()

## Relative predicates

- isToday()
- isTomorrow()
- isYesterday()
- isFuture()
- isPast()
- isNow()
- isCurrentYear()
- isCurrentMonth()
- isCurrentWeek()

## Calendar predicates

- isWeekday()
- isWeekend()
- isMonday()
- isTuesday()
- isWednesday()
- isThursday()
- isFriday()
- isSaturday()
- isSunday()

## Date characteristics

- isLeapYear()
- isLongYear()
- isLastOfMonth()
- isLastOfQuarter()
- isLastOfYear()
- isStartOfDay()
- isEndOfDay()
- isMidnight()
- isMidday()

## Other predicates

- isLocal()
- isUtc()
- isValid()
- isBetween()
- isBirthday()
- isSameAs() with unit and format support.

Implement Carbon-compatible comparison semantics, including unit-based comparisons and inclusive/exclusive range boundaries.

---

# 8. Difference Calculations

Implement comprehensive difference methods.

- diff()
- diffAsCarbonInterval()
- diffInYears()
- diffInMonths()
- diffInWeeks()
- diffInDays()
- diffInHours()
- diffInMinutes()
- diffInSeconds()
- diffInMilliseconds()
- diffInMicroseconds()
- diffInRealDays()
- diffInRealHours()
- diffInRealMinutes()
- diffInRealSeconds()
- diffInRealMilliseconds()
- diffInRealMicroseconds()
- diffForHumans()
- diffFiltered()
- diffInDaysFiltered()
- diffInHoursFiltered()
- diffInWeekdays()
- diffInWeekendDays()

Also implement:

- age()
- daysInMonth
- daysInYear
- weeksInYear
- daysUntil()
- daysSince()

Difference calculations must distinguish between calendar differences and elapsed-time differences.

Pay particular attention to Carbon 3's signed difference behavior. Do not blindly copy older Carbon 2 assumptions.

---

# 9. Human-Readable Date Differences

Implement a comprehensive equivalent of Carbon's diffForHumans().

Examples:

```typescript
Carbon.parse('2026-01-01')
    .diffForHumans();
```

Possible output:

"11 months ago"

Other examples:

- 2 days ago
- 3 hours from now
- 1 month before
- 2 weeks after
- just now
- yesterday
- tomorrow

Support:

- Relative to current time.
- Relative to another date.
- Absolute differences.
- Before/after syntax.
- Short unit names.
- Multiple difference components.
- Maximum number of displayed parts.
- Custom thresholds.
- Localization.
- Custom translation rules.

Provide APIs corresponding to Carbon's relative-difference options.

Do not hardcode English strings into the core implementation.

---

# 10. Formatting

Provide several formatting systems.

## 10.1 PHP-compatible formatting

Implement a Carbon-compatible format() method.

Support common PHP date format tokens, including:

- d, D, j, l, N, S, w, z
- W, F, m, M, n, t
- L, o, X, x, Y, y
- a, A, B, g, G, h, H
- i, s, u, v
- e, I, O, P, T, Z
- c, r, U

Example:

```typescript
date.format('Y-m-d H:i:s');
```

Handle escaped literal characters correctly.

Document unsupported tokens and any PHP-specific behavior that cannot be reproduced.

## 10.2 ISO/Moment-compatible formatting

Implement isoFormat().

Support tokens such as:

- YYYY
- YY
- MMMM
- MMM
- MM
- M
- DD
- Do
- D
- dddd
- ddd
- HH
- hh
- mm
- ss
- SSS
- A
- a
- Z
- ZZ

Support localized month names, weekday names, ordinal numbers, and localized formats.

## 10.3 Additional formatting methods

- toDateString()
- toTimeString()
- toDateTimeString()
- toFormattedDateString()
- toDayDateTimeString()
- toAtomString()
- toCookieString()
- toIso8601String()
- toISOString()
- toJSON()
- toRfc822String()
- toRfc850String()
- toRfc1036String()
- toRfc1123String()
- toRfc2822String()
- toRfc3339String()
- toRfc3339ExtendedString()
- toRfc7231String()
- toW3cString()
- toString()
- toArray()
- toObject()
- toTimestamp()
- toDate()

Provide sensible format defaults and configurable string conversion.

---

# 11. Localization and Internationalization

This is a major feature, not an optional extra.

Implement:

- locale()
- getLocale()
- setLocale()
- translatedFormat()
- isoFormat()
- diffForHumans()
- calendar()
- localized day names.
- localized month names.
- ordinal formatting.
- localized relative dates.
- localized period representations.

Support locale-specific:

- Month names.
- Weekday names.
- Short month names.
- Short weekday names.
- Ordinal suffixes.
- Relative-time expressions.
- Yesterday/tomorrow expressions.
- Week-start conventions.
- Calendar display formats.

Use Intl APIs and a translation architecture where appropriate.

Provide an extensible translation system.

Support custom locale definitions and translation overrides.

Do not claim full Carbon locale compatibility unless the translations and required syntax are actually implemented.

Aim for broad locale coverage, with an explicit compatibility matrix.

---

# 12. Calendar Helpers

Implement:

- calendar()
- previous()
- next()
- firstOfMonth()
- lastOfMonth()
- nthOfMonth()
- firstOfQuarter()
- lastOfQuarter()
- nthOfQuarter()
- firstOfYear()
- lastOfYear()
- nthOfYear()
- firstOfWeek()
- lastOfWeek()

Provide:

- dayOfWeek
- dayOfYear
- weekOfYear
- isoWeek
- isoWeekYear
- month
- quarter
- year
- decade
- century
- daysInMonth

Support calendar calculations based on configurable week starts and locale settings.

---

# 13. Date Intervals

Implement CarbonInterval functionality.

Support static constructors:

- years()
- year()
- months()
- month()
- weeks()
- week()
- days()
- day()
- hours()
- hour()
- minutes()
- minute()
- seconds()
- second()
- milliseconds()
- microseconds()
- nanoseconds()

Support:

- add()
- subtract()
- times()
- multiply()
- divide()
- cascade()
- total()
- totalDays()
- totalHours()
- totalMinutes()
- totalSeconds()
- forHumans()
- format()
- invert()
- copy()
- compare()

Support interval creation from ISO 8601 duration strings.

Support conversion to/from compatible Temporal duration objects.

Implement sensible interval normalization while preserving the distinction between calendar units and elapsed units.

---

# 14. Date Periods

Implement CarbonPeriod as a fully functional iterable class.

Support:

- create()
- between()
- since()
- until()
- from()
- to()
- every()
- recurrences()
- excludeStartDate()
- excludeEndDate()
- includeStartDate()
- includeEndDate()
- addFilter()
- filter()
- resetFilters()
- invert()
- contains()
- count()
- first()
- last()
- getStartDate()
- getEndDate()
- getDateInterval()

The class must implement JavaScript's Iterable protocol.

Example:

```typescript
const period = CarbonPeriod
    .create('2026-01-01', '2026-01-31')
    .every('3 days');

const dates = [...period];
```

Ensure correct handling of:

- Inclusive and exclusive boundaries.
- Recurrence limits.
- Custom intervals.
- Filters.
- Timezones.
- Infinite periods.
- Invalid intervals.
- Iteration limits to prevent accidental infinite loops.

---

# 15. Timezone Functionality

Implement CarbonTimeZone functionality.

Support:

- Timezone construction.
- UTC conversion.
- Timezone names.
- Offset retrieval.
- Offset formatting.
- Timezone comparison.
- Timezone validation.
- Local timezone detection.
- Conversion between timezones.

Provide methods corresponding to:

- tz()
- timezone()
- setTimezone()
- utc()
- offset()
- getOffset()
- getTimezone()
- isUtc()

Clearly distinguish changing a timezone while preserving the instant from changing the timezone while preserving wall-clock fields.

Test daylight-saving transitions thoroughly.

---

# 16. Advanced Carbon Features

Do not overlook advanced functionality.

Investigate and implement equivalents of the following where practical:

## Settings

- settings()
- getSettings()
- resetSettings()
- toStringFormat()
- locale settings.
- timezone settings.
- week-start configuration.
- month overflow.
- year overflow.
- strict mode.
- JSON serialization settings.

Prefer instance-level and factory-level settings over global state.

## Macros

Provide a macro system inspired by Laravel Carbon's Macroable functionality.

Example:

```typescript
Carbon.macro('isPayday', function () {
    return this.date() === 25;
});

Carbon.now().isPayday();
```

Macros must have proper TypeScript typing where possible.

Support registration, removal, and checking whether a macro exists.

## Test clocks

Implement a controllable clock system.

Support equivalents of:

- setTestNow()
- getTestNow()
- hasTestNow()
- withTestNow()
- travelTo()
- travelBack()

Avoid uncontrolled global clock mutation.

Provide scoped clocks and factory-specific clocks to make concurrent tests safe.

## Serialization

Support:

- JSON serialization.
- ISO serialization.
- Timestamp serialization.
- Custom serialization formats.
- Reconstruction from serialized values.

Do not silently discard timezone or precision information when the chosen serialization format can preserve it.

## Other features

Investigate Carbon's advanced API for:

- Week and quarter calculations.
- Date rounding.
- Date ranges.
- Validation helpers.
- Date enumeration.
- Time comparisons.
- Relative dates.
- Custom date factories.
- Localized properties.
- Human-readable intervals.

Document every unsupported feature and why it is unsupported.

---

# 17. JavaScript and TypeScript API Design

Although Carbon is the reference, the resulting library must feel natural in TypeScript.

Requirements:

- Full TypeScript declarations.
- Strict type checking.
- Generics where useful.
- Strongly typed units.
- Typed locale configuration.
- Typed timezone handling.
- Typed options.
- Typed errors.
- Excellent IDE autocomplete.
- No unnecessary any types.
- No unsafe public API assumptions.
- Support ESM.
- Support CommonJS where practical.
- Browser compatibility.
- Node.js compatibility.
- Tree-shaking.
- Minimal runtime dependencies.

Use clear naming and consistent overloads.

Do not introduce multiple different ways to perform the same operation without a meaningful reason.

Where PHP and JavaScript semantics differ, document the differences explicitly.

---

# 18. Error Handling and Validation

Create a predictable error model.

Provide errors for:

- Invalid date input.
- Invalid date components.
- Invalid timezone.
- Invalid format.
- Invalid interval.
- Invalid period.
- Invalid locale.
- Unsupported operation.
- Out-of-range values.

Use strict TypeScript types and meaningful error messages.

Never silently convert an invalid date into an unrelated valid date.

Implement createSafe() and equivalent safe parsing APIs.

---

# 19. Testing Requirements

Testing is one of the highest priorities.

Build a comprehensive automated test suite.

Use Vitest or another suitable modern TypeScript testing framework.

Test every public method.

Do not mark methods complete merely because a basic happy-path test passes.

## Required edge cases

### Calendar

- Leap years.
- February 28 and 29.
- Month-end calculations.
- Year boundaries.
- Century boundaries.
- ISO week-year boundaries.
- Different week-start configurations.

### Arithmetic

- January 31 plus one month.
- Leap day plus one year.
- Negative intervals.
- Large date additions.
- Fractional units where supported.
- Month/year overflow modes.

### Timezones

- UTC.
- Asia/Karachi.
- Europe/London.
- America/New_York.
- Daylight-saving transitions.
- Ambiguous local times.
- Nonexistent local times.
- Historical timezone changes.

### Comparisons

- Same instant in different timezones.
- Same calendar date with different times.
- Inclusive and exclusive ranges.
- Precision boundaries.

### Parsing

- ISO dates.
- RFC dates.
- Invalid dates.
- Ambiguous formats.
- Unix timestamps.
- Date-only strings.
- Date-time strings with offsets.

### Mutability

- Carbon mutations modify the original instance.
- CarbonImmutable mutations create new instances.
- Copying does not create accidental shared state.
- Chaining produces correct results.

### Localization

- English.
- French.
- German.
- Arabic.
- Urdu.
- Spanish.
- Other commonly used locales.

---

# 20. Carbon Compatibility Testing

This project should be tested against actual PHP Carbon.

Create a compatibility testing strategy.

For equivalent inputs, run operations in:

1. PHP Carbon 3.x.
2. The new TypeScript library.

Compare their results.

Create shared JSON test fixtures.

Example:

```json
{
  "operation": "addMonth",
  "input": "2024-01-31T12:00:00Z",
  "options": {
    "monthOverflow": false
  },
  "expected": "2024-02-29T12:00:00Z"
}
```

The actual expected output must be obtained from the chosen Carbon version.

Do not invent expected outputs.

Document unavoidable differences caused by PHP, JavaScript, Temporal, timezone databases, or formatting systems.

Establish a compatibility matrix.

---

# 21. Architecture and Repository Structure

Use a modular structure.

Suggested layout:

```text
project/
│
├── src/
│   ├── carbon/
│   │   ├── Carbon.ts
│   │   ├── CarbonImmutable.ts
│   │   └── shared.ts
│   │
│   ├── interval/
│   │   └── CarbonInterval.ts
│   │
│   ├── period/
│   │   └── CarbonPeriod.ts
│   │
│   ├── timezone/
│   │   └── CarbonTimeZone.ts
│   │
│   ├── factory/
│   │   ├── Factory.ts
│   │   └── FactoryImmutable.ts
│   │
│   ├── clock/
│   │   └── Clock.ts
│   │
│   ├── localization/
│   │   ├── Translator.ts
│   │   ├── locales/
│   │   └── formats/
│   │
│   ├── formatting/
│   │
│   ├── parsing/
│   │
│   ├── arithmetic/
│   │
│   ├── comparison/
│   │
│   ├── errors/
│   │
│   └── index.ts
│
├── tests/
│   ├── unit/
│   ├── integration/
│   ├── compatibility/
│   └── fixtures/
│
├── specification/
│
├── benchmarks/
│
├── docs/
│
├── examples/
│
├── package.json
├── tsconfig.json
├── vitest.config.ts
└── README.md
```

You may adjust the structure when justified, but maintain clear separation of responsibilities.

Avoid creating a monolithic Carbon.ts file containing the entire implementation.

---

# 22. Documentation

Documentation is a first-class deliverable.

Provide:

- Installation.
- Quick start.
- API reference.
- Parsing guide.
- Arithmetic guide.
- Formatting guide.
- Comparison guide.
- Timezone guide.
- Localization guide.
- Intervals.
- Periods.
- Mutable versus immutable usage.
- Factories.
- Macros.
- Testing and mock clocks.
- Migration guide from PHP Carbon.
- JavaScript examples.
- TypeScript examples.

Every public method must have documentation and examples.

Document behavioral differences from PHP Carbon.

---

# 23. Performance and Quality

The library must be production-ready.

Requirements:

- Avoid unnecessary allocations.
- Avoid repeatedly constructing timezone formatters.
- Cache expensive locale data where safe.
- Avoid global mutable configuration.
- Ensure predictable memory usage.
- Support large period iterations safely.
- Avoid expensive operations in common date comparisons.
- Provide benchmarks for critical operations.

Do not optimize prematurely at the expense of correctness.

---

# 24. Future Rust Compatibility

Although Rust is not part of this initial implementation, design with future cross-language compatibility in mind.

Maintain a language-independent specification.

For every important operation, document:

- Method name.
- Input types.
- Output types.
- Mutation behavior.
- Default behavior.
- Error conditions.
- Timezone semantics.
- Precision.
- Overflow rules.
- Edge cases.

Maintain shared JSON fixtures for the behavioral test suite.

The future Rust implementation should be able to use these fixtures to reproduce the same behavior.

Avoid making core behavior dependent on JavaScript-specific quirks.

---

# 25. Development Workflow and Deliverables

Do not attempt to implement the entire library in one enormous code-generation step.

Work in milestones.

## Milestone 1: Research and specification

Before implementation:

1. Inspect the official Carbon 3.x documentation.
2. Inspect the complete public API reference.
3. Review relevant parts of the PHP source code.
4. Inventory public methods and properties.
5. Identify inherited DateTime functionality.
6. Identify Carbon-specific behavior.
7. Identify PHP-specific functionality that needs a JavaScript equivalent.
8. Create a method compatibility matrix.
9. Select and document the underlying date/time engine.
10. Establish the public API design.

Deliverables:

- ARCHITECTURE.md
- API-COMPATIBILITY.md
- IMPLEMENTATION-PLAN.md
- TECHNICAL-DECISIONS.md

Do not begin large-scale implementation until these documents exist.

## Milestone 2: Core date engine

Implement:

- Carbon.
- CarbonImmutable.
- Parsing.
- Creation.
- Arithmetic.
- Comparisons.
- Date boundaries.
- Formatting.
- Timezone basics.

## Milestone 3: Advanced date functionality

Implement:

- Differences.
- Relative dates.
- Calendar helpers.
- Intervals.
- Periods.
- Week calculations.
- Business days.

## Milestone 4: Localization

Implement:

- Translation infrastructure.
- Locale management.
- Relative differences.
- ISO formatting.
- Calendar formatting.
- Localized properties.

## Milestone 5: Advanced Carbon features

Implement:

- Factories.
- Settings.
- Macros.
- Mock clocks.
- Serialization.
- Advanced helpers.

## Milestone 6: Compatibility and release preparation

Implement:

- PHP Carbon comparison tests.
- Edge-case testing.
- Performance benchmarks.
- API documentation.
- Examples.
- Package build.
- ESM/CJS exports.
- TypeScript declaration validation.
- CI pipeline.

---

# 26. Important Implementation Rules

These rules must be followed throughout development.

1. Do not implement fake or placeholder functionality.
2. Do not expose methods that return hardcoded results.
3. Do not silently ignore unsupported options.
4. Do not claim full Carbon compatibility prematurely.
5. Do not skip edge-case tests.
6. Do not build the entire library inside one class.
7. Do not depend on native JavaScript Date for all calculations.
8. Do not use global mutable settings when instance-level settings are possible.
9. Do not sacrifice PHP Carbon compatibility without documenting the reason.
10. Do not create duplicate or inconsistent APIs.
11. Do not introduce unnecessary dependencies.
12. Do not generate a massive implementation without first establishing the specification.
13. Keep the code readable, maintainable, and strongly typed.
14. Every milestone must leave the project in a working and testable state.

When a feature cannot be reproduced exactly, explain the technical limitation and implement the closest predictable equivalent.

---

# 27. Definition of Done

The project is not considered complete until:

- All documented public methods have real implementations.
- Carbon and CarbonImmutable behave correctly.
- Mutable and immutable operations are tested.
- Date arithmetic is correct across calendar edge cases.
- Timezone calculations are reliable.
- Parsing and formatting are documented.
- Relative differences work.
- Localization works for the locales claimed as supported.
- CarbonInterval works.
- CarbonPeriod works.
- Factories and settings work.
- Macros work.
- Mock clocks work.
- TypeScript declarations are complete.
- JavaScript interoperability works.
- The compatibility matrix is published.
- Automated tests pass.
- Documentation is complete.
- Package builds successfully.

The ultimate objective is to create a library that a Laravel Carbon developer can adopt in a TypeScript project without feeling that they have lost the convenience and power of Carbon.

**Build a genuine Carbon port, not a small date utility that merely borrows Carbon's naming conventions.**
