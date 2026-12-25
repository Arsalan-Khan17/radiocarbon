/**
 * Date arithmetic (Carbon Traits/Units.php; spec §5; TECHNICAL-DECISIONS D-07/D-08).
 *
 * addUnit() is a straight port: meta units (millennium/century/decade/quarter) are scaled, the
 * value goes through CarbonInterval::fromString("<abs> <unit>") and PHP DateTime::add() semantics
 * (timelib_add_wall: date part on wall clock with day overflow, time part on the instant).
 * NoOverflow → "last day of previous month" when the day changed; AnchorDay → setAnchorDay().
 */
import { CarbonBase } from '../CarbonBase.js';
import { InvalidArgumentError, InvalidIntervalError, UnitError, UnsupportedUnitError, InvalidFormatError } from '../../errors/index.js';
import { OverflowMode, Unit } from '../../enums/index.js';
import { getOverflowMode } from './units.js';
import { addWall, subWall, fromEpochNs, type WallInterval } from '../../core/wall.js';
import { fromStringFields, getNumberAsString, isoDurationFields, toWallInterval, type IntervalFields } from '../../core/intervalFields.js';
import { singularUnit } from '../../core/units/index.js';
import { T } from '../../engine/index.js';
import { CarbonInterval } from '../../interval/CarbonInterval.js';

type OverflowArg = OverflowMode | boolean | null | undefined;

/** Things accepted by add()/sub() as an interval. */
export type IntervalLike =
  | string
  | { years?: number; months?: number; weeks?: number; days?: number; hours?: number; minutes?: number; seconds?: number; milliseconds?: number; microseconds?: number; nanoseconds?: number }
  | { toWallInterval(): WallInterval };

declare module '../CarbonBase.js' {
  interface CarbonBase {
    addUnit(unit: Unit | string, value?: number, overflow?: OverflowArg, anchorDay?: number | null): this;
    subUnit(unit: Unit | string, value?: number, overflow?: OverflowArg, anchorDay?: number | null): this;
    addUTCUnit(unit: string, value?: number): this;
    subUTCUnit(unit: string, value?: number): this;
    add(unit: Unit | string | number | IntervalLike, value?: number | string | Unit, overflow?: OverflowArg, anchorDay?: number | null): this;
    sub(unit: Unit | string | number | IntervalLike, value?: number | string | Unit, overflow?: OverflowArg, anchorDay?: number | null): this;
    subtract(unit: Unit | string | number | IntervalLike, value?: number | string | Unit, overflow?: OverflowArg, anchorDay?: number | null): this;
    rawAdd(interval: IntervalLike): this;
    rawSub(interval: IntervalLike): this;
    plus(years?: number, months?: number, weeks?: number, days?: number, hours?: number, minutes?: number, seconds?: number, microseconds?: number, overflow?: OverflowArg, anchorDay?: number | null): this;
    minus(years?: number, months?: number, weeks?: number, days?: number, hours?: number, minutes?: number, seconds?: number, microseconds?: number, overflow?: OverflowArg, anchorDay?: number | null): this;
  }
}

const P = CarbonBase.prototype;

const META_UNITS: Record<string, [number, string]> = {
  millennium: [1000, 'year'],
  century: [100, 'year'],
  decade: [10, 'year'],
  quarter: [3, 'month'],
};

