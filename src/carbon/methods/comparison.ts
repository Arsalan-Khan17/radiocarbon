/**
 * Comparisons and predicates (Carbon Traits/Comparison.php) + boundaries (Traits/Boundaries.php).
 */
import { CarbonBase } from '../CarbonBase.js';
import { BadComparisonUnitError, UnknownUnitError } from '../../errors/index.js';
import { Month, Unit, WeekDay } from '../../enums/index.js';
import { CONSTANTS, singularUnit } from '../../core/units/index.js';
import { daysInMonth, isLeapYear, isoWeek } from '../../core/calendar.js';
import { FactoryImmutable } from '../../factory/Factory.js';
import { toInterval } from './arithmetic.js';
import type { CarbonClass } from '../CarbonBase.js';
import localeIndex from '../../data/locale-index.json' with { type: 'json' };

type D = unknown;

declare module '../CarbonBase.js' {
  interface CarbonBase {
    /** @internal Carbon resolveCarbon(): null → now (same tz), string → parse in this tz, object → instance. */
    _resolveCarbon(date: D): CarbonBase;
    nowWithSameTz(): this;
    eq(date: D): boolean;
    equalTo(date: D): boolean;
    ne(date: D): boolean;
    notEqualTo(date: D): boolean;
    gt(date: D): boolean;
    greaterThan(date: D): boolean;
    isAfter(date: D): boolean;
    gte(date: D): boolean;
    greaterThanOrEqualTo(date: D): boolean;
    lt(date: D): boolean;
    lessThan(date: D): boolean;
    isBefore(date: D): boolean;
    lte(date: D): boolean;
    lessThanOrEqualTo(date: D): boolean;
    between(date1: D, date2: D, equal?: boolean): boolean;
    betweenIncluded(date1: D, date2: D): boolean;
    betweenExcluded(date1: D, date2: D): boolean;
    isBetween(date1: D, date2: D, equal?: boolean): boolean;
    isWeekday(): boolean;
    isWeekend(): boolean;
    isYesterday(): boolean;
    isToday(): boolean;
    isTomorrow(): boolean;
    isFuture(): boolean;
    isPast(): boolean;
    isNowOrFuture(): boolean;
    isNowOrPast(): boolean;
    isLeapYear(): boolean;
    isLongYear(): boolean;
    isLongIsoYear(): boolean;
    isSameAs(format: string, date?: D): boolean;
    isSameUnit(unit: string, date?: D): boolean;
    isCurrentUnit(unit: string): boolean;
    isSameQuarter(date?: D, ofSameYear?: boolean): boolean;
    isSameMonth(date?: D, ofSameYear?: boolean): boolean;
    isDayOfWeek(dayOfWeek: number | string | WeekDay): boolean;
    isBirthday(date?: D): boolean;
    isLastOfMonth(): boolean;
    /** TS extension: last day of the quarter (day-based, like isLastOfMonth). */
    isLastOfQuarter(): boolean;
    /** TS extension: December 31st (day-based, like isLastOfMonth). */
    isLastOfYear(): boolean;
    isMidnight(): boolean;
    isMidday(): boolean;
    isStartOfDay(checkMicroseconds?: boolean | Unit | string, interval?: Unit | string | null): boolean;
    isEndOfDay(checkMicroseconds?: boolean | Unit | string, interval?: Unit | string | null): boolean;
    isStartOfUnit(unit: Unit, interval?: Unit | string | null, ...params: unknown[]): boolean;
    isEndOfUnit(unit: Unit, interval?: Unit | string | null, ...params: unknown[]): boolean;
    is(tester: WeekDay | Month | string): boolean;
    isStartOfTime(): boolean;
    isEndOfTime(): boolean;
    min(date?: D): CarbonBase;
    minimum(date?: D): CarbonBase;
    max(date?: D): CarbonBase;
    maximum(date?: D): CarbonBase;
    closest(date1: D, date2: D): CarbonBase;
    farthest(date1: D, date2: D): CarbonBase;
    // boundaries
    startOfDay(): this;
    endOfDay(): this;
    startOfMonth(): this;
    endOfMonth(): this;
    startOfQuarter(): this;
    endOfQuarter(): this;
    startOfYear(): this;
    endOfYear(): this;
    startOfDecade(): this;
    endOfDecade(): this;
    startOfCentury(): this;
    endOfCentury(): this;
    startOfMillennium(): this;
    endOfMillennium(): this;
    startOfWeek(weekStartsAt?: WeekDay | number | null): this;
    endOfWeek(weekEndsAt?: WeekDay | number | null): this;
    startOfHour(): this;
    endOfHour(): this;
    startOfMinute(): this;
    endOfMinute(): this;
    startOfSecond(): this;
    endOfSecond(): this;
    startOfMillisecond(): this;
    endOfMillisecond(): this;
    startOf(unit: Unit | string, ...params: unknown[]): this;
    endOf(unit: Unit | string, ...params: unknown[]): this;
    firstWeekDay(): number;
    lastWeekDay(): number;
  }
}

