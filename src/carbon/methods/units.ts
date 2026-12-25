/**
 * Getters, setters and timezone methods (Carbon Traits/Date.php get/set/setUnit, setDate…,
 * Traits/Timestamp.php, Traits/Modifiers.php change()).
 *
 * D-04: every PHP magic property is a method. Unit methods (`year()`, `month(5)`, …) read with no
 * argument and set with one. NOTE (measured): in PHP Carbon `$d->year()` with no argument sets the
 * year to 0 — radiocarbon deliberately returns the value instead (API-COMPATIBILITY §5).
 */
import { CarbonBase } from '../CarbonBase.js';
import { InvalidArgumentError, UnitError, UnknownGetterError, UnknownSetterError, ImmutableError } from '../../errors/index.js';
import { CarbonTimeZone, type TimeZoneInput, offsetNameFromMinutes } from '../../timezone/CarbonTimeZone.js';
import { daysInMonth, dayOfWeek, dayOfYear0, isLeapYear, isoWeek, daysFromCivil, civilFromDays } from '../../core/calendar.js';
import { fromWall, fromEpochNs, wallOf, microOf, type Zdt } from '../../core/wall.js';
import { CONSTANTS, singularUnit, SETTABLE_UNITS } from '../../core/units/index.js';
import { Month, OverflowMode, Unit, WeekDay } from '../../enums/index.js';
import { phpFormat, isDst, offsetSeconds, timezoneAbbreviation, floorDiv } from '../../format/php.js';
import { modifyWithString } from '../../parsing/timelib/apply.js';
import { integerAndDecimalParts } from '../../parsing/construct.js';
import { defaultTimezoneObject } from '../../context/runtime.js';

type OverflowArg = OverflowMode | boolean | null | undefined;

