/**
 * Week calculations (Carbon Traits/Week.php) and calendar modifiers (Traits/Modifiers.php):
 * week/isoWeek/weekYear/isoWeekYear/weeksInYear, weekday/isoWeekday, next/previous,
 * firstOf…/lastOf…/nthOf…, average, midDay.
 */
import { CarbonBase } from '../CarbonBase.js';
import { DAY_NAMES, MONTH_NAMES } from '../../core/units/index.js';
import { localeWeekData } from './comparison.js';
import { WeekDay } from '../../enums/index.js';

type DOW = number | null | undefined;

declare module '../CarbonBase.js' {
  interface CarbonBase {
    week(): number;
    week(week: number | null, dayOfWeek?: DOW, dayOfYear?: DOW): this | number;
    isoWeek(): number;
    isoWeek(week: number | null, dayOfWeek?: DOW, dayOfYear?: DOW): this | number;
    weekYear(): number;
    weekYear(year: number | null, dayOfWeek?: DOW, dayOfYear?: DOW): this | number;
    isoWeekYear(): number;
    isoWeekYear(year: number | null, dayOfWeek?: DOW, dayOfYear?: DOW): this | number;
    weeksInYear(dayOfWeek?: DOW, dayOfYear?: DOW): number;
    isoWeeksInYear(dayOfWeek?: DOW, dayOfYear?: DOW): number;
    weekday(): number;
    weekday(value: number): this;
    isoWeekday(): number;
    isoWeekday(value: number): this;
    getDaysFromStartOfWeek(weekStartsAt?: number | null): number;
    setDaysFromStartOfWeek(numberOfDays: number, weekStartsAt?: number | null): this;
    midDay(): this;
    next(modifier?: string | number | null): this;
    previous(modifier?: string | number | null): this;
    nextWeekday(): this;
    previousWeekday(): this;
    nextWeekendDay(): this;
    previousWeekendDay(): this;
    firstOfMonth(dayOfWeek?: number | null): this;
    lastOfMonth(dayOfWeek?: number | null): this;
    nthOfMonth(nth: number, dayOfWeek: number): this | false;
    firstOfQuarter(dayOfWeek?: number | null): this;
    lastOfQuarter(dayOfWeek?: number | null): this;
    nthOfQuarter(nth: number, dayOfWeek: number): this | false;
    firstOfYear(dayOfWeek?: number | null): this;
    lastOfYear(dayOfWeek?: number | null): this;
    nthOfYear(nth: number, dayOfWeek: number): this | false;
    average(date?: unknown): this;
    addDays(value?: number): this;
    subDays(value?: number): this;
    addWeeks(value?: number): this;
    subWeeks(value?: number): this;
    addYear(value?: number): this;
    addYears(value?: number): this;
    addSeconds(value?: number): this;
  }
}

const P = CarbonBase.prototype;
const ns = (d: CarbonBase) => d._z.epochNanoseconds;

function weekDefaults(self: CarbonBase, dayOfWeek: DOW, dayOfYear: DOW, fallbackDow: number): [number, number] {
  const [fdow, doy] = localeWeekData(self._locale());
  return [dayOfWeek ?? fdow ?? fallbackDow, dayOfYear ?? doy ?? 1];
}

