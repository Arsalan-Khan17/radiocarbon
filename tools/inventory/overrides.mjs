/**
 * Hand-written classification overrides for specific Carbon members.
 *
 * Keys: class short name ('Carbon', 'CarbonImmutable', 'CarbonInterval', 'CarbonPeriod', 'CarbonTimeZone',
 * 'Factory', 'FactoryImmutable', 'Translator', 'Language', 'WeekDay', 'Month', 'Unit', 'DateTime', ...)
 * or '*' (applies to every class). Member key: method name, '::name' for a static-only override,
 * or '$name' for a property.
 *
 * Fields (all optional): purpose, category, mut, level, ts, notes.
 * Levels: 'Exact' | 'Adapted' | 'Partial' | 'Replaced' | 'Omitted'  (see API-COMPATIBILITY.md §2)
 *
 * Every note here was written after reading the corresponding Carbon 3.16.1 source file.
 */

const NL_PARSER = 'Depends on PHP\'s timelib free-form parser (strtotime grammar). TS ships a hand-written port of the grammar documented at php.net "Supported Date and Time Formats" (absolute + relative formats), differential-tested against PHP fixtures (D-10). Inputs outside the ported grammar throw InvalidFormatError (never guess). Marked Partial until the fixture suite shows parity for the whole documented grammar.';
const TZ_ABBR = 'Timezone abbreviations ("PKT", "EST", "BST") are not exposed by Temporal, and Intl yields "GMT+5" for many zones. TS uses a generated abbreviation dataset extracted from PHP DateTimeZone::getTransitions() (D-12); zones/eras outside the dataset fall back to Intl short names and are flagged in docs.';
const SYMFONY = 'Carbon\'s Translator extends Symfony Translation; Symfony file loaders, catalogues and config-cache have no browser equivalent. TS provides a self-contained translator with the same message syntax (pipe plurals, {n}/[a,b] intervals, :placeholders, closures as functions) and in-memory/async locale registration (D-13).';