/** Converts an interval-like value into DateInterval wall fields. */
export function toInterval(value: IntervalLike): WallInterval {
  if (typeof value === 'string') {
    const iso = isoDurationFields(value);
    if (iso) return toWallInterval(iso.fields, iso.invert);
    return intervalFromCarbonString(value);
  }
  if (typeof (value as { toWallInterval?: unknown }).toWallInterval === 'function') {
    return (value as { toWallInterval(): WallInterval }).toWallInterval();
  }
  const Tp = T();
  if (value instanceof Tp.Duration) {
    const d = value as InstanceType<typeof Tp.Duration>;
    const sign = d.sign < 0;
    const abs = d.abs();
    return {
      y: abs.years, m: abs.months, d: abs.weeks * 7 + abs.days, h: abs.hours, i: abs.minutes, s: abs.seconds,
      f: abs.milliseconds * 1000 + abs.microseconds + Math.floor(abs.nanoseconds / 1000), invert: sign,
    };
  }
  const o = value as Record<string, number | undefined>;
  return {
    y: o.years ?? 0, m: o.months ?? 0, d: (o.weeks ?? 0) * 7 + (o.days ?? 0), h: o.hours ?? 0, i: o.minutes ?? 0,
    s: o.seconds ?? 0, f: (o.milliseconds ?? 0) * 1000 + (o.microseconds ?? 0) + Math.floor((o.nanoseconds ?? 0) / 1000), invert: false,
  };
}

/** Carbon short-string interval ("3 days 4 hours"); a leading "-" in a part keeps its sign per field. */
function intervalFromCarbonString(value: string): WallInterval {
  const fields = fromStringFields(value);
  const negative = Object.values(fields).some((v) => v < 0);
  if (!negative) return toWallInterval(fields, false);
  // Mixed signs: PHP DateInterval stores signed fields; apply as-is with invert=false.
  return toWallInterval(fields, false);
}

/** PHP DateTime::add(DateInterval). */
function rawAdd(self: CarbonBase, iv: WallInterval): CarbonBase {
  return self._commit(addWall(self._z, iv, self._tz));
}

/** PHP DateTime::sub(DateInterval). */
function rawSub(self: CarbonBase, iv: WallInterval): CarbonBase {
  return self._commit(subWall(self._z, iv, self._tz));
}

function rawAddUnit(self: CarbonBase, unit: string, value: number): CarbonBase {
  let fields: IntervalFields;
  try {
    fields = fromStringFields(`${getNumberAsString(Math.abs(value))} ${unit}`);
  } catch (e) {
    if (!(e instanceof InvalidIntervalError)) throw e;
    try {
      return self.modify(`${getNumberAsString(value)} ${unit}`);
    } catch (inner) {
      if (inner instanceof InvalidFormatError) throw new UnsupportedUnitError(`Unsupported unit '${unit}'`, { cause: e });
      throw inner;
    }
  }
  return rawAdd(self, toWallInterval(fields, value < 0));
}

P.addUnit = function (unitInput, value = 1, overflow = null, anchorDay = null) {
  const unitName = Unit.toName(unitInput);
  let mode = getOverflowMode(overflow, anchorDay);
  let date: CarbonBase = this;
  let v = Number(value);
  if (!Number.isFinite(v) || v === 0) {
    return date.isMutable() ? date as never : date.copy() as never;
  }
  let unit = singularUnit(unitName);
  const meta = META_UNITS[unit];
  if (meta) {
    v *= meta[0];
    unit = meta[1];
  }
  let anchor = anchorDay;
  if (mode === OverflowMode.AnchorDay) {
    anchor ??= date._z.day;
    mode = OverflowMode.NoOverflow;
  }
  let timeString: string | null = null;
  let canOverflowDay: number | null = null;
  if (unit === 'weekday') {
    const abs = Math.abs(v);
    const sign = v < 0 ? -1 : 1;
    const intAbs = Math.trunc(abs);
    const remaining = abs - intAbs;
    if (remaining !== 0) {
      if (intAbs !== 0) date = date.addUnit(unit, sign * intAbs);
      date = date.addUnit('day', sign * remaining);
      while ((date as unknown as { isWeekend(): boolean }).isWeekend()) date = date.addUnit('day', sign);
      return date as never;
    }
    const weekendDays = this._fac().getWeekendDays();
    if (!(weekendDays.length === 2 && weekendDays[0] === 6 && weekendDays[1] === 0)) {
      const unique = [...new Set(weekendDays)];
      const weekDaysCount = 7 - Math.min(6, unique.length);
      const weeks = Math.floor(abs / weekDaysCount);
      for (let diff = abs % weekDaysCount; diff; diff--) {
        date = date.addUnit('day', sign);
        while (weekendDays.includes((date as unknown as { dayOfWeek(): number }).dayOfWeek())) date = date.addUnit('day', sign);
      }
      v = weeks * sign;
      unit = 'week';
    }
    timeString = date.rawFormat('H:i:s');
  } else if ((unit === 'month' || unit === 'year') && (mode === OverflowMode.NoOverflow || (mode === null && !this._overflow(unit)))) {
    canOverflowDay = date._z.day;
  }
  if (unit === 'milli' || unit === 'millisecond') {
    unit = 'microsecond';
    v *= 1000;
  }
  try {
    date = rawAddUnit(date, unit, v);
    if (timeString !== null) {
      date = date.setTimeFromTimeString(timeString);
    } else if (canOverflowDay !== null && canOverflowDay !== date._z.day) {
      date = date.modify('last day of previous month');
    }
    if (anchor !== null && anchor !== undefined) {
      date = date.setAnchorDay(anchor);
    }
  } catch (e) {
    if (e instanceof UnsupportedUnitError || e instanceof InvalidFormatError) {
      throw new UnitError(`Unable to add unit ${JSON.stringify([unitName, value])}`, { cause: e });
    }
    throw e;
  }
  return date as never;
};