declare module '../CarbonBase.js' {
  interface CarbonBase {
    get(name: Unit | string): unknown;
    set(name: Unit | string | Record<string, unknown>, value?: unknown): this;
    setUnit(unit: string, value?: number | Month | null, overflow?: OverflowArg, anchorDay?: number | null): this;
    setDate(year: number, month: number, day: number): this;
    setTime(hour: number, minute: number, second?: number, microseconds?: number): this;
    setDateTime(year: number, month: number, day: number, hour: number, minute: number, second?: number, microseconds?: number): this;
    setISODate(year: number, week: number, day?: number): this;
    setTimeFromTimeString(time: string): this;
    setTimestamp(timestamp: number | string): this;
    /** Without an argument: the Unix timestamp (Carbon property `->timestamp`, D-04); with one: setTimestamp(). */
    timestamp(): number;
    /** Carbon `->age`: whole years from this date to now (`(int) diffInYears()`). */
    age(): number;
    /** Carbon `->weekNumberInMonth`: 1 through 5 (weeks starting on Monday). */
    weekNumberInMonth(): number;
    timestamp(timestamp: number | string): this;
    setMicrosecond(microsecond: number): this;
    setAnchorDay(anchorDay: number): this;
    setDateFrom(date: unknown): this;
    setTimeFrom(date: unknown): this;
    setDateTimeFrom(date: unknown): this;
    getTimestamp(): number;
    getTimestampMs(): number;
    getPreciseTimestamp(precision?: number): number;
    unix(): number;
    getMicrosecond(): number;
    getOffset(): number;
    getOffsetString(separator?: string): string;
    getTimezone(): CarbonTimeZone;
    setTimezone(timezone: TimeZoneInput): this;
    timezone(): CarbonTimeZone;
    timezone(value: TimeZoneInput): this;
    tz(): string;
    tz(value: TimeZoneInput): this;
    utc(): this;
    shiftTimezone(timezone: TimeZoneInput): this;
    utcOffset(): number;
    utcOffset(minuteOffset: number): this;
    modify(modifier: string): this;
    change(modifier: string): this;
    rawFormat(format: string): string;
    // unit getters/setters (D-04)
    year(): number; year(value: number, overflow?: OverflowArg, anchorDay?: number | null): this;
    years(): number; years(value: number, overflow?: OverflowArg, anchorDay?: number | null): this;
    month(): number; month(value: number | Month, overflow?: OverflowArg, anchorDay?: number | null): this;
    months(): number; months(value: number | Month, overflow?: OverflowArg, anchorDay?: number | null): this;
    day(): number; day(value: number): this;
    days(): number; days(value: number): this;
    hour(): number; hour(value: number): this;
    hours(): number; hours(value: number): this;
    minute(): number; minute(value: number): this;
    minutes(): number; minutes(value: number): this;
    second(): number; second(value: number): this;
    seconds(): number; seconds(value: number): this;
    milli(): number; milli(value: number): this;
    millis(): number; millis(value: number): this;
    millisecond(): number; millisecond(value: number): this;
    milliseconds(): number; milliseconds(value: number): this;
    micro(): number; micro(value: number): this;
    micros(): number; micros(value: number): this;
    microsecond(): number; microsecond(value: number): this;
    microseconds(): number; microseconds(value: number): this;
    setYear(value: number, overflow?: OverflowArg, anchorDay?: number | null): this;
    setYears(value: number, overflow?: OverflowArg, anchorDay?: number | null): this;
    setMonth(value: number | Month, overflow?: OverflowArg, anchorDay?: number | null): this;
    setMonths(value: number | Month, overflow?: OverflowArg, anchorDay?: number | null): this;
    setDay(value: number): this; setDays(value: number): this;
    setHour(value: number): this; setHours(value: number): this;
    setMinute(value: number): this; setMinutes(value: number): this;
    setSecond(value: number): this; setSeconds(value: number): this;
    setMilli(value: number): this; setMillis(value: number): this;
    setMillisecond(value: number): this; setMilliseconds(value: number): this;
    setMicro(value: number): this; setMicros(value: number): this; setMicroseconds(value: number): this;
    /** TS extension (D-03). */
    nanosecond(): number;
    /** TS extension (D-03). */
    setNanosecond(value: number): this;
    // read-only properties as methods
    dayOfWeek(): number;
    /** Moves to the given day of the week (0 = Sunday) within the current week (Carbon set('dayOfWeek')). */
    dayOfWeek(value: number): this;
    dayOfWeekIso(): number;
    daysInMonth(): number;
    daysInYear(): number;
    quarter(): number;
    decade(): number;
    century(): number;
    millennium(): number;
    offset(): number;
    offsetMinutes(): number;
    offsetHours(): number;
    dst(): boolean;
    local(): boolean;
    isDST(): boolean;
    isUtc(): boolean;
    isUTC(): boolean;
    isLocal(): boolean;
    isValid(): boolean;
    timezoneName(): string;
    tzName(): string;
    timezoneAbbreviatedName(): string;
    tzAbbrName(): string;
    englishDayOfWeek(): string;
    shortEnglishDayOfWeek(): string;
    englishMonth(): string;
    shortEnglishMonth(): string;
    latinMeridiem(): string;
    latinUpperMeridiem(): string;
    noZeroHour(): number;
    yearIso(): number;
    dayOfYear(): number;
    dayOfYear(value: number): this;
  }
}

const P = CarbonBase.prototype;

function micro(z: Zdt): number {
  return microOf(z);
}

/** Integer check used by setters (PHP int parameters). */
function int(value: unknown, name: string): number {
  const n = Number(value);
  if (!Number.isFinite(n)) throw new InvalidArgumentError(`${name} must be a number`);
  return Math.trunc(n);
}

// --- primitive setters (PHP DateTime::setDate / setTime / setISODate) -------------------------

P.setDate = function (year, month, day) {
  const w = wallOf(this._z);
  return this._commit(fromWall({ ...w, year: int(year, 'year'), month: int(month, 'month'), day: int(day, 'day') }, this._tz));
};

P.setTime = function (hour, minute, second = 0, microseconds = 0) {
  const w = wallOf(this._z);
  return this._commit(fromWall({ year: w.year, month: w.month, day: w.day, hour: int(hour, 'hour'), minute: int(minute, 'minute'), second: int(second, 'second'), microsecond: int(microseconds, 'microseconds'), nanosecond: 0 }, this._tz));
};

P.setDateTime = function (year, month, day, hour, minute, second = 0, microseconds = 0) {
  return this.setDate(year, month, day).setTime(hour, minute, second, microseconds);
};