const P = CarbonBase.prototype;
const ns = (d: CarbonBase) => d._z.epochNanoseconds;

P._resolveCarbon = function (date) {
  if (date === null || date === undefined || date === '' || date === 0 || date === false) return this.nowWithSameTz();
  const cls = this.constructor as unknown as { parse(t: unknown, tz: unknown): CarbonBase; instance(d: unknown): CarbonBase };
  const run = <R>(fn: () => R): R => (this._factory ? FactoryImmutable._withCurrentClock(this._factory, fn) : fn());
  if (typeof date === 'string') return run(() => cls.parse(date, this._tz));
  if (date instanceof CarbonBase) return date;
  return run(() => cls.instance(date));
};

P.nowWithSameTz = function () {
  const cls = this.constructor as unknown as { now(tz: unknown): CarbonBase };
  const run = () => cls.now(this._tz);
  return (this._factory ? FactoryImmutable._withCurrentClock(this._factory, run) : run()) as never;
};

P.equalTo = function (date) { return ns(this) === ns(this._resolveCarbon(date)); };
P.eq = function (date) { return this.equalTo(date); };
P.notEqualTo = function (date) { return !this.equalTo(date); };
P.ne = function (date) { return this.notEqualTo(date); };
P.greaterThan = function (date) { return ns(this) > ns(this._resolveCarbon(date)); };
P.gt = function (date) { return this.greaterThan(date); };
P.isAfter = function (date) { return this.greaterThan(date); };
P.greaterThanOrEqualTo = function (date) { return ns(this) >= ns(this._resolveCarbon(date)); };
P.gte = function (date) { return this.greaterThanOrEqualTo(date); };
P.lessThan = function (date) { return ns(this) < ns(this._resolveCarbon(date)); };
P.lt = function (date) { return this.lessThan(date); };
P.isBefore = function (date) { return this.lessThan(date); };
P.lessThanOrEqualTo = function (date) { return ns(this) <= ns(this._resolveCarbon(date)); };
P.lte = function (date) { return this.lessThanOrEqualTo(date); };

P.between = function (date1, date2, equal = true) {
  let a = this._resolveCarbon(date1);
  let b = this._resolveCarbon(date2);
  if (ns(a) > ns(b)) [a, b] = [b, a];
  return equal ? ns(this) >= ns(a) && ns(this) <= ns(b) : ns(this) > ns(a) && ns(this) < ns(b);
};
P.betweenIncluded = function (a, b) { return this.between(a, b, true); };
P.betweenExcluded = function (a, b) { return this.between(a, b, false); };
P.isBetween = function (a, b, equal = true) { return this.between(a, b, equal); };

P.isWeekend = function () { return this._fac().getWeekendDays().includes(this.dayOfWeek()); };
P.isWeekday = function () { return !this.isWeekend(); };