P.subUnit = function (unit, value = 1, overflow = null, anchorDay = null) {
  return this.addUnit(unit, -value, overflow, anchorDay);
};

P.addUTCUnit = function (unit, value = 1) {
  let v = value ?? 0;
  const SECOND_FACTORS: Record<string, number> = {
    second: 1,
    minute: 60,
    hour: 3600,
    day: 86400,
    week: 7 * 86400,
    month: 30 * 86400,
    quarter: 3 * 30 * 86400,
    year: 365 * 86400,
    decade: 10 * 365 * 86400,
    century: 100 * 365 * 86400,
    millennium: 1000 * 365 * 86400,
  };
  switch (unit) {
    case 'micro':
    case 'microsecond': {
      // Literal port: Carbon builds "@<ts>.<µs>" and re-parses it. Fractional µs therefore throw
      // (DateMalformedStringException in PHP) and negative timestamps apply the fraction
      // backwards (timelib "@-N.f" semantics) — both reproduced on purpose.
      const diff = (this._z.millisecond * 1000 + this._z.microsecond) + v;
      let time = this.getTimestamp();
      const seconds = Math.floor(diff / 1_000_000);
      time += seconds;
      const rest = diff - seconds * 1_000_000;
      const restStr = Number.isInteger(rest) ? String(rest) : String(rest);
      const microtime = restStr.padStart(6, '0');
      const tz = this._tz;
      return this.setTimezone('UTC').modify(`@${time}.${microtime}`).setTimezone(tz);
    }
    case 'milli':
    case 'millisecond':
      return this.addUTCUnit('microsecond', v * 1000);
    default: {
      const factor = SECOND_FACTORS[unit];
      if (factor === undefined) {
        if (this._strict()) throw new UnitError(`Invalid unit for real timestamp add/sub: '${unit}'`);
        return this;
      }
      v *= factor;
    }
  }
  const seconds = Math.trunc(v);
  const microseconds = Math.round((Math.abs(v) - Math.abs(seconds)) * (v < 0 ? -1 : 1) * 1_000_000);
  // Carbon: setTimestamp(int) → microseconds reset to 0 (measured: addUTCSeconds drops µs)
  const date = this.setTimestamp(this.getTimestamp() + seconds);
  return microseconds ? date.addUTCUnit('microsecond', microseconds) : date;
};

P.subUTCUnit = function (unit, value = 1) {
  return this.addUTCUnit(unit, -value);
};