P.setISODate = function (year, week, day = 1) {
  const y = int(year, 'year');
  // PHP: date = Monday of ISO week 1 of `year` + (week-1)*7 + (day-1)
  const jan4 = daysFromCivil(y, 1, 4);
  const jan4Dow = dayOfWeek(y, 1, 4) || 7;
  const week1Monday = jan4 - (jan4Dow - 1);
  const target = civilFromDays(week1Monday + (int(week, 'week') - 1) * 7 + (int(day, 'day') - 1));
  const w = wallOf(this._z);
  return this._commit(fromWall({ ...w, year: target.year, month: target.month, day: target.day }, this._tz));
};

P.setTimeFromTimeString = function (time) {
  return this.modify(time.includes(':') ? time : `${time}:0`);
};

P.setTimestamp = function (timestamp) {
  const [seconds, microseconds] = integerAndDecimalParts(timestamp, 6);
  const ns = BigInt(Math.trunc(seconds)) * 1_000_000_000n + BigInt(Math.trunc(microseconds)) * 1000n;
  return this._commit(fromEpochNs(ns, this._tz));
};

P.age = function () {
  return Math.trunc((this as unknown as { diffInYears(): number }).diffInYears());
};
P.weekNumberInMonth = function () {
  return this.get('weekNumberInMonth') as number;
};

P.timestamp = function (this: CarbonBase, timestamp?: number | string) {
  if (timestamp === undefined) return this.getTimestamp();
  return this.setTimestamp(timestamp);
} as CarbonBase['timestamp'];

P.setMicrosecond = function (us) {
  return this._commit(this._z.with({ millisecond: Math.floor(int(us, 'microsecond') / 1000), microsecond: int(us, 'microsecond') % 1000, nanosecond: 0 }));
};

P.setAnchorDay = function (anchorDay) {
  if (anchorDay < 1) throw new InvalidArgumentError('$anchorDay must be greater than 0');
  return this.day(Math.min(anchorDay, daysInMonth(this._z.year, this._z.month)));
};

P.setNanosecond = function (value) {
  const v = int(value, 'nanosecond');
  return this._commit(this._z.with({ millisecond: Math.floor(v / 1_000_000) % 1000, microsecond: Math.floor(v / 1000) % 1000, nanosecond: v % 1000 }));
};

P.nanosecond = function () {
  return this._z.millisecond * 1_000_000 + this._z.microsecond * 1000 + this._z.nanosecond;
};

function resolveOther(self: CarbonBase, date: unknown): CarbonBase {
  return (self as unknown as { _resolveCarbon(d: unknown): CarbonBase })._resolveCarbon(date);
}

P.setDateFrom = function (date) {
  const d = resolveOther(this, date);
  return this.setDate(d._z.year, d._z.month, d._z.day);
};

P.setTimeFrom = function (date) {
  const d = resolveOther(this, date);
  return this.setTime(d._z.hour, d._z.minute, d._z.second, micro(d._z));
};

P.setDateTimeFrom = function (date) {
  const d = resolveOther(this, date);
  return this.modify(d.rawFormat('Y-m-d H:i:s.u'));
};

// --- setUnit (Carbon Traits/Date.php) ---------------------------------------------------------

/** @internal Carbon getOverflowMode() */
export function getOverflowMode(overflow: OverflowArg, anchorDay: number | null | undefined): OverflowMode | null {
  if (anchorDay !== null && anchorDay !== undefined) {
    const o = overflow ?? OverflowMode.AnchorDay;
    if (o !== OverflowMode.AnchorDay) {
      throw new InvalidArgumentError('$anchorDay can be set only $overflow = OverflowMode::AnchorDay');
    }
    return OverflowMode.AnchorDay;
  }
  if (overflow === true) return OverflowMode.Overflow;
  if (overflow === false) return OverflowMode.NoOverflow;
  return overflow ?? null;
}