export const OVERRIDES = {
  '*': {
    macro: { level: 'Adapted', ts: 'static macro<K extends string>(name: K, fn: (this: Self, ...args: any[]) => unknown): void', notes: 'Registered on the factory scope, not a process global (D-09). Typing via TypeScript declaration merging (`declare module "radiocarbon" { interface CarbonMacros { isPayday(): boolean } }`); untyped usage remains available through `callMacro(name, ...args)`. Closure binding of `$this` → `this` binding of a non-arrow function.' },
    mixin: { level: 'Adapted', ts: 'static mixin(source: object | (new () => object)): void', notes: 'PHP mixin() reflects public methods of an object/class and registers each as a macro returning closures; TS copies own enumerable function members, same result.' },
    genericMacro: { level: 'Adapted', notes: 'Generic macros receive the method name and may throw MethodNotFoundError to pass; reproduced (PHP throws BadMethodCallException).' },
    cast: { level: 'Adapted', ts: 'cast<T>(ctor: new (...a: any[]) => T): T', notes: 'Takes a class constructor instead of a class-name string.' },
    getClock: { level: 'Adapted', ts: 'getClock(): Clock', notes: 'Returns the TS Clock abstraction (now(): Temporal.Instant) instead of a PSR-20 WrapperClock.' },
    setTranslator: { level: 'Adapted', notes: SYMFONY },
    getTranslator: { level: 'Adapted', notes: SYMFONY },
    setLocalTranslator: { level: 'Adapted', notes: SYMFONY },
    getLocalTranslator: { level: 'Adapted', notes: SYMFONY },
    hasLocalTranslator: { level: 'Adapted' },
    serialize: { level: 'Replaced', ts: 'serialize(): string  // versioned JSON envelope', notes: 'PHP serialize() byte format is meaningless in JS. TS serialize() emits a versioned JSON envelope preserving instant (ns), timezone id, locale and settings (D-14); fromSerialized() reads it back.' },
    fromSerialized: { level: 'Replaced', notes: 'Reads the TS JSON envelope; PHP-serialized strings are rejected with InvalidFormatError.' },
    serializeUsing: { level: 'Adapted', ts: 'static serializeUsing(format: string | ((d: CarbonInterface) => unknown) | null): void', notes: 'Controls toJSON() output, exactly as it controls jsonSerialize() in PHP.' },
    jsonSerialize: { level: 'Adapted', ts: 'toJSON(): unknown  (jsonSerialize() kept as alias)', notes: 'JS calls toJSON() automatically from JSON.stringify.' },
    executeWithLocale: { level: 'Exact', notes: 'Callback runs with a temporarily switched locale on the factory scope; restored in finally, also when the callback throws.' },
    sleep: { level: 'Adapted', ts: 'static sleep(seconds: number): Promise<void>', notes: 'PHP blocks the thread. JS cannot block the main thread portably, so sleep() is async. When a test clock is set it advances the clock synchronously and resolves immediately, as Carbon advances testNow.' },
    useStrictMode: { level: 'Exact', notes: 'Strict mode (default on) makes unknown units/methods/getters throw. Since TS has no dynamic dispatch, strict mode affects string-based APIs (get/set/addUnit/diffInUnit/is…) only.' },
    isStrictModeEnabled: { level: 'Exact' },
  },

  Carbon: {},

  CarbonImmutable: {
    parse: { level: 'Partial', notes: NL_PARSER + ' ISO 8601, RFC 3339/2822/850/1036/7231, SQL-style "Y-m-d H:i:s", timestamps "@1700000000.123", and relative keywords are covered first.' },
    rawParse: { level: 'Partial', notes: NL_PARSER },
    make: { level: 'Partial', notes: 'make() = parse() for strings, instance() for date objects, null for empty. String path inherits the parse() limitation. ' + NL_PARSER },
    modify: { level: 'Partial', notes: NL_PARSER + ' modify() also accepts the relative-only subset ("+1 week 2 days", "last day of next month", "next monday noon").' },
    hasRelativeKeywords: { level: 'Exact', notes: 'Pure regex check over Carbon\'s keyword list; reproduced verbatim.' },
    parseFromLocale: { level: 'Partial', notes: 'Translates localized words to English via locale data (translateTimeString) then calls parse(). Inherits parse() grammar limits. ' + NL_PARSER },
    translateTimeString: { level: 'Exact', notes: 'Regex replacement driven by locale data; exact for locales whose data is ported.' },
    translateTimeStringTo: { level: 'Exact' },
    createFromFormat: { level: 'Exact', notes: 'PHP DateTime::createFromFormat grammar (all format chars plus !, |, +, *, ?, #, \\, U, u, v, e, O, P, p, T) is ported as a deterministic parser; out-of-range components overflow like PHP (e.g. 2021-02-30 → 2021-03-02) unless createStrict/strict mode, and getLastErrors() reports PHP-compatible warnings/errors. TZ abbreviation input ("T") uses the abbreviation dataset (D-12).' },
    rawCreateFromFormat: { level: 'Exact', notes: 'As createFromFormat without Carbon\'s locale/macro handling.' },
    canBeCreatedFromFormat: { level: 'Exact' },
    createFromLocaleFormat: { level: 'Exact', notes: 'Localized month/day names are mapped back through locale data before createFromFormat.' },
    createFromIsoFormat: { level: 'Exact', notes: 'Moment-style token parser built from Carbon\'s getIsoUnits() table.' },
    createFromLocaleIsoFormat: { level: 'Exact' },
    createFromInterface: { level: 'Adapted', ts: 'static createFromInterface(date: DateInput): static', notes: 'Accepts any CarbonInterface, JS Date, Temporal.ZonedDateTime/Instant/PlainDateTime/PlainDate.' },
    createFromImmutable: { level: 'Adapted', ts: 'static createFromImmutable(date: CarbonImmutable): Carbon' },
    createFromMutable: { level: 'Adapted', ts: 'static createFromMutable(date: Carbon): CarbonImmutable' },
    instance: { level: 'Adapted', ts: 'static instance(date: DateInput): static', notes: 'Accepts Carbon, CarbonImmutable, JS Date (ms precision, local tz unless a tz is given), Temporal.ZonedDateTime (tz kept), Temporal.Instant (UTC), Temporal.PlainDateTime/PlainDate (default tz).' },
    createSafe: { level: 'Exact', notes: 'Validates each component range and throws InvalidDateError (PHP: InvalidDateException) instead of overflowing. Returns null only where Carbon does (non-strict mode).' },
    createFromTimestamp: { level: 'Exact', notes: 'Carbon 3 default: UTC timezone unless one is passed (behaviour change from Carbon 2, verified in Creator.php). Float timestamps keep microseconds.' },
    getLastErrors: { level: 'Exact', ts: 'static getLastErrors(): { warning_count: number; warnings: Record<number, string>; error_count: number; errors: Record<number, string> } | false', notes: 'Same shape as PHP. Stored per factory scope, not globally.' },
    format: { level: 'Exact', notes: 'All PHP date() format characters including escaping (\\) and unknown-char passthrough. "T" and "e" with abbreviations: ' + TZ_ABBR + ' Custom formatFunction setting honoured.' },
    rawFormat: { level: 'Exact' },
    toDate: { level: 'Adapted', ts: 'toDate(): Date', notes: 'PHP returns a native DateTime; TS returns a JS Date. Lossy: precision truncated to ms and timezone dropped (JS Date has none) — documented, no silent claim otherwise.' },
    toDateTime: { level: 'Adapted', ts: 'toDateTime(): Temporal.ZonedDateTime', notes: 'PHP returns DateTime. TS returns the lossless native equivalent, Temporal.ZonedDateTime. Also toTemporal() alias.' },
    toDateTimeImmutable: { level: 'Adapted', ts: 'toDateTimeImmutable(): Temporal.ZonedDateTime', notes: 'Temporal objects are already immutable.' },
    toArray: { level: 'Exact', notes: 'Same keys as PHP: year, month, day, dayOfWeek, dayOfYear, hour, minute, second, micro, timestamp, formatted, timezone (timezone value is a CarbonTimeZone).' },
    toObject: { level: 'Exact', ts: 'toObject(): Readonly<CarbonObject>', notes: 'PHP returns stdClass; TS returns a frozen plain object with the same keys.' },
    valueOf: { level: 'Exact', notes: 'Returns epoch milliseconds (float, as getTimestampMs). Enables `<`/`>` operator comparison in JS; `==` on objects still compares identity (JS limitation, documented).' },
    getTimestamp: { level: 'Exact', notes: 'Integer seconds (floor), like PHP for negative timestamps too.' },
    getPreciseTimestamp: { level: 'Exact' },
    getOffset: { level: 'Exact', notes: 'Seconds east of UTC.' },
    getTimezone: { level: 'Exact', ts: 'getTimezone(): CarbonTimeZone' },
    setTimezone: { level: 'Exact', notes: 'Keeps the instant, changes the wall clock (Temporal withTimeZone).' },
    shiftTimezone: { level: 'Exact', notes: 'Keeps the wall clock, changes the instant. Nonexistent/ambiguous wall times resolved like PHP (D-08).' },
    utc: { level: 'Exact', notes: 'Converts to UTC keeping the instant.' },
    tz: { level: 'Exact', notes: 'Without argument: returns timezone name (string). With argument: alias of setTimezone().' },
    getMicrosecond: { level: 'Exact' },
    setMicrosecond: { level: 'Exact' },
    setTimestamp: { level: 'Exact', notes: 'Accepts float/string timestamps with microseconds, as Carbon.' },
    timestamp: { level: 'Exact' },
    isValid: { level: 'Exact', notes: 'Carbon defines valid as year ≠ 0. A TS instance can never hold an invalid instant (construction throws), so this is effectively the same check.' },
    sleep: { level: 'Adapted', ts: 'static sleep(seconds: number): Promise<void>', notes: 'Async in JS; synchronous clock advance under a test clock.' },
    setTestNow: { level: 'Adapted', ts: 'static setTestNow(testNow?: DateInput | (() => DateInput) | null): void', notes: 'Sets the test clock on the default factory. For concurrent tests use factory.setTestNow() or withTestNow() (scoped, restored in finally, async-aware via AsyncLocalStorage where available) (D-15).' },
    setTestNowAndTimezone: { level: 'Adapted' },
    withTestNow: { level: 'Adapted', ts: 'static withTestNow<T>(testNow: DateInput | null, callback: () => T): T', notes: 'Scoped: restores the previous clock in finally; promise-returning callbacks keep the scope until settled.' },
    getTestNow: { level: 'Adapted' },
    hasTestNow: { level: 'Adapted' },
    getTranslatedDayName: { level: 'Exact' },
    getAvailableLocales: { level: 'Partial', notes: 'Returns locales registered in the running bundle. Carbon ships 824 locale files; TS ships all as lazily-importable modules, but locales with PHP closures are listed only once their closures are ported (locale matrix).' },
    getAvailableLocalesInfo: { level: 'Partial', notes: 'Same coverage caveat as getAvailableLocales().' },
    locale: { level: 'Exact', notes: 'Accepts fallback chain (locale("fr_CA", "fr", "en")). Unknown locale: returns/uses fallback exactly as Carbon (no throw) unless strict locale mode is requested (TS option).' },
    setLocale: { level: 'Exact', notes: 'Sets the default factory locale (global in PHP).' },
    diffAsDateInterval: { level: 'Adapted', ts: 'diffAsDateInterval(date?: DateInput, absolute?: boolean): CarbonInterval', notes: 'No native DateInterval in JS; returns a CarbonInterval with the same y/m/d/h/i/s/f/invert/days values PHP DateTime::diff yields.' },
    calendar: { level: 'Exact', notes: 'Uses locale "calendar" formats (sameDay/nextDay/…); closures in locale calendar data become functions.' },
    settings: { level: 'Exact', notes: 'Instance-level settings: strictMode, monthOverflow, yearOverflow, humanDiffOptions, toStringFormat, toJsonFormat, locale, timezone, innerTimezone, macros, genericMacros, formatFunction, translator (verified list from Options::settings()).' },
    getSettings: { level: 'Exact' },
    getDays: { level: 'Exact', notes: 'English day names array, Sunday first.' },
    setWeekendDays: { level: 'Adapted', notes: 'Scoped to the default factory instead of process global (D-09).' },
    getWeekStartsAt: { level: 'Exact', notes: 'Carbon 3 derives week start from the locale (first_day_of_week); optional explicit override via locale argument.' },
    eraName: { level: 'Exact', notes: 'Era names come from locale data (Eras trait); Gregorian only, like Carbon.' },
    nowWithSameTz: { level: 'Exact', mut: 'Returns a new instance of the same class in the same timezone.' },
    copy: { level: 'Exact', mut: 'Returns an independent copy (both classes).' },
    clone: { level: 'Exact', mut: 'Returns an independent copy (both classes).' },
    avoidMutation: { level: 'Exact', mut: 'Carbon: returns a copy. CarbonImmutable: returns this (already immutable).' },
    toImmutable: { level: 'Exact', mut: 'Returns a CarbonImmutable (copy).' },
    toMutable: { level: 'Exact', mut: 'Returns a Carbon (copy).' },
    isoWeeksInYear: { level: 'Exact' },
    getAltNumber: { level: 'Exact', notes: 'Uses locale alt_numbers (e.g. ja, zh numerals).' },
    translateNumber: { level: 'Exact' },
    average: { level: 'Exact', notes: 'Midpoint instant (µs precision like Carbon; TS internally ns).' },
    setISODate: { level: 'Exact' },
    isoFormat: { level: 'Exact', notes: 'Moment-compatible tokens from Carbon\'s getIsoUnits() incl. L/LL/LLL/LLLL locale formats, Do ordinals via locale ordinal rules, [escape]. Exact for ported locales.' },
    translatedFormat: { level: 'Exact', notes: 'PHP format tokens with localized names (months/weekdays/meridiem, standalone vs genitive via *_regexp).' },
    getIsoUnits: { level: 'Exact' },
    getFormatsToIsoReplacements: { level: 'Exact' },
    meridiem: { level: 'Exact', notes: 'Locale meridiem may be an array or a function in TS (closure in PHP).' },
    ordinal: { level: 'Exact', notes: 'Locale ordinal rule; PHP closures ported per locale.' },
    __construct: { level: 'Adapted', ts: 'constructor(time?: DateInput | number | null, timezone?: TimeZoneInput | null)', notes: 'Same overload as PHP ("now" default; string parsed with parse grammar). Number input = timestamp in seconds, as Carbon 3.' },
    __set_state: { level: 'Replaced' },
    toPeriod: { level: 'Exact', ts: 'toPeriod(end?: DateInput | number | null, interval?: IntervalInput | number | null, unit?: UnitInput): CarbonPeriod' },
    range: { level: 'Exact' },
    getTimeFormatByPrecision: { level: 'Exact' },
    isMutable: { level: 'Exact' },
    isImmutable: { level: 'Exact' },
  },

  CarbonInterval: {
    __construct: { level: 'Adapted', ts: 'constructor(years?: number | string | IntervalInput | null, months?: number, weeks?: number, days?: number, hours?: number, minutes?: number, seconds?: number, microseconds?: number)', notes: 'Same positional overload; ISO 8601 duration string (incl. Carbon\'s fractional/negative extensions) accepted as first argument. Not a subclass of any native type (PHP extends DateInterval).' },
    createFromDateString: { level: 'Partial', notes: NL_PARSER + ' Relative-format subset only ("3 days 4 hours", "+1 week").' },
    fromString: { level: 'Exact', notes: 'Carbon\'s own compact grammar ("1y 2mo 3w 4d 5h 6m 7s 8ms 9µs", with cascading of decimals) — pure regex, reproduced from source.' },
    parseFromLocale: { level: 'Exact', notes: 'Localized unit words → fromString(); exact for ported locales.' },
    createFromFormat: { level: 'Exact', notes: 'Interval-format parser (y,Y,m,o,d,D,h,H,i,I,s,S,v,u…) ported from CarbonInterval::createFromFormat.' },
    format: { level: 'Exact', notes: 'DateInterval::format tokens (%y %Y %m %M %d %D %a %h %H %i %I %s %S %f %F %R %r %%) reproduced; %a = total days only available when derived from a diff (PHP returns "(unknown)" otherwise — reproduced).' },
    forHumans: { level: 'Exact', notes: 'All options (parts, join, short, syntax, skip, minimumUnit, aUnit, altNumbers, options bitmask). Strings from locale data.' },
    cascade: { level: 'Exact', notes: 'Default cascade factors verified from CarbonInterval::getDefaultCascadeFactors() (3.16.1): 1000 µs/ms, 1000 ms/s, 60 s/min, 60 min/h, 24 h/day, 7 days/week, 4 weeks/month (Carbon convention, not calendar-accurate), 12 months/year. Read from getCascadeFactors() at runtime so custom factors apply.' },
    getCascadeFactors: { level: 'Exact' },
    setCascadeFactors: { level: 'Adapted', notes: 'Scoped to interval factory instead of process global.' },
    total: { level: 'Exact', notes: 'Uses cascade factors, as Carbon. Calendar-ambiguous totals (months→days) follow Carbon factors, NOT real calendar lengths; for calendar-accurate totals relative to a date use Temporal.Duration.total({relativeTo}).' },
    toDateInterval: { level: 'Replaced', ts: 'toDateInterval(): CarbonInterval', notes: 'No native DateInterval in JS; returns a normalised CarbonInterval copy. toDuration()/toTemporalDuration() give the native Temporal.Duration.' },
    toDuration: { level: 'Adapted', ts: 'toDuration(): Temporal.Duration', notes: 'PHP returns Carbon\'s Duration helper; TS returns Temporal.Duration. Mixed-sign intervals (allowed in PHP DateInterval) cannot be represented by Temporal.Duration (all fields must share sign) → throws UnsupportedOperationError; documented.' },
    fromDuration: { level: 'Adapted', ts: 'static fromDuration(duration: Temporal.Duration | Temporal.DurationLike): CarbonInterval' },
    instance: { level: 'Adapted', ts: 'static instance(interval: IntervalInput, skip?: string[], skipCopy?: boolean): CarbonInterval', notes: 'Accepts CarbonInterval, Temporal.Duration, ISO string or duration-like object.' },
    make: { level: 'Exact', notes: 'Accepts interval, ISO spec, Carbon short string, or number + unit.' },
    compareDateIntervals: { level: 'Exact' },
    enableFloatSetters: { level: 'Exact' },
    spec: { level: 'Exact', notes: 'ISO 8601 duration as PHP prints it (supports microseconds option).' },
    getDateIntervalSpec: { level: 'Exact' },
    invert: { level: 'Exact', mut: 'Mutates the receiver (CarbonInterval is mutable in Carbon) and returns it.' },
    original: { level: 'Exact' },
    start: { level: 'Exact' }, end: { level: 'Exact' },
    optimize: { level: 'Exact' },
    $days: { level: 'Adapted', notes: 'PHP: int total days or false when not from diff. TS: number | false kept as-is for parity (no null substitution).' },
    __set_state: { level: 'Replaced' },
  },

  CarbonPeriod: {
    getIterator: { level: 'Adapted', ts: '[Symbol.iterator](): IterableIterator<CarbonInterface>; getIterator() alias', notes: 'Lazy generator; supports for…of, spread, Array.from. Infinite periods iterate lazily; eager operations (toArray, count — as Carbon\'s EndLessPeriodException — plus last and spread) on an endless period throw EndlessPeriodError, plus a configurable maxIterations safety cap (TS extension, D-16).' },
    current: { level: 'Exact', notes: 'Iterator-protocol methods kept for PHP-style manual iteration.' },
    key: { level: 'Exact' }, next: { level: 'Exact' }, rewind: { level: 'Exact' }, valid: { level: 'Exact' },
    count: { level: 'Exact', notes: 'Iterates and counts like PHP; endless periods throw EndlessPeriodError (Carbon: EndLessPeriodException).' },
    toDatePeriod: { level: 'Replaced', ts: 'toDatePeriod(): CarbonPeriod', notes: 'No native DatePeriod in JS; returns a copy.' },
    createFromIso: { level: 'Exact', notes: 'ISO 8601 repeating interval "R5/2008-03-01T13:00:00Z/P1Y2M10DT2H30M" incl. start/end/duration combinations.' },
    createFromISO8601String: { level: 'Exact' },
    setDateClass: { level: 'Adapted', ts: 'setDateClass(ctor: typeof Carbon | typeof CarbonImmutable | CarbonSubclass): this' },
    getDateClass: { level: 'Adapted' },
    forEach: { level: 'Adapted', ts: 'forEach(callback: (date: CarbonInterface, index: number) => void): void' },
    map: { level: 'Adapted', ts: 'map<T>(callback: (date: CarbonInterface) => T): Generator<T>', notes: 'PHP returns a Generator; TS returns a JS generator.' },
    addFilter: { level: 'Exact', notes: 'Filters are functions (PHP callables/closures); string filter names map to registered macros as in Carbon. Special return CarbonPeriod::END_ITERATION reproduced as a unique symbol.' },
    jsonSerialize: { level: 'Adapted', ts: 'toJSON(): string[]' },
    __set_state: { level: 'Replaced' },
    ...Object.fromEntries([['start', 'getStartDate()'], ['end', 'getEndDate()'], ['current', 'current()'], ['interval', 'getDateInterval()'], ['recurrences', 'getRecurrences()'], ['include_start_date', 'isStartIncluded()'], ['include_end_date', 'isEndIncluded()']]
      .map(([p, rep]) => ['$' + p, { level: 'Omitted', ts: 'Not provided.', notes: `Deprecated in Carbon 3.16.1 (Traits/DeprecatedPeriodProperties.php: "since PHP 8.2 this property is no longer in sync"); dropped by owner decision 2026-12-25. Use ${rep}.` }])),
  },

  CarbonTimeZone: {
    getTransitions: { level: 'Exact', notes: 'Enumerated with Temporal ZonedDateTime.getTimeZoneTransition("next"/"previous"). Offsets/instants are exact for the host tzdb; tzdb version may differ from PHP\'s bundled one (PHP 8.5.13 here: 2026.6) — fixtures pin tzdb version (D-17). "abbr" field uses the abbreviation dataset (D-12).' },
    getLocation: { level: 'Partial', notes: 'country_code/latitude/longitude/comments come from tzdata zone1970.tab, not exposed by Intl/Temporal. Provided by an optional data module (radiocarbon/data/tz-locations); without it, throws UnsupportedOperationError — never returns fake coordinates.' },
    listAbbreviations: { level: 'Partial', notes: 'PHP ships timelib\'s historical abbreviation table. TS exposes the same structure from the optional generated dataset (D-12); without it, throws UnsupportedOperationError.' },
    listIdentifiers: { level: 'Partial', notes: 'Group constants (AFRICA, AMERICA, …, ALL) via Intl.supportedValuesOf("timeZone") filtered by prefix. ALL_WITH_BC and PER_COUNTRY need tzdata backward/zone.tab data → optional module. Host list may differ from PHP\'s tzdb (pinned in fixtures).' },
    getAbbr: { level: 'Partial', notes: TZ_ABBR },
    getAbbreviatedName: { level: 'Partial', notes: TZ_ABBR },
    toRegionName: { level: 'Partial', notes: 'PHP guesses a region from offset+DST via timezone_name_from_abbr(); reproduced over the abbreviation dataset, so results depend on its coverage.' },
    toRegionTimeZone: { level: 'Partial', notes: 'See toRegionName.' },
    getName: { level: 'Exact', notes: 'IANA id as given (PHP preserves case-normalised id; TS normalises to canonical casing like PHP, not to Temporal\'s canonical link target).' },
    getOffset: { level: 'Exact' },
    getType: { level: 'Exact', notes: '1 = UTC offset, 2 = abbreviation, 3 = identifier (PHP DateTimeZone type constants).' },
    __construct: { level: 'Adapted', ts: 'constructor(timezone?: string | number | CarbonTimeZone | null)', notes: 'Accepts IANA id, "+05:00", "UTC", integer hour offset (Carbon convention), or abbreviation (resolved through dataset). Invalid → InvalidTimeZoneError.' },
    __set_state: { level: 'Replaced' }, __serialize: { level: 'Replaced' }, __unserialize: { level: 'Replaced' }, __wakeup: { level: 'Replaced' },
  },

  Factory: {
    parse: { level: 'Partial', notes: 'Factory route to Carbon::parse(); inherits its grammar limitation. ' + NL_PARSER },
    rawParse: { level: 'Partial', notes: NL_PARSER },
    make: { level: 'Partial', notes: 'String path inherits parse() limitation.' },
    parseFromLocale: { level: 'Partial', notes: 'Inherits parse() limitation.' },
    __call: { level: 'Replaced', ts: 'All Carbon static creators are generated as real Factory methods (now, parse, create, createFromFormat, …) returning instances configured with the factory settings.' },
    __construct: { level: 'Adapted', ts: 'constructor(settings?: FactorySettings, className?: typeof Carbon)' },
    setClassName: { level: 'Adapted', ts: 'setClassName(ctor: typeof Carbon | CarbonSubclass): this' },
    className: { level: 'Adapted' }, getClassName: { level: 'Adapted' },
    withTimeZone: { level: 'Exact' },
    handleTestNowClosure: { level: 'Exact' },
  },
  FactoryImmutable: {
    getDefaultInstance: { level: 'Adapted', notes: 'Module-level default factory. All static Carbon methods delegate to it (D-09).' },
    getInstance: { level: 'Adapted', notes: 'Returns the active factory: the scoped one inside withFactory()/withTestNow(), else the default.' },
    setCurrentClock: { level: 'Adapted', ts: 'static setCurrentClock(clock: Clock | DateInput | null): void' },
    getCurrentClock: { level: 'Adapted' },
    now: { level: 'Exact', notes: 'Also satisfies the TS Clock interface (PSR-20 equivalent).' },
    sleep: { level: 'Adapted', ts: 'sleep(seconds: number): Promise<void>' },
  },

  Translator: {
    addLoader: { level: 'Omitted', notes: 'Symfony loader plug-in point (file formats YAML/XLIFF…). Not applicable: TS locales are JS modules/objects. ' + SYMFONY },
    addResource: { level: 'Replaced', ts: 'addResource(locale: string, messages: LocaleData): void', notes: SYMFONY },
    setConfigCacheFactory: { level: 'Omitted', notes: 'Symfony config cache; no equivalent need in JS (locale data is already compiled JS).' },
    addDirectory: { level: 'Replaced', ts: 'addLoader(fn: (locale: string) => LocaleData | Promise<LocaleData>)', notes: 'Directories of PHP files → registered loader functions (dynamic import() for bundlers).' },
    removeDirectory: { level: 'Replaced' }, setDirectories: { level: 'Replaced' }, getDirectories: { level: 'Replaced' },
    getLocalesFiles: { level: 'Replaced', notes: 'Returns registered locale ids instead of file paths.' },
    getCatalogue: { level: 'Adapted', notes: SYMFONY }, getCatalogues: { level: 'Adapted', notes: SYMFONY },
    trans: { level: 'Exact', notes: 'Symfony TranslatorTrait message selection (explicit intervals {0}, [2,Inf], ]1,19]; pipe-separated plural forms with Symfony\'s legacy per-language plural index table — NOT Intl.PluralRules order) reproduced exactly; Intl.PluralRules is not used because Symfony\'s index order differs from CLDR for several languages (D-13).' },
    __serialize: { level: 'Replaced' }, __unserialize: { level: 'Replaced' },
  },

  Language: {},
  WeekDay: {
    cases: { level: 'Adapted', ts: 'WeekDay.cases(): WeekDay[]' }, from: { level: 'Adapted' }, tryFrom: { level: 'Adapted' },
  },
  Month: { cases: { level: 'Adapted' }, from: { level: 'Adapted' }, tryFrom: { level: 'Adapted' } },
  Unit: { cases: { level: 'Adapted' }, from: { level: 'Adapted' }, tryFrom: { level: 'Adapted' } },
};

