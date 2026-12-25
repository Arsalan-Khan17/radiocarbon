/**
 * Differences (Carbon Traits/Difference.php, Carbon 3 semantics — TECHNICAL-DECISIONS D-11):
 * signed (negative when the argument is before the receiver) and fractional results.
 * Calendar units interpolate between floor/ceil anchors exactly as Carbon does.
 * diff()/diffForHumans() (CarbonInterval-based) arrive with CarbonInterval in Milestone 3.
 */
import { CarbonBase } from '../CarbonBase.js';
import { UnknownUnitError } from '../../errors/index.js';
import { Unit } from '../../enums/index.js';
import { pluralUnit } from '../../core/units/index.js';
import { daysFromCivil } from '../../core/calendar.js';
import { microOf } from '../../core/wall.js';

type D = unknown;

declare module '../CarbonBase.js' {
  interface CarbonBase {
    diffInUnit(unit: Unit | string, date?: D, absolute?: boolean, utc?: boolean): number;
    diffInYears(date?: D, absolute?: boolean, utc?: boolean): number;
    diffInQuarters(date?: D, absolute?: boolean, utc?: boolean): number;
    diffInMonths(date?: D, absolute?: boolean, utc?: boolean): number;
    diffInWeeks(date?: D, absolute?: boolean, utc?: boolean): number;
    diffInDays(date?: D, absolute?: boolean, utc?: boolean): number;
    diffInHours(date?: D, absolute?: boolean): number;
    diffInMinutes(date?: D, absolute?: boolean): number;
    diffInSeconds(date?: D, absolute?: boolean): number;
    diffInMilliseconds(date?: D, absolute?: boolean): number;
    diffInMicroseconds(date?: D, absolute?: boolean): number;
    /** Extension of the documented decade/century/millennium getters (D-?: Carbon 3.16.1 throws). */
    diffInDecades(date?: D, absolute?: boolean, utc?: boolean): number;
    diffInCenturies(date?: D, absolute?: boolean, utc?: boolean): number;
    diffInMillennia(date?: D, absolute?: boolean, utc?: boolean): number;
    secondsSinceMidnight(): number;
    secondsUntilEndOfDay(): number;
  }
}

const P = CarbonBase.prototype;
const ns = (d: CarbonBase) => d._z.epochNanoseconds;

/** timelib_diff_days(): whole days between two dates in the same timezone (wall clock based). */
export function timelibDiffDays(one: CarbonBase, two: CarbonBase): number {
  if (one._tz.getName().toLowerCase() === two._tz.getName().toLowerCase() || one._z.timeZoneId === two._z.timeZoneId) {
    const [earliest, latest] = ns(one) < ns(two) ? [one, two] : [two, one];
    const hourOf = (d: CarbonBase) => d._z.hour + d._z.minute / 60 + d._z.second / 3600 + microOf(d._z) / 3_600_000_000;
    let days = Math.abs(daysFromCivil(earliest._z.year, earliest._z.month, earliest._z.day) - daysFromCivil(latest._z.year, latest._z.month, latest._z.day));
    if (hourOf(latest) < hourOf(earliest) && days > 0) days--;
    return days;
  }
  return Math.trunc(Math.abs(Number((ns(one) - ns(two)) / 1_000_000_000n)) / 86400);
}

/** Microseconds from `self` to `date` (Carbon diffInMicroseconds uses timestamp + micro). */
function micros(self: CarbonBase, other: CarbonBase): number {
  return (other.getTimestamp() - self.getTimestamp()) * 1_000_000 + other.getMicrosecond() - self.getMicrosecond();
}

P.diffInMicroseconds = function (date = null, absolute = false) {
  const v = micros(this, this._resolveCarbon(date));
  return absolute ? Math.abs(v) : v;
};
P.diffInMilliseconds = function (date = null, absolute = false) {
  return this.diffInMicroseconds(date, absolute) / 1000;
};
P.diffInSeconds = function (date = null, absolute = false) {
  return this.diffInMilliseconds(date, absolute) / 1000;
};
P.diffInMinutes = function (date = null, absolute = false) {
  return this.diffInSeconds(date, absolute) / 60;
};
P.diffInHours = function (date = null, absolute = false) {
  return this.diffInMinutes(date, absolute) / 60;
};

P.diffInDays = function (dateInput = null, absolute = false, utc = false) {
  let date = this._resolveCarbon(dateInput);
  let current: CarbonBase = this;
  if (utc || date._tz.getName() !== current._tz.getName()) {
    date = date.copy().utc();
    current = current.copy().utc();
  }
  const negative = ns(date) < ns(current);
  const [start, endRaw] = negative ? [date, current] : [current, date];
  // diffAsDateInterval converts the other date into this date's timezone
  const end = endRaw._tz === start._tz ? endRaw : endRaw.copy().setTimezone(start._tz);
  const daysA = timelibDiffDays(start, end);
  const floorEnd = start.copy().addUnit('day', daysA);
  const daysB = daysA + (ns(floorEnd) <= ns(end) ? 1 : -1);
  const ceilEnd = start.copy().addUnit('day', daysB);
  const between = micros(floorEnd, ceilEnd);
  const toEnd = micros(floorEnd, end);
  return (negative && !absolute ? -1 : 1) * (daysA * (between - toEnd) + daysB * toEnd) / between;
};