function relativeDay(self: CarbonBase, keyword: string): string {
  const cls = self.constructor as unknown as { parse(t: string, tz: unknown): CarbonBase };
  const run = () => cls.parse(keyword, self._tz).toDateString();
  return self._factory ? FactoryImmutable._withCurrentClock(self._factory, run) : run();
}
P.isYesterday = function () { return this.toDateString() === relativeDay(this, 'yesterday'); };
P.isToday = function () { return this.toDateString() === this.nowWithSameTz().toDateString(); };
P.isTomorrow = function () { return this.toDateString() === relativeDay(this, 'tomorrow'); };
P.isFuture = function () { return this.greaterThan(this.nowWithSameTz()); };
P.isPast = function () { return this.lessThan(this.nowWithSameTz()); };
P.isNowOrFuture = function () { return this.greaterThanOrEqualTo(this.nowWithSameTz()); };
P.isNowOrPast = function () { return this.lessThanOrEqualTo(this.nowWithSameTz()); };
P.isLeapYear = function () { return isLeapYear(this._z.year); };
P.isLongYear = function () { return isoWeek(this._z.year, 12, 28).week === CONSTANTS.WEEKS_PER_YEAR + 1; };
P.isLongIsoYear = function () { return isoWeek(isoWeek(this._z.year, this._z.month, this._z.day).year, 12, 28).week === 53; };

P.isSameAs = function (format, date) {
  return this.rawFormat(format) === this._resolveCarbon(date).rawFormat(format);
};

const SAME_UNIT_FORMATS: Record<string, string> = {
  year: 'Y', month: 'Y-n', week: 'o-W', day: 'Y-m-d', hour: 'Y-m-d H', minute: 'Y-m-d H:i', second: 'Y-m-d H:i:s',
  milli: 'Y-m-d H:i:s.v', millisecond: 'Y-m-d H:i:s.v', micro: 'Y-m-d H:i:s.u', microsecond: 'Y-m-d H:i:s.u',
};

P.isSameUnit = function (unit, date) {
  if (unit === 'quarter') {
    const other = this._resolveCarbon(date);
    return other._z.year === this._z.year && other.quarter() === this.quarter();
  }
  const fmt = SAME_UNIT_FORMATS[unit];
  if (fmt) return this.isSameAs(fmt, date);
  const getter = (this as unknown as Record<string, unknown>)[unit];
  if (['decade', 'century', 'millennium'].includes(unit) && typeof getter === 'function') {
    const other = this._resolveCarbon(date) as unknown as Record<string, () => number>;
    return (other[unit] as () => number).call(other) === (getter as () => number).call(this);
  }
  if (this._strict()) throw new BadComparisonUnitError(`Bad comparison unit: '${unit}'`);
  return false;
};

P.isCurrentUnit = function (unit) {
  const method = (this as unknown as Record<string, unknown>)[`isSame${unit[0]?.toUpperCase()}${unit.slice(1)}`];
  if (typeof method !== 'function') throw new BadComparisonUnitError(`Bad comparison unit: '${unit}'`);
  return (method as (d: string) => boolean).call(this, 'now');
};

P.isSameQuarter = function (date, ofSameYear = true) {
  const other = this._resolveCarbon(date);
  return this.quarter() === other.quarter() && (!ofSameYear || this.isSameUnit('year', other));
};

P.isSameMonth = function (date, ofSameYear = true) {
  return this.isSameAs(ofSameYear ? 'Y-m' : 'm', date);
};

P.isDayOfWeek = function (dayOfWeek) {
  let dow: number | string | WeekDay = dayOfWeek;
  if (dow instanceof WeekDay) dow = dow.value;
  if (typeof dow === 'string') {
    const key = dow.toUpperCase() as keyof typeof CONSTANTS;
    if (key in CONSTANTS) dow = CONSTANTS[key] as number;
  }
  return this.dayOfWeek() === dow;
};

P.isBirthday = function (date) { return this.isSameAs('md', date ?? 'now'); };
P.isLastOfMonth = function () { return this._z.day === daysInMonth(this._z.year, this._z.month); };
P.isLastOfQuarter = function () { return this._z.month % 3 === 0 && this.isLastOfMonth(); };
P.isLastOfYear = function () { return this._z.month === 12 && this._z.day === 31; };
P.isMidnight = function () { return this.isStartOfDay(); };
P.isMidday = function () { return this.rawFormat('G:i:s') === '12:00:00'; };

function intervalString(interval: Unit | string): string {
  return interval instanceof Unit ? `1  ${interval.value}` : interval;
}