function addOrSub(self: CarbonBase, sign: 1 | -1, args: unknown[]): CarbonBase {
  let [unit, value = 1, overflow = null, anchorDay = null] = args as [unknown, unknown, OverflowArg, number | null];
  unit = Unit.toNameIfUnit(unit);
  value = Unit.toNameIfUnit(value);
  // Carbon: a lone string goes through CarbonInterval::make($unit, [], true) ("day" → 1 day), and the
  // interval is then applied as a converter (below)
  if (typeof unit === 'string' && args.length === 1) {
    const made = CarbonInterval.make(unit, null, true);
    if (made === null) {
      const iv = toInterval(unit);
      return sign === 1 ? rawAdd(self, iv) : rawSub(self, iv);
    }
    unit = made;
  }
  // Carbon: a CarbonConverterInterface (CarbonInterval) is applied `value` times through convertDate()
  if (unit instanceof CarbonInterval) {
    const interval = unit;
    unit = (d: CarbonBase, inverted: boolean) => interval.convertDate(d, inverted);
  }
  if (unit !== null && typeof unit === 'object') {
    const iv = toInterval(unit as IntervalLike);
    return sign === 1 ? rawAdd(self, iv) : rawSub(self, iv);
  }
  if (typeof unit === 'function') {
    const n = Number(value);
    if (!Number.isInteger(n)) throw new InvalidArgumentError('Interval objects cannot be multiplied by a non-integer value.');
    const inverted = n < 0;
    let result: CarbonBase = self.copy();
    for (let i = Math.abs(n); i > 0; i--) {
      result = (self as unknown as { _resolveCarbon(d: unknown): CarbonBase })._resolveCarbon((unit as (d: CarbonBase, inv: boolean) => unknown)(result, sign === 1 ? inverted : !inverted));
    }
    return self._commit(result._z, result._tz);
  }
  if (typeof unit === 'number' || (typeof unit === 'string' && /^\s*[+-]?\d+(\.\d+)?\s*$/.test(unit))) {
    [value, unit] = [unit, value];
  }
  const v = Number(value);
  return self.addUnit(String(unit), sign * v, overflow, anchorDay);
}

P.add = function (this: CarbonBase, ...args: unknown[]) {
  return addOrSub(this, 1, args) as never;
} as CarbonBase['add'];

P.sub = function (this: CarbonBase, ...args: unknown[]) {
  return addOrSub(this, -1, args) as never;
} as CarbonBase['sub'];

P.subtract = function (this: CarbonBase, ...args: unknown[]) {
  return addOrSub(this, -1, args) as never;
} as CarbonBase['subtract'];

P.rawAdd = function (interval) {
  return rawAdd(this, toInterval(interval)) as never;
};

P.rawSub = function (interval) {
  return rawSub(this, toInterval(interval)) as never;
};

function plusMinus(self: CarbonBase, sign: 1 | -1, a: number[], overflow: OverflowArg, anchorDay: number | null | undefined): CarbonBase {
  const [years = 0, months = 0, weeks = 0, days = 0, hours = 0, minutes = 0, seconds = 0, microseconds = 0] = a;
  const r = self.addUnit('year', sign * years, overflow, anchorDay).addUnit('month', sign * months, overflow, anchorDay);
  const text = `${weeks} weeks ${days} days ${hours} hours ${minutes} minutes ${seconds} seconds ${microseconds} microseconds`;
  return sign === 1 ? r.add(text) : r.sub(text);
}

P.plus = function (years = 0, months = 0, weeks = 0, days = 0, hours = 0, minutes = 0, seconds = 0, microseconds = 0, overflow = null, anchorDay = null) {
  return plusMinus(this, 1, [years, months, weeks, days, hours, minutes, seconds, microseconds], overflow, anchorDay) as never;
};

P.minus = function (years = 0, months = 0, weeks = 0, days = 0, hours = 0, minutes = 0, seconds = 0, microseconds = 0, overflow = null, anchorDay = null) {
  return plusMinus(this, -1, [years, months, weeks, days, hours, minutes, seconds, microseconds], overflow, anchorDay) as never;
};
