/**
 * Rounding (Carbon Traits/Rounding.php + IntervalRounding::roundWith), ported line by line.
 * PHP round() rounds half away from zero (JS Math.round does not) — reproduced by phpRound().
 */
import { CarbonBase } from '../CarbonBase.js';
import { InvalidIntervalError, UnknownUnitError } from '../../errors/index.js';
import { singularUnit } from '../../core/units/index.js';
import { daysInMonth } from '../../core/calendar.js';
import type { WeekDay } from '../../enums/index.js';

type RoundFn = 'round' | 'floor' | 'ceil' | ((n: number) => number);

declare module '../CarbonBase.js' {
  interface CarbonBase {
    roundUnit(unit: string, precision?: number, fn?: RoundFn): this;
    floorUnit(unit: string, precision?: number): this;
    ceilUnit(unit: string, precision?: number): this;
    round(precision?: number | string, fn?: RoundFn): this;
    floor(precision?: number | string): this;
    ceil(precision?: number | string): this;
    roundWeek(weekStartsAt?: WeekDay | number | null): this;
    floorWeek(weekStartsAt?: WeekDay | number | null): this;
    ceilWeek(weekStartsAt?: WeekDay | number | null): this;
    addWeek(value?: number): this;
  }
}

/** PHP round(): half away from zero. */
export function phpRound(n: number): number {
  return n < 0 ? -Math.round(-n) : Math.round(n);
}

function applyFn(fn: RoundFn, n: number): number {
  if (typeof fn === 'function') return fn(n);
  if (fn === 'floor') return Math.floor(n);
  if (fn === 'ceil') return Math.ceil(n);
  return phpRound(n);
}

const P = CarbonBase.prototype;

const META: Record<string, [number, string]> = {
  millennium: [1000, 'year'],
  century: [100, 'year'],
  decade: [10, 'year'],
  quarter: [3, 'month'],
  millisecond: [1000, 'microsecond'],
};
const PER_NEXT: Record<string, [number, string]> = {
  microsecond: [1_000_000, 'second'],
  second: [60, 'minute'],
  minute: [60, 'hour'],
  hour: [24, 'day'],
  month: [12, 'year'],
};

function unitValue(d: CarbonBase, unit: string): number {
  switch (unit) {
    case 'year': return d._z.year;
    case 'month': return d._z.month;
    case 'day': return d._z.day;
    case 'hour': return d._z.hour;
    case 'minute': return d._z.minute;
    case 'second': return d._z.second;
    case 'microsecond': return d.getMicrosecond();
    default: throw new UnknownUnitError(`Unknown unit '${unit}'.`);
  }
}

P.roundUnit = function (unitInput, precisionInput = 1, fn = 'round') {
  let normalizedUnit = singularUnit(unitInput);
  let precision = precisionInput;
  const ranges: Array<[string, number, number]> = [
    ['year', 1, 9999],
    ['month', 1, 12],
    ['day', 1, daysInMonth(this._z.year, this._z.month)],
    ['hour', 0, 23],
    ['minute', 0, 59],
    ['second', 0, 59],
    ['microsecond', 0, 999999],
  ];
  let factor = 1;
  if (normalizedUnit === 'week') {
    normalizedUnit = 'day';
    precision *= 7;
  }
  const meta = META[normalizedUnit];
  if (meta) [factor, normalizedUnit] = meta;
  precision *= factor;
  while (PER_NEXT[normalizedUnit]) {
    const [span, next] = PER_NEXT[normalizedUnit] as [number, string];
    if (precision < span) break;
    precision /= span;
    normalizedUnit = next;
  }
  if (!ranges.some(([u]) => u === normalizedUnit)) throw new UnknownUnitError(`Unknown unit '${unitInput}'.`);

  let found = false;
  let fraction = 0;
  let args: [number, number] | null = null;
  let initialValue = 0;
  let sign = this._z.year < 0 ? -1 : 1;
  const changes: Array<[string, number]> = [];
  let minimumInc: number | null = null;
  for (const [unit, minimum, maximum] of ranges) {
    if (normalizedUnit === unit) {
      args = [unitValue(this, unit), minimum];
      initialValue = unitValue(this, unit);
      fraction = precision - Math.floor(precision);
      found = true;
      continue;
    }
    if (found && args) {
      const delta = maximum + 1 - minimum;
      sign /= delta;
      fraction *= delta;
      let inc = (unitValue(this, unit) - minimum) * sign;
      if (inc !== 0) {
        minimumInc ??= args[0] / 2 ** 52;
        if (Math.abs(inc) < minimumInc) inc = minimumInc * (inc < 0 ? -1 : 1);
        if (fn !== 'floor' || Math.abs(args[0] + inc - initialValue) >= precision) args[0] += inc;
      }
      let change = phpRound(minimum + (fraction ? fraction * applyFn(fn, (unitValue(this, unit) - minimum) / fraction) : 0));
      while (change >= delta) change -= delta;
      changes.push([unit, change]);
      fraction -= Math.floor(fraction);
    }
  }
  const [value, minimum] = args as [number, number];
  const normalizedValue = Math.floor(applyFn(fn, (value - minimum) / precision) * precision + minimum);
  let result: CarbonBase = this;
  for (const [unit, v] of changes) {
    result = result.setUnit(unit, v);
  }
  return result.setUnit(normalizedUnit, normalizedValue) as never;
};

P.floorUnit = function (unit, precision = 1) {
  return this.roundUnit(unit, precision, 'floor');
};
P.ceilUnit = function (unit, precision = 1) {
  return this.roundUnit(unit, precision, 'ceil');
};

function roundWith(self: CarbonBase, precisionInput: number | string, fn: RoundFn): CarbonBase {
  let unit = 'second';
  let precision: number;
  if (typeof precisionInput === 'string') {
    const m = /^\s*(\d+)?\s*(\w+)(\W.*)?$/.exec(precisionInput);
    if (!m) throw new InvalidIntervalError(`Invalid rounding interval: ${precisionInput}`);
    if ((m[3] ?? '').trim() !== '') throw new InvalidIntervalError('Rounding is only possible with single unit intervals.');
    precision = Number(m[1] || 1);
    unit = m[2] as string;
  } else {
    precision = precisionInput;
  }
  return self.roundUnit(unit, precision, fn);
}

P.round = function (precision = 1, fn = 'round') {
  return roundWith(this, precision, fn) as never;
};
P.floor = function (precision = 1) {
  return roundWith(this, precision, 'floor') as never;
};
P.ceil = function (precision = 1) {
  return roundWith(this, precision, 'ceil') as never;
};

P.floorWeek = function (weekStartsAt = null) {
  return this.startOfWeek(weekStartsAt);
};
P.ceilWeek = function (weekStartsAt = null) {
  const startOfWeek = this.copy().startOfWeek(weekStartsAt);
  if (startOfWeek._z.epochNanoseconds !== this._z.epochNanoseconds) {
    return this.isMutable() ? this.startOfWeek(weekStartsAt).addUnit('week', 1) : startOfWeek.addUnit('week', 1);
  }
  return this.isMutable() ? this : this.avoidMutation();
};
P.roundWeek = function (weekStartsAt = null) {
  const floor = this.copy().floorWeek(weekStartsAt);
  const ceil = this.copy().ceilWeek(weekStartsAt);
  const d1 = Math.abs(this.diffInMicroseconds(floor));
  const d2 = Math.abs(this.diffInMicroseconds(ceil));
  const chosen = d1 < d2 ? floor : ceil;
  return this._commit(chosen._z, chosen._tz);
};