P.isStartOfDay = function (checkMicroseconds = false, interval = null) {
  let iv = interval;
  if (iv === null && typeof checkMicroseconds !== 'boolean') iv = checkMicroseconds;
  if (iv !== null && iv !== undefined) {
    const date = this.rawFormat('Y-m-d');
    const time = this.rawFormat('H:i:s.u');
    const maximum = this.copy().startOfDay().add(intervalString(iv));
    const maximumDate = maximum.rawFormat('Y-m-d');
    if (date === maximumDate) return time < maximum.rawFormat('H:i:s.u');
    return maximumDate > date;
  }
  return checkMicroseconds ? this.rawFormat('H:i:s.u') === '00:00:00.000000' : this.rawFormat('H:i:s') === '00:00:00';
};

P.isEndOfDay = function (checkMicroseconds = false, interval = null) {
  let iv = interval;
  if (iv === null && typeof checkMicroseconds !== 'boolean') iv = checkMicroseconds;
  if (iv !== null && iv !== undefined) {
    const date = this.rawFormat('Y-m-d');
    const time = this.rawFormat('H:i:s.u');
    const minimum = this.copy().endOfDay().sub(intervalString(iv));
    const minimumDate = minimum.rawFormat('Y-m-d');
    if (date === minimumDate) return time > minimum.rawFormat('H:i:s.u');
    return minimumDate < date;
  }
  return checkMicroseconds ? this.rawFormat('H:i:s.u') === '23:59:59.999999' : this.rawFormat('H:i:s') === '23:59:59';
};

const SMALL_UNITS = ['day', 'hour', 'minute', 'second', 'millisecond', 'microsecond'];

P.isStartOfUnit = function (unit, interval = null, ...params) {
  const iv = interval ?? (SMALL_UNITS.includes(unit.value) ? Unit.Microsecond : Unit.Day);
  const start = this.copy().startOf(unit, ...params);
  const startStr = start.rawFormat('Y-m-d H:i:s.u');
  const maxStr = start.copy().add(intervalString(iv)).rawFormat('Y-m-d H:i:s.u');
  if (maxStr < startStr) return false;
  return this.rawFormat('Y-m-d H:i:s.u') < maxStr;
};

P.isEndOfUnit = function (unit, interval = null, ...params) {
  const iv = interval ?? (SMALL_UNITS.includes(unit.value) ? Unit.Microsecond : Unit.Day);
  const end = this.copy().endOf(unit, ...params);
  const endStr = end.rawFormat('Y-m-d H:i:s.u');
  const minStr = end.copy().sub(intervalString(iv)).rawFormat('Y-m-d H:i:s.u');
  if (minStr > endStr) return false;
  return this.rawFormat('Y-m-d H:i:s.u') > minStr;
};

// isStartOf<Unit>() / isEndOf<Unit>() for the remaining units
const proto = P as unknown as Record<string, unknown>;
for (const u of [Unit.Millisecond, Unit.Second, Unit.Minute, Unit.Hour, Unit.Month, Unit.Quarter, Unit.Year, Unit.Decade, Unit.Century, Unit.Millennium]) {
  const name = u.name;
  proto[`isStartOf${name}`] = function (this: CarbonBase, interval: Unit | string | null = null) { return this.isStartOfUnit(u, interval); };
  proto[`isEndOf${name}`] = function (this: CarbonBase, interval: Unit | string | null = null) { return this.isEndOfUnit(u, interval); };
}
proto.isStartOfWeek = function (this: CarbonBase, interval: Unit | string | null = null, weekStartsAt: WeekDay | number | null = null) {
  return this.isStartOfUnit(Unit.Week, interval, weekStartsAt);
};
proto.isEndOfWeek = function (this: CarbonBase, interval: Unit | string | null = null, weekEndsAt: WeekDay | number | null = null) {
  return this.isEndOfUnit(Unit.Week, interval, weekEndsAt);
};