// Carbon (mutable) shares every CarbonImmutable override.
OVERRIDES.Carbon = { ...OVERRIDES.CarbonImmutable };
OVERRIDES.CarbonInterface = { ...OVERRIDES.CarbonImmutable };
OVERRIDES.CarbonPeriodImmutable = { ...OVERRIDES.CarbonPeriod };
OVERRIDES.Factory = { ...OVERRIDES.FactoryImmutable, ...OVERRIDES.Factory };
OVERRIDES.FactoryImmutable = { ...OVERRIDES.Factory, ...OVERRIDES.FactoryImmutable };

// PHP native classes: every member is overridden by Carbon or mapped to a TS mechanism.
const NATIVE_NOTE = 'Overridden by the Carbon subclass; see the Carbon inventory row of the same name for the TS mapping.';
for (const cls of ['DateTime', 'DateTimeImmutable', 'DateTimeInterface', 'DateTimeZone', 'DateInterval', 'DatePeriod']) {
  OVERRIDES[cls] = new Proxy({}, {
    get: (_t, key) => {
      if (typeof key !== 'string') return undefined;
      if (key.startsWith('$')) return { level: 'Adapted', notes: 'Native PHP property; exposed on the Carbon* class as a getter (see Carbon* inventory).' };
      if (key.startsWith('__')) return { level: 'Replaced', notes: 'PHP runtime hook (serialization/state); replaced by toJSON/fromJSON/serialize (D-14).' };
      return { notes: NATIVE_NOTE };
    },
  });
}

