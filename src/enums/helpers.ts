/**
 * Enum helpers that need the date/interval classes (Carbon WeekDay.php, Month.php, Unit.php).
 * Locale-aware variants (fromName with a locale, Unit::singular($locale), WeekDay::locale())
 * arrive with the translator in Milestone 4; the locale-free forms are complete.
 */
import { Month, Unit, WeekDay } from './index.js';
import { registry } from '../carbon/registry.js';
import type { CarbonBase } from '../carbon/CarbonBase.js';
import { CarbonInterval } from '../interval/CarbonInterval.js';
import { pluralUnit } from '../core/units/index.js';

type Imm = { parse(s: string): CarbonBase; create(y: number, m: number): CarbonBase; new (t: string): CarbonBase };
const Immutable = () => registry.CarbonImmutable as Imm;

declare module './index.js' {
  interface WeekDay {
    /** The next occurrence of this weekday (today counts), from `now` or the current time. */
    next(now?: CarbonBase | null): CarbonBase;
  }
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace WeekDay {
    /** English day name → WeekDay (locale-aware form arrives in Milestone 4). */
    function fromName(name: string): WeekDay;
  }
  interface Month {
    /** First day of this month in the year of `now` (or the given year number). */
    ofTheYear(now?: CarbonBase | number | null): CarbonBase;
  }
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Month {
    /** English month name → Month (locale-aware form arrives in Milestone 4). */
    function fromName(name: string): Month;
  }
  interface Unit {
    singular(): string;
    plural(): string;
    interval(value?: number): CarbonInterval;
    toPeriod(...params: unknown[]): unknown;
    stepBy(interval: unknown, unit?: Unit | string | null): unknown;
  }
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Unit {
    function fromName(name: string): Unit;
  }
}

WeekDay.prototype.next = function (now = null) {
  return now ? now.modify(this.name) : new (Immutable())(this.name);
};
(WeekDay as unknown as { fromName(n: string): WeekDay }).fromName = (name: string) => WeekDay.from(Immutable().parse(name).dayOfWeek());

Month.prototype.ofTheYear = function (now = null) {
  if (typeof now === 'number') return Immutable().create(now, this.value);
  const modifier = `${this.name} 1st`;
  return now ? now.modify(modifier) : new (Immutable())(modifier);
};
(Month as unknown as { fromName(n: string): Month }).fromName = (name: string) => Month.from(Immutable().parse(`${name} 1`).month());

Unit.prototype.singular = function () {
  return this.value;
};
Unit.prototype.plural = function () {
  return pluralUnit(this.value);
};
Unit.prototype.interval = function (value = 1) {
  return CarbonInterval.fromString(`${value} ${this.name}`);
};
Unit.prototype.toPeriod = function (...params) {
  return this.interval().toPeriod(...params);
};
Unit.prototype.stepBy = function (interval, unit = null) {
  return this.interval().stepBy(interval, unit);
};
(Unit as unknown as { fromName(n: string): Unit }).fromName = (name: string) => Unit.from((name.toLowerCase().replace(/s+$/, '') === 'centurie' ? 'century' : name.toLowerCase().replace(/s+$/, '')) as never);
