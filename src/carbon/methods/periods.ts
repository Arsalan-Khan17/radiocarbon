/**
 * Date ↔ period integration (Carbon Traits/Converter.php toPeriod()/range(), Traits/Date.php
 * callPeriodMethod (*Until), Traits/Difference.php diffFiltered family) and
 * CarbonInterval::toPeriod()/stepBy().
 */
import { CarbonBase } from '../CarbonBase.js';
import { CarbonInterval } from '../../interval/CarbonInterval.js';
import { CarbonPeriod, CarbonPeriodImmutable } from '../../period/CarbonPeriod.js';
import { pluralUnit } from '../../core/units/index.js';
import { UNTIL } from '../../generated/magic.js';
import { registry } from '../registry.js';
import { InvalidFormatError } from '../../errors/index.js';
import { Unit } from '../../enums/index.js';

type D = unknown;
type Filter = (date: CarbonBase, key: number, period: CarbonPeriod) => unknown;

declare module '../CarbonBase.js' {
  interface CarbonBase {
    toPeriod(end?: D | number | null, interval?: unknown, unit?: string | null): CarbonPeriod;
    range(end?: D | number | null, interval?: unknown, unit?: string | null): CarbonPeriod;
    diffFiltered(interval: CarbonInterval, callback: Filter, date?: D, absolute?: boolean): number;
    diffInDaysFiltered(callback: Filter, date?: D, absolute?: boolean): number;
    diffInHoursFiltered(callback: Filter, date?: D, absolute?: boolean): number;
    diffInWeekdays(date?: D, absolute?: boolean): number;
    diffInWeekendDays(date?: D, absolute?: boolean): number;
  }
}

const P = CarbonBase.prototype;

P.toPeriod = function (end = null, interval = null, unit = null) {
  let iv: unknown = interval;
  if (unit) iv = CarbonInterval.make(`${String(interval)} ${pluralUnit(unit)}`);
  const isDefault = !iv;
  iv ??= CarbonInterval.day();
  const cls = this.isMutable() ? CarbonPeriod : CarbonPeriodImmutable;
  let e: unknown = end;
  if (typeof e === 'string' && /^\d+$/.test(e)) e = Number(e);
  e ??= 1;
  if (typeof e !== 'number' || !Number.isInteger(e)) e = this._resolveCarbon(e);
  return new cls({ raw: [this, CarbonInterval.make(iv), e], dateClass: this.constructor, isDefaultInterval: isDefault });
};

P.range = function (end = null, interval = null, unit = null) {
  return this.toPeriod(end, interval, unit);
};

P.diffFiltered = function (interval, callback, date = null, absolute = false) {
  let start: CarbonBase = this;
  let end = this._resolveCarbon(date);
  let inverse = false;
  if (end._z.epochNanoseconds < start._z.epochNanoseconds) {
    [start, end] = [end, this];
    inverse = true;
  }
  const options = CarbonPeriod.EXCLUDE_END_DATE | (this.isMutable() ? 0 : CarbonPeriod.IMMUTABLE);
  const diff = (interval.toPeriod(start, end, options) as CarbonPeriod).filter(callback).count();
  return inverse && !absolute ? -diff : diff;
};

P.diffInDaysFiltered = function (callback, date = null, absolute = false) {
  return this.diffFiltered(CarbonInterval.day(), callback, date, absolute);
};

P.diffInHoursFiltered = function (callback, date = null, absolute = false) {
  return this.diffFiltered(CarbonInterval.hour(), callback, date, absolute);
};

P.diffInWeekdays = function (date = null, absolute = false) {
  return this.diffInDaysFiltered((d) => d.isWeekday(), this._resolveCarbon(date).copy().modify(this.format('H:i:s.u')), absolute);
};

P.diffInWeekendDays = function (date = null, absolute = false) {
  return this.diffInDaysFiltered((d) => d.isWeekend(), this._resolveCarbon(date).copy().modify(this.format('H:i:s.u')), absolute);
};

// *Until (callPeriodMethod): range(endDate = this, factor = 1, unit)
const proto = P as unknown as Record<string, (...a: unknown[]) => unknown>;
for (const [name, unit] of UNTIL) {
  if (Object.prototype.hasOwnProperty.call(proto, name)) continue;
  Object.defineProperty(proto, name, {
    value: function (this: CarbonBase, endDate: unknown = this, factor: unknown = 1) {
      return this.range(endDate, factor, unit);
    },
    writable: true,
    configurable: true,
  });
}

// CarbonInterval::toPeriod() / stepBy()
const IntervalStatics = CarbonInterval as unknown as Record<string, unknown>;
IntervalStatics._toPeriod = (interval: CarbonInterval, params: unknown[]) => {
  const p = [...params];
  if (interval._tzSetting) p.unshift(interval._tzSetting);
  const cls = p[0] instanceof CarbonBase && p[0].isMutable() ? CarbonPeriod : CarbonPeriodImmutable;
  if (interval.getStep()) {
    const dates = p.filter((x): x is CarbonBase => x instanceof CarbonBase);
    if (dates.length >= 2 && (dates[0] as CarbonBase)._z.epochNanoseconds > (dates[1] as CarbonBase)._z.epochNanoseconds) interval.invert();
  }
  return cls.create(interval, ...p);
};
IntervalStatics._stepBy = (interval: CarbonInterval, step: unknown, unit: Unit | string | null) => {
  const C = registry.CarbonImmutable as { make(v: string): CarbonBase };
  const start = interval.start() ?? C.make('now');
  const end = interval.end() ?? start.copy().add(interval);
  let s: CarbonInterval | null;
  try {
    s = CarbonInterval.make(step, unit);
  } catch (e) {
    if (unit || (typeof step === 'string' ? /(\s|\d)/.test(step) : !(step instanceof Unit))) throw e;
    s = CarbonInterval.make(1, step as string);
  }
  if (s === null) throw new InvalidFormatError(`Could not create interval from: ${String(step)}`);
  const cls = start.isMutable() ? CarbonPeriod : CarbonPeriodImmutable;
  return cls.create(s, start, end);
};