P.weekYear = function (this: CarbonBase, year: number | null = null, dayOfWeek: DOW = null, dayOfYear: DOW = null) {
  const [dow, doy] = weekDefaults(this, dayOfWeek, dayOfYear, 0);
  if (year !== null && year !== undefined) {
    const target = Math.round(year);
    if (this.weekYear(null, dow, doy) === target) return this.avoidMutation();
    const week = this.week(null, dow, doy) as number;
    const day = this.dayOfWeek();
    const time = this.copy();
    let date: CarbonBase = this.year(target);
    const delta = (date.weekYear(null, dow, doy) as number) - target;
    if (delta === 1) date = date.subWeeks(26);
    else if (delta === -1) date = date.addWeeks(26);
    date = date.addWeeks(week - (date.week(null, dow, doy) as number)).startOfWeek(dow);
    if (date.dayOfWeek() !== day) date = date.next(day);
    return date.setTimeFrom(time);
  }
  const y = this._z.year;
  const day = this.dayOfYear();
  let date = this.copy().dayOfYear(doy).startOfWeek(dow);
  if (date._z.year === y && day < date.dayOfYear()) return y - 1;
  date = this.copy().addYear().dayOfYear(doy).startOfWeek(dow);
  if (date._z.year === y && day >= date.dayOfYear()) return y + 1;
  return y;
} as CarbonBase['weekYear'];

P.isoWeekYear = function (this: CarbonBase, year: number | null = null, dayOfWeek: DOW = null, dayOfYear: DOW = null) {
  return this.weekYear(year, dayOfWeek ?? 1, dayOfYear ?? 4);
} as CarbonBase['isoWeekYear'];

P.weeksInYear = function (dayOfWeek = null, dayOfYear = null) {
  const [dow, doy] = weekDefaults(this, dayOfWeek, dayOfYear, 0);
  const y = this._z.year;
  const start = this.copy().dayOfYear(doy).startOfWeek(dow);
  let startDay = start.dayOfYear();
  if (start._z.year !== y) startDay -= start.daysInYear();
  const end = this.copy().addYear().dayOfYear(doy).startOfWeek(dow);
  let endDay = end.dayOfYear();
  if (end._z.year !== y) endDay += this.daysInYear();
  return Math.round((endDay - startDay) / 7);
};

P.isoWeeksInYear = function (dayOfWeek = null, dayOfYear = null) {
  return this.weeksInYear(dayOfWeek ?? 1, dayOfYear ?? 4);
};

P.week = function (this: CarbonBase, week: number | null = null, dayOfWeek: DOW = null, dayOfYear: DOW = null) {
  const [dow, doy] = weekDefaults(this, dayOfWeek, dayOfYear, 0);
  if (week !== null && week !== undefined) {
    return this.addWeeks(Math.round(week) - (this.week(null, dow, doy) as number));
  }
  let start = this.copy().shiftTimezone('UTC').dayOfYear(doy).startOfWeek(dow);
  const end = this.copy().shiftTimezone('UTC').startOfWeek(dow);
  if (ns(start) > ns(end)) start = start.subWeeks(26).dayOfYear(doy).startOfWeek(dow);
  const w = Math.trunc(start.diffInDays(end) / 7 + 1);
  return w > end.weeksInYear(dow, doy) ? 1 : w;
} as CarbonBase['week'];

P.isoWeek = function (this: CarbonBase, week: number | null = null, dayOfWeek: DOW = null, dayOfYear: DOW = null) {
  return this.week(week, dayOfWeek ?? 1, dayOfYear ?? 4);
} as CarbonBase['isoWeek'];

P.weekday = function (this: CarbonBase, value?: number | WeekDay | null) {
  if (value === undefined || value === null) return this.dayOfWeek();
  const firstDay = localeWeekData(this._locale())[0];
  const dayOfWeek = (this.dayOfWeek() + 7 - firstDay) % 7;
  return this.addDays((((WeekDay.int(value) as number) + 7 - firstDay) % 7) - dayOfWeek);
} as CarbonBase['weekday'];

P.isoWeekday = function (this: CarbonBase, value?: number | WeekDay | null) {
  const iso = this.dayOfWeekIso();
  return value === undefined || value === null ? iso : this.addDays((WeekDay.int(value) as number) - iso);
} as CarbonBase['isoWeekday'];

P.getDaysFromStartOfWeek = function (weekStartsAt = null) {
  const firstDay = weekStartsAt ?? localeWeekData(this._locale())[0];
  return (this.dayOfWeek() + 7 - firstDay) % 7;
};