P.setUnit = function (unitName, value = null, overflow = null, anchorDay = null) {
  let v: number | Month | null = value;
  if (typeof v === 'number' && !Number.isInteger(v)) {
    throw new InvalidArgumentError(`${unitName} cannot be changed to float value ${v}, integer expected`);
  }
  let mode = getOverflowMode(overflow, anchorDay);
  const unit = singularUnit(unitName);
  if (v instanceof Month) v = v.value;
  const num = v === null ? 0 : Number(v);
  const z = this._z;
  if (unit === 'year' || unit === 'month' || unit === 'day') {
    if (unit !== 'day') {
      mode ??= this._overflow(unit) ? OverflowMode.Overflow : OverflowMode.NoOverflow;
      const anchor = mode === OverflowMode.AnchorDay ? anchorDay ?? z.day : mode === OverflowMode.NoOverflow ? z.day : null;
      if (anchor !== null) {
        const y = unit === 'year' ? num : z.year;
        const m = unit === 'month' ? num : z.month;
        const date = this.setDate(y, m, 1);
        return date.day(Math.min(anchor, daysInMonth(date._z.year, date._z.month)));
      }
    }
    return this.setDate(unit === 'year' ? num : z.year, unit === 'month' ? num : z.month, unit === 'day' ? num : z.day);
  }
  let target = unit;
  let val = num;
  if (unit === 'millisecond' || unit === 'milli') {
    val *= 1000;
    target = 'micro';
  } else if (unit === 'microsecond') {
    target = 'micro';
  }
  const h = target === 'hour' ? val : z.hour;
  const i = target === 'minute' ? val : z.minute;
  const s = target === 'second' ? val : z.second;
  const us = target === 'micro' ? val : micro(z);
  if (!['hour', 'minute', 'second', 'micro'].includes(target)) {
    throw new UnitError(`Unknown unit '${unitName}'`);
  }
  return this.setTime(h, i, s, us);
};

// unit getter/setter methods: year(), year(2020), years(), setYear(2020)…
const UNIT_GETTERS: Record<string, (z: Zdt) => number> = {
  year: (z) => z.year,
  month: (z) => z.month,
  day: (z) => z.day,
  hour: (z) => z.hour,
  minute: (z) => z.minute,
  second: (z) => z.second,
  milli: (z) => z.millisecond,
  millisecond: (z) => z.millisecond,
  micro: (z) => micro(z),
  microsecond: (z) => micro(z),
};
const proto = P as unknown as Record<string, unknown>;
for (const unit of SETTABLE_UNITS) {
  const getter = UNIT_GETTERS[unit] as (z: Zdt) => number;
  const fn = function (this: CarbonBase, ...args: unknown[]) {
    if (args.length === 0) return getter(this._z);
    return this.setUnit(unit, ...(args as [number, OverflowArg, number | null]));
  };
  const setter = function (this: CarbonBase, ...args: unknown[]) {
    return this.setUnit(unit, ...(args as [number, OverflowArg, number | null]));
  };
  const plural = unit === 'micro' ? 'micros' : unit === 'milli' ? 'millis' : `${unit}s`;
  const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
  for (const name of [unit, plural]) {
    if (!(name in proto)) proto[name] = fn;
    proto[`set${cap(name)}`] = setter;
  }
}

// --- timestamps / offsets --------------------------------------------------------------------

P.getTimestamp = function () {
  return Number(floorDiv(this._z.epochNanoseconds, 1_000_000_000n));
};

P.unix = function () {
  return this.getTimestamp();
};

P.getPreciseTimestamp = function (precision = 6) {
  const microseconds = this.getTimestamp() * 1_000_000 + micro(this._z);
  return Math.round(microseconds / 10 ** (6 - precision));
};

P.getTimestampMs = function () {
  return Math.trunc(this.getPreciseTimestamp(3));
};

P.getMicrosecond = function () {
  return micro(this._z);
};

P.getOffset = function () {
  return offsetSeconds(this._z);
};

P.getOffsetString = function (separator = ':') {
  const seconds = this.getOffset();
  const minutes = Math.floor(Math.abs(seconds) / 60);
  return `${seconds < 0 ? '-' : '+'}${String(Math.floor(minutes / 60)).padStart(2, '0')}${separator}${String(minutes % 60).padStart(2, '0')}`;
};

P.getTimezone = function () {
  return this._tz;
};

P.setTimezone = function (timezone) {
  const tz = CarbonTimeZone.instance(timezone) as CarbonTimeZone;
  return this._commit(this._z.withTimeZone(tz.temporalId), tz);
};

P.timezone = function (this: CarbonBase, value?: TimeZoneInput) {
  return value === undefined ? this._tz : this.setTimezone(value);
} as CarbonBase['timezone'];