P.is = function (testerInput) {
  let tester: string = testerInput instanceof WeekDay || testerInput instanceof Month ? testerInput.name : testerInput;
  tester = tester.trim();
  const cls = this.constructor as unknown as { parse(t: string, tz?: unknown): CarbonBase };
  if (/^\d+$/.test(tester)) return this._z.year === Number(tester);
  if (/^(?:Jan|January|Feb|February|Mar|March|Apr|April|May|Jun|June|Jul|July|Aug|August|Sep|September|Oct|October|Nov|November|Dec|December)$/i.test(tester)) {
    return this.isSameMonth(cls.parse(`${tester} 1st`), false);
  }
  if (/^\d{3,}-\d{1,2}$/.test(tester)) return this.isSameMonth(cls.parse(tester));
  const md = /^(\d{1,2})-(\d{1,2})$/.exec(tester);
  if (md) return this._z.month === Number(md[1]) && this._z.day === Number(md[2]);
  const modifier = tester.replace(/(\d)h$/i, '$1:00');
  const median = cls.parse('5555-06-15 12:30:30.555555').modify(modifier);
  let current: CarbonBase = this.copy();
  const other = this.copy().modify(modifier);
  if (current.eq(other)) return true;
  if (/\d:\d{1,2}:\d{1,2}$/.test(tester)) return current.startOfSecond().eq(other);
  if (/\d:\d{1,2}$/.test(tester)) return current.startOfMinute().eq(other);
  if (/\d(?:h|am|pm)$/.test(tester)) return current.startOfHour().eq(other);
  if (/^(?:january|february|march|april|may|june|july|august|september|october|november|december)(?:\s+\d+)?$/i.test(tester)) {
    return current.startOfMonth().eq(other.startOfMonth());
  }
  const units: Array<[string, number, string]> = [
    ['month', 1, 'year'], ['day', 1, 'month'], ['hour', 0, 'day'], ['minute', 0, 'hour'], ['second', 0, 'minute'], ['microsecond', 0, 'second'],
  ];
  for (const [unit, minimum, startUnit] of units) {
    const value = unit === 'microsecond' ? median.getMicrosecond() : (median._z as unknown as Record<string, number>)[unit];
    if (minimum === value) {
      current = current.startOf(startUnit);
      break;
    }
  }
  return current.eq(other);
};

// isStartOfTime / isEndOfTime: src/carbon/methods/helpers.ts (flag set by CarbonImmutable.startOfTime()/endOfTime())

P.min = function (date) {
  const other = this._resolveCarbon(date);
  return ns(this) < ns(other) ? this : other;
};
P.minimum = function (date) { return this.min(date); };
P.max = function (date) {
  const other = this._resolveCarbon(date);
  return ns(this) > ns(other) ? this : other;
};
P.maximum = function (date) { return this.max(date); };

// Carbon Modifiers::closest()/farthest() return the argument as given (may be a string)
P.closest = function (date1, date2) {
  return (Math.abs(this.diffInMicroseconds(date1)) < Math.abs(this.diffInMicroseconds(date2)) ? date1 : date2) as CarbonBase;
};
P.farthest = function (date1, date2) {
  return (Math.abs(this.diffInMicroseconds(date1)) > Math.abs(this.diffInMicroseconds(date2)) ? date1 : date2) as CarbonBase;
};

// --- boundaries ----------------------------------------------------------------------------

P.startOfDay = function () { return this.setTime(0, 0, 0, 0); };
P.endOfDay = function () { return this.setTime(23, 59, 59, 999999); };
P.startOfMonth = function () { return this.setDate(this._z.year, this._z.month, 1).startOfDay(); };
P.endOfMonth = function () { return this.setDate(this._z.year, this._z.month, daysInMonth(this._z.year, this._z.month)).endOfDay(); };
P.startOfQuarter = function () { return this.setDate(this._z.year, (this.quarter() - 1) * 3 + 1, 1).startOfDay(); };
P.endOfQuarter = function () { return this.startOfQuarter().addUnit('month', 2).endOfMonth(); };
P.startOfYear = function () { return this.setDate(this._z.year, 1, 1).startOfDay(); };
P.endOfYear = function () { return this.setDate(this._z.year, 12, 31).endOfDay(); };
P.startOfDecade = function () { const y = this._z.year; return this.setDate(y - (y % 10), 1, 1).startOfDay(); };
P.endOfDecade = function () { const y = this._z.year; return this.setDate(y - (y % 10) + 9, 12, 31).endOfDay(); };
P.startOfCentury = function () { const y = this._z.year; return this.setDate(y - ((y - 1) % 100), 1, 1).startOfDay(); };
P.endOfCentury = function () { const y = this._z.year; return this.setDate(y - 1 - ((y - 1) % 100) + 100, 12, 31).endOfDay(); };
P.startOfMillennium = function () { const y = this._z.year; return this.setDate(y - ((y - 1) % 1000), 1, 1).startOfDay(); };
P.endOfMillennium = function () { const y = this._z.year; return this.setDate(y - 1 - ((y - 1) % 1000) + 1000, 12, 31).endOfDay(); };