P.setDaysFromStartOfWeek = function (numberOfDays, weekStartsAt = null) {
  return this.addDays(numberOfDays - this.getDaysFromStartOfWeek(weekStartsAt));
};

P.midDay = function () {
  return this.setTime(12, 0, 0, 0);
};

function dayName(modifier: string | number): string {
  return typeof modifier === 'string' ? modifier : (DAY_NAMES[modifier] as string);
}

P.next = function (modifier = null) {
  return this.change(`next ${dayName(modifier ?? this.dayOfWeek())}`);
};
P.previous = function (modifier = null) {
  return this.change(`last ${dayName(modifier ?? this.dayOfWeek())}`);
};

function nextOrPreviousDay(self: CarbonBase, weekday: boolean, forward: boolean): CarbonBase {
  let date: CarbonBase = self;
  const step = forward ? 1 : -1;
  do {
    date = date.addDays(step);
  } while (weekday ? date.isWeekend() : date.isWeekday());
  return date;
}
P.nextWeekday = function () { return nextOrPreviousDay(this, true, true) as never; };
P.previousWeekday = function () { return nextOrPreviousDay(this, true, false) as never; };
P.nextWeekendDay = function () { return nextOrPreviousDay(this, false, true) as never; };
P.previousWeekendDay = function () { return nextOrPreviousDay(this, false, false) as never; };

P.firstOfMonth = function (dayOfWeek = null) {
  const date = this.startOfDay();
  if (dayOfWeek === null || dayOfWeek === undefined) return date.day(1);
  return date.modify(`first ${DAY_NAMES[dayOfWeek]} of ${MONTH_NAMES[date._z.month - 1]} ${date._z.year}`);
};
P.lastOfMonth = function (dayOfWeek = null) {
  const date = this.startOfDay();
  if (dayOfWeek === null || dayOfWeek === undefined) return date.day(date.daysInMonth());
  return date.modify(`last ${DAY_NAMES[dayOfWeek]} of ${MONTH_NAMES[date._z.month - 1]} ${date._z.year}`);
};
P.nthOfMonth = function (nth, dayOfWeek) {
  let date = this.copy().firstOfMonth();
  const check = date.rawFormat('Y-m');
  date = date.modify(`+${nth} ${DAY_NAMES[dayOfWeek]}`);
  return date.rawFormat('Y-m') === check ? this.setDateTimeFrom(date) : false;
};
P.firstOfQuarter = function (dayOfWeek = null) {
  return this.setDate(this._z.year, this.quarter() * 3 - 2, 1).firstOfMonth(dayOfWeek);
};
P.lastOfQuarter = function (dayOfWeek = null) {
  return this.setDate(this._z.year, this.quarter() * 3, 1).lastOfMonth(dayOfWeek);
};
P.nthOfQuarter = function (nth, dayOfWeek) {
  let date = this.copy().day(1).month(this.quarter() * 3);
  const lastMonth = date._z.month;
  const year = date._z.year;
  date = date.firstOfQuarter().modify(`+${nth} ${DAY_NAMES[dayOfWeek]}`);
  return lastMonth < date._z.month || year !== date._z.year ? false : this.setDateTimeFrom(date);
};
P.firstOfYear = function (dayOfWeek = null) {
  return this.month(1).firstOfMonth(dayOfWeek);
};
P.lastOfYear = function (dayOfWeek = null) {
  return this.month(12).lastOfMonth(dayOfWeek);
};
P.nthOfYear = function (nth, dayOfWeek) {
  const date = this.copy().firstOfYear().modify(`+${nth} ${DAY_NAMES[dayOfWeek]}`);
  return this._z.year === date._z.year ? this.setDateTimeFrom(date) : false;
};

P.average = function (date = null) {
  return this.addUTCUnit('microsecond', Math.trunc(this.diffInMicroseconds(this._resolveCarbon(date), false) / 2));
};