P.tz = function (this: CarbonBase, value?: TimeZoneInput) {
  return value === undefined || value === null ? this._tz.getName() : this.setTimezone(value);
} as CarbonBase['tz'];

P.utc = function () {
  return this.setTimezone('UTC');
};

P.shiftTimezone = function (timezone) {
  const wall = this.rawFormat('Y-m-d H:i:s.u');
  return this.setTimezone(timezone).modify(wall);
};

P.utcOffset = function (this: CarbonBase, minuteOffset?: number) {
  if (minuteOffset === undefined || minuteOffset === null) return this.getOffset() / 60;
  return this.setTimezone(offsetNameFromMinutes(minuteOffset));
} as CarbonBase['utcOffset'];

// --- modify / change --------------------------------------------------------------------------

P.modify = function (modifier) {
  const r = modifyWithString(this._z, this._tz, modifier);
  return this._commit(r.zdt, r.tz);
};

P.change = function (modifier) {
  const normalized = modifier.trim()
    .split(' at ').join(' ')
    .split('just now').join('now')
    .split('after tomorrow').join('tomorrow +1 day')
    .split('before yesterday').join('yesterday -1 day');
  const replaced = normalized.replace(/^(next|previous|last)\s+(\d{1,2}(h|am|pm|:\d{1,2}(:\d{1,2})?))$/i, (_m, word: string, time: string) => {
    const t = time.replace('h', ':00');
    const test = this.avoidMutation().copy().modify(t);
    const isNext = word === 'next';
    const cmp = isNext ? test._z.epochNanoseconds < this._z.epochNanoseconds : test._z.epochNanoseconds > this._z.epochNanoseconds;
    return `${cmp ? `${word} day` : 'today'} ${t}`;
  });
  return this.modify(replaced);
};

P.rawFormat = function (format) {
  return phpFormat(this._z, this._tz, format);
};

// --- read-only "properties" -----------------------------------------------------------------

// Carbon dayOfWeek(?int $day): the day of the week, or with a value set('dayOfWeek', $value)
P.dayOfWeek = function (this: CarbonBase, value?: number | null) {
  if (value !== undefined && value !== null) return this.set('dayOfWeek', value);
  return dayOfWeek(this._z.year, this._z.month, this._z.day);
} as CarbonBase['dayOfWeek'];
P.dayOfWeekIso = function () {
  return this.dayOfWeek() || 7;
};
P.daysInMonth = function () {
  return daysInMonth(this._z.year, this._z.month);
};
P.daysInYear = function () {
  return isLeapYear(this._z.year) ? 366 : 365;
};
P.quarter = function () {
  return Math.ceil(this._z.month / 3);
};
P.decade = function () {
  return Math.ceil(this._z.year / 10);
};
P.century = function () {
  const y = this._z.year;
  return y < 0 ? -Math.ceil(-y / 100) : Math.ceil(y / 100);
};
P.millennium = function () {
  const y = this._z.year;
  return y < 0 ? -Math.ceil(-y / 1000) : Math.ceil(y / 1000);
};
P.offset = function () {
  return this.getOffset();
};
P.offsetMinutes = function () {
  return this.getOffset() / 60;
};
P.offsetHours = function () {
  return this.getOffset() / 3600;
};
P.dst = function () {
  return isDst(this._z, this._tz);
};
P.isDST = function () {
  return this.dst();
};
P.local = function () {
  const def = defaultTimezoneObject();
  return this.getOffset() === offsetSeconds(this._z.withTimeZone(def.temporalId));
};
P.isLocal = function () {
  return this.local();
};
P.isUtc = function () {
  return this.getOffset() === 0;
};
P.isUTC = function () {
  return this.isUtc();
};
P.isValid = function () {
  return this._z.year !== 0;
};
P.timezoneName = function () {
  return this._tz.getName();
};
P.tzName = function () {
  return this._tz.getName();
};
P.timezoneAbbreviatedName = function () {
  return timezoneAbbreviation(this._z, this._tz);
};
P.tzAbbrName = function () {
  return this.timezoneAbbreviatedName();
};
P.englishDayOfWeek = function () {
  return this.rawFormat('l');
};
P.shortEnglishDayOfWeek = function () {
  return this.rawFormat('D');
};
P.englishMonth = function () {
  return this.rawFormat('F');
};
P.shortEnglishMonth = function () {
  return this.rawFormat('M');
};
P.latinMeridiem = function () {
  return this._z.hour < 12 ? 'am' : 'pm';
};
P.latinUpperMeridiem = function () {
  return this._z.hour < 12 ? 'AM' : 'PM';
};
P.noZeroHour = function () {
  return this._z.hour || 24;
};
P.yearIso = function () {
  return isoWeek(this._z.year, this._z.month, this._z.day).year;
};
P.dayOfYear = function (this: CarbonBase, value?: number) {
  const current = dayOfYear0(this._z.year, this._z.month, this._z.day) + 1;
  if (value === undefined || value === null) return current;
  return (this as unknown as { addDays(n: number): CarbonBase }).addDays(value - current);
} as CarbonBase['dayOfYear'];