export const CLASS_OVERRIDES = {
  'Carbon.md': [
    '**Mutable vs immutable.** Carbon and CarbonImmutable expose the same member set (verified by Reflection: zero magic or real members differ apart from `createFromImmutable`/`createFromMutable` and PHP-internal trait aliases in CarbonImmutable). Each row\'s *Mutability* column states the behaviour of **both** classes, so the tables are not duplicated.',
    '',
    '**Magic members.** Rows with source `magic (@method …)` are resolved in PHP at runtime by `__call` (`Traits/Date.php:2749`: callPlusOrMinus → callDiffAlias → callHumanDiffAlias → callRoundMethod → callIsMethod → callModifierMethod → callPeriodMethod → callGetOrSetMethod → callMacroMethod). In TS each becomes a real generated method (D-05). PHP method names are case-insensitive (`isUtc` ≡ `isUTC`); JS is case-sensitive — the TS build emits the documented spellings plus the aliases Carbon documents explicitly (`isUTC`, `diffInUTC*`), nothing else.',
    '',
    '**Properties.** PHP exposes ~214 magic properties (`$date->year`, `$date->daysInMonth`…). JS cannot have a property and a method with the same name, and most of these names are also Carbon methods (`year()`, `daysInMonth()`). TS therefore exposes every property as a method (getter with no argument, setter with one where writable) plus `get(name)`/`set(name, value)` — decision D-04, flagged for review.',
  ].join('\n'),
  'PHP-native-inherited.md': [
    'These are the methods Carbon inherits from PHP\'s native classes. Reflection shows Carbon overrides all of them except `__wakeup`, `createFromImmutable`/`createFromMutable`, `createFromInterface`, `getMicrosecond`, `setMicrosecond` (PHP 8.4+), `getOffset` and `getTimestamp`, which are listed in the Carbon inventory as "PHP native (inherited)" rows.',
    '',
    '**DateInterval native properties** (not visible to Reflection because they are engine-level): `y`, `m`, `d`, `h`, `i`, `s` (int), `f` (float seconds fraction), `invert` (0|1), `days` (int|false). CarbonInterval exposes all of them as getters/setters with the same names and meaning (Adapted).',
    '',
    '**DatePeriod native properties**: `start`, `current`, `end`, `interval`, `recurrences`, `include_start_date`, `include_end_date` — see CarbonPeriod inventory.',
  ].join('\n'),
};