P.diffInWeeks = function (date = null, absolute = false, utc = false) {
  return this.diffInDays(date, absolute, utc) / 7;
};

/** Whole calendar years between sorted dates, as timelib's %y (wall clock, same timezone). */
function wholeYears(start: CarbonBase, end: CarbonBase): number {
  const e = end._tz === start._tz ? end : end.copy().setTimezone(start._tz);
  let y = e._z.year - start._z.year;
  const a = [start._z.month, start._z.day, start._z.hour, start._z.minute, start._z.second, microOf(start._z)];
  const b = [e._z.month, e._z.day, e._z.hour, e._z.minute, e._z.second, microOf(e._z)];
  for (let k = 0; k < a.length; k++) {
    if ((b[k] as number) !== (a[k] as number)) {
      if ((b[k] as number) < (a[k] as number)) y--;
      break;
    }
  }
  return y;
}

P.diffInYears = function (dateInput = null, absolute = false, utc = false) {
  let start: CarbonBase = this;
  let end = this._resolveCarbon(dateInput);
  if (utc) {
    start = start.copy().utc();
    end = end.copy().utc();
  }
  const ascending = ns(start) <= ns(end);
  const sign = absolute || ascending ? 1 : -1;
  if (!ascending) [start, end] = [end, start];
  const yearsDiff = wholeYears(start, end);
  const floorEnd = start.copy().addUnit('year', yearsDiff);
  if (ns(floorEnd) >= ns(end)) return sign * yearsDiff;
  const ceilEnd = start.copy().addUnit('year', yearsDiff + 1);
  const daysToFloor = floorEnd.diffInDays(end);
  const daysToCeil = end.diffInDays(ceilEnd);
  return sign * (yearsDiff + daysToFloor / (daysToCeil + daysToFloor));
};

P.diffInMonths = function (dateInput = null, absolute = false, utc = false) {
  let start: CarbonBase = this;
  let end = this._resolveCarbon(dateInput);
  if (utc || end._tz.getName() !== start._tz.getName()) {
    start = start.copy().utc();
    end = end.copy().utc();
  }
  const fs = start.rawFormat('Y-m-dHisu').split('-');
  const fe = end.rawFormat('Y-m-dHisu').split('-');
  let monthsDiff = (Number(fe[0]) - Number(fs[0])) * 12 + Number(fe[1]) - Number(fs[1]);
  // PHP compares the "dHisu" strings ("07123456000000") as numeric strings
  const dayStart = Number(fs[2]);
  const dayEnd = Number(fe[2]);
  if (monthsDiff > 0) monthsDiff -= dayStart > dayEnd ? 1 : 0;
  else if (monthsDiff < 0) monthsDiff += dayStart < dayEnd ? 1 : 0;
  const ascending = ns(start) <= ns(end);
  const sign = absolute || ascending ? 1 : -1;
  monthsDiff = Math.abs(monthsDiff);
  if (!ascending) [start, end] = [end, start];
  const floorEnd = start.copy().addUnit('month', monthsDiff);
  if (ns(floorEnd) >= ns(end)) return sign * monthsDiff;
  const ceilEnd = start.copy().addUnit('month', monthsDiff + 1);
  const daysToFloor = floorEnd.diffInDays(end);
  const daysToCeil = end.diffInDays(ceilEnd);
  return sign * (monthsDiff + daysToFloor / (daysToCeil + daysToFloor));
};

P.diffInQuarters = function (date = null, absolute = false, utc = false) {
  return this.diffInMonths(date, absolute, utc) / 3;
};
P.diffInDecades = function (date = null, absolute = false, utc = false) {
  return this.diffInYears(date, absolute, utc) / 10;
};
P.diffInCenturies = function (date = null, absolute = false, utc = false) {
  return this.diffInYears(date, absolute, utc) / 100;
};
P.diffInMillennia = function (date = null, absolute = false, utc = false) {
  return this.diffInYears(date, absolute, utc) / 1000;
};

const DIFF_METHODS = new Set(['microseconds', 'milliseconds', 'seconds', 'minutes', 'hours', 'days', 'weeks', 'months', 'quarters', 'years', 'decades', 'centuries', 'millennia']);

P.diffInUnit = function (unit, date = null, absolute = false, utc = false) {
  const name = pluralUnit(unit instanceof Unit ? unit.value : unit.replace(/z+$/, ''));
  if (!DIFF_METHODS.has(name)) throw new UnknownUnitError(`Unknown unit '${name}'.`);
  const method = (this as unknown as Record<string, (d: D, a: boolean, u: boolean) => number>)[`diffIn${name[0]?.toUpperCase()}${name.slice(1)}`] as (d: D, a: boolean, u: boolean) => number;
  return method.call(this, date, absolute, utc);
};

P.secondsSinceMidnight = function () {
  return this.diffInSeconds(this.copy().startOfDay(), true);
};
P.secondsUntilEndOfDay = function () {
  return this.diffInSeconds(this.copy().endOfDay(), true);
};