// --- get() / set() ---------------------------------------------------------------------------

const SIMPLE_GET: Record<string, (d: CarbonBase) => unknown> = {
  year: (d) => d._z.year,
  yearIso: (d) => d.yearIso(),
  month: (d) => d._z.month,
  day: (d) => d._z.day,
  hour: (d) => d._z.hour,
  minute: (d) => d._z.minute,
  second: (d) => d._z.second,
  micro: (d) => micro(d._z),
  microsecond: (d) => micro(d._z),
  milli: (d) => d._z.millisecond,
  millisecond: (d) => d._z.millisecond,
  milliseconds: (d) => d._z.millisecond,
  dayOfWeek: (d) => d.dayOfWeek(),
  dayOfWeekIso: (d) => d.dayOfWeekIso(),
  weekOfYear: (d) => isoWeek(d._z.year, d._z.month, d._z.day).week,
  daysInMonth: (d) => d.daysInMonth(),
  timestamp: (d) => d.getTimestamp(),
  latinMeridiem: (d) => d.latinMeridiem(),
  latinUpperMeridiem: (d) => d.latinUpperMeridiem(),
  englishDayOfWeek: (d) => d.englishDayOfWeek(),
  shortEnglishDayOfWeek: (d) => d.shortEnglishDayOfWeek(),
  englishMonth: (d) => d.englishMonth(),
  shortEnglishMonth: (d) => d.shortEnglishMonth(),
  timezoneAbbreviatedName: (d) => d.timezoneAbbreviatedName(),
  tzAbbrName: (d) => d.timezoneAbbreviatedName(),
  noZeroHour: (d) => d.noZeroHour(),
  dayOfYear: (d) => d.dayOfYear(),
  daysInYear: (d) => d.daysInYear(),
  quarter: (d) => d.quarter(),
  decade: (d) => d.decade(),
  century: (d) => d.century(),
  millennium: (d) => d.millennium(),
  offset: (d) => d.getOffset(),
  offsetMinutes: (d) => d.offsetMinutes(),
  offsetHours: (d) => d.offsetHours(),
  dst: (d) => d.dst(),
  local: (d) => d.local(),
  utc: (d) => d.isUtc(),
  timezone: (d) => d._tz,
  tz: (d) => d._tz,
  timezoneName: (d) => d._tz.getName(),
  tzName: (d) => d._tz.getName(),
  locale: (d) => d._locale(),
  weekOfMonth: (d) => Math.ceil(d._z.day / 7),
  weekNumberInMonth: (d) => {
    const firstDow = dayOfWeek(d._z.year, d._z.month, 1) || 7;
    return Math.ceil((d._z.day + firstDow - 1) / 7);
  },
};

P.get = function (name) {
  const key = Unit.toName(name);
  const simple = SIMPLE_GET[key];
  if (simple) return simple(this);
  // Carbon __get: "meridiem" is the lowercase mark, "upperMeridiem" the uppercase one
  if (key === 'meridiem') return (this as unknown as { meridiem(l: boolean): string }).meridiem(true);
  const viaMethod = (this as unknown as Record<string, unknown>)[key];
  if (typeof viaMethod === 'function' && /^[a-z]/.test(key) && GETTABLE_METHODS.has(key)) {
    return (viaMethod as () => unknown).call(this);
  }
  const m = /^([a-z]{2,})(In|Of)([A-Z][a-z]+)$/.exec(key);
  if (m) {
    const fn = (this as unknown as Record<string, unknown>)[key];
    if (typeof fn === 'function') return (fn as () => unknown).call(this);
  }
  const macro = (this as unknown as { _getLocalMacro?(n: string): ((...a: unknown[]) => unknown) | null })._getLocalMacro?.(`get${key[0]?.toUpperCase()}${key.slice(1)}`);
  if (macro) return macro.call(this);
  throw new UnknownGetterError(`Unknown getter '${key}'`);
};