P.firstWeekDay = function () {
  return localeFirstDayOfWeek(this._locale());
};
P.lastWeekDay = function () {
  return (7 + ((this.firstWeekDay() - 1) % 7)) % 7;
};

P.startOfWeek = function (weekStartsAt = null) {
  const start = WeekDay.int(weekStartsAt) ?? this.firstWeekDay();
  return this.addUnit('day', -((7 + this.dayOfWeek() - start) % 7)).startOfDay();
};
P.endOfWeek = function (weekEndsAt = null) {
  const end = WeekDay.int(weekEndsAt) ?? this.lastWeekDay();
  return this.addUnit('day', (7 - this.dayOfWeek() + end) % 7).endOfDay();
};
P.startOfHour = function () { return this.setTime(this._z.hour, 0, 0, 0); };
P.endOfHour = function () { return this.setTime(this._z.hour, 59, 59, 999999); };
P.startOfMinute = function () { return this.setTime(this._z.hour, this._z.minute, 0, 0); };
P.endOfMinute = function () { return this.setTime(this._z.hour, this._z.minute, 59, 999999); };
P.startOfSecond = function () { return this.setTime(this._z.hour, this._z.minute, this._z.second, 0); };
P.endOfSecond = function () { return this.setTime(this._z.hour, this._z.minute, this._z.second, 999999); };
P.startOfMillisecond = function () { return this.setTime(this._z.hour, this._z.minute, this._z.second, this._z.millisecond * 1000); };
P.endOfMillisecond = function () { return this.setTime(this._z.hour, this._z.minute, this._z.second, this._z.millisecond * 1000 + 999); };

function boundary(self: CarbonBase, kind: 'start' | 'end', unit: Unit | string, params: unknown[]) {
  const name = unit instanceof Unit ? unit.value : singularUnit(unit);
  const method = (self as unknown as Record<string, unknown>)[`${kind}Of${name[0]?.toUpperCase()}${name.slice(1)}`];
  if (typeof method !== 'function') throw new UnknownUnitError(`Unknown unit '${unit instanceof Unit ? unit.value : unit}'.`);
  return (method as (...a: unknown[]) => CarbonBase).apply(self, params);
}
P.startOf = function (unit, ...params) { return boundary(this, 'start', unit, params) as never; };
P.endOf = function (unit, ...params) { return boundary(this, 'end', unit, params) as never; };

/**
 * first_day_of_week / day_of_first_week_of_year per locale, extracted from Carbon's Lang/*.php
 * (tools/data/extract-locale-week.php). Locales without a value fall back to "en", like Carbon's
 * translator fallback. Replaced by the full locale registry in Milestone 4.
 */
const WEEK_DATA: Record<string, [number | null, number | null]> = Object.fromEntries(
  localeIndex.locales.split(' ').map((id, i) => [id, localeIndex.pairs[parseInt(localeIndex.week[i] as string, 36)] as [number | null, number | null]]),
);
export function localeWeekData(locale: string): [number, number] {
  const entry = WEEK_DATA[locale] ?? WEEK_DATA[locale.split(/[-]/).join('_')] ?? WEEK_DATA[locale.split(/[_-]/)[0] as string];
  const en = WEEK_DATA.en as [number, number];
  return [entry?.[0] ?? en[0], entry?.[1] ?? en[1]];
}
export function localeFirstDayOfWeek(locale: string): number {
  return localeWeekData(locale)[0];
}

export { toInterval };
export type { CarbonClass };