/** Real Carbon properties read by __get (exported for the generated xOfY methods). */
export { SIMPLE_GET };

/** Methods that `get(name)` may call (registered by method groups). */
export const GETTABLE_METHODS = new Set<string>([
  'dayName', 'shortDayName', 'minDayName', 'monthName', 'shortMonthName', 'meridiem', 'upperMeridiem',
  'week', 'isoWeek', 'weekYear', 'isoWeekYear', 'weeksInYear', 'isoWeeksInYear', 'firstWeekDay', 'lastWeekDay',
  'age', 'localeDayOfWeek', 'shortLocaleDayOfWeek', 'localeMonth', 'shortLocaleMonth',
]);

P.set = function (name, value) {
  if (name !== null && typeof name === 'object' && !(name instanceof Unit)) {
    let result: CarbonBase = this;
    for (const [k, v] of Object.entries(name)) result = result.set(k, v);
    return result as never;
  }
  const key = Unit.toName(name);
  const z = this._z;
  switch (key) {
    case 'milliseconds':
    case 'millisecond':
    case 'milli':
    case 'microseconds':
    case 'microsecond':
    case 'micro': {
      let v = Number(value);
      if (key.startsWith('milli')) v *= 1000;
      let result: CarbonBase = this;
      const addSec = (n: number) => (result as unknown as { addSeconds(n: number): CarbonBase }).addSeconds(n);
      while (v < 0) {
        result = addSec(-1);
        v += 1_000_000;
      }
      while (v >= 1_000_000) {
        result = addSec(1);
        v -= 1_000_000;
      }
      return result.modify(`${this.rawFormat('H:i:s.')}${String(Math.round(v)).padStart(6, '0')}`) as never;
    }
    case 'year':
    case 'month':
    case 'day':
    case 'hour':
    case 'minute':
    case 'second': {
      const parts: Record<string, number> = { year: z.year, month: z.month, day: z.day, hour: z.hour, minute: z.minute, second: z.second };
      parts[key] = value instanceof Month ? value.value : int(value, key);
      return this.setDateTime(parts.year!, parts.month!, parts.day!, parts.hour!, parts.minute!, parts.second!);
    }
    case 'dayOfYear':
      return (this as unknown as { addDays(n: number): CarbonBase }).addDays(int(value, key) - this.dayOfYear()) as never;
    case 'dayOfWeek':
      return (this as unknown as { addDays(n: number): CarbonBase }).addDays(int(value, key) - this.dayOfWeek()) as never;
    case 'dayOfWeekIso':
      return (this as unknown as { addDays(n: number): CarbonBase }).addDays(int(value, key) - this.dayOfWeekIso()) as never;
    case 'timestamp':
      return this.setTimestamp(value as number);
    case 'offset':
      return this.setTimezone(Number(value) / 3600);
    case 'offsetMinutes':
      return this.setTimezone(Number(value) / 60);
    case 'offsetHours':
      return this.setTimezone(Number(value));
    case 'timezone':
    case 'tz':
      return this.setTimezone(value as TimeZoneInput);
    default: {
      const fn = (this as unknown as Record<string, unknown>)[key];
      if (typeof fn === 'function' && (/Of[A-Z][a-z]+$/.test(key) || ['week', 'isoWeek', 'weekYear', 'isoWeekYear'].includes(key))) {
        return (fn as (v: unknown) => never).call(this, value);
      }
      throw new UnknownSetterError(`Unknown setter '${key}'`);
    }
  }
};

/** @internal used by ImmutableError checks of property-style writes (not applicable in TS). */
export const _immutableError = ImmutableError;
export { WeekDay, CONSTANTS, fromWall };
