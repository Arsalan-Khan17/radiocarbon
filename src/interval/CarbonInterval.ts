/**
 * CarbonInterval (spec §3.3, §13; Carbon 3.16.1 CarbonInterval.php, Traits/IntervalStep.php).
 *
 * Mutable, like Carbon's (measured: add()/times()/hours(5) return the same object).
 * State mirrors PHP DateInterval: y m d h i s (integers, may be negative), f (fraction of a second),
 * invert (0|1) and days (total days when created by diff(), otherwise false).
 *
 * D-04: Carbon magic properties are methods: `years()`, `weeks()`, `dayz()`, `totalHours()`…
 * The native DateInterval fields keep their PHP names as properties (y, m, d, h, i, s, f), except
 * $invert → `inverted` (invert() is a Carbon method);
 * DateInterval::$days is exposed as the `daysTotal` property because `days()` is a method.
 */
import { pinClassName } from '../core/classNames.js';
import { CarbonBase } from '../carbon/CarbonBase.js';
import { assertMacroName, bindMacroContext, installShim, mixinMacros, type MacroFunction } from '../macros/core.js';
import { registry } from '../carbon/registry.js';
import { currentClock } from '../context/clock.js';
import {
  BadFluentConstructorError, BadFluentSetterError, BadMethodCallError, DateMalformedIntervalStringError, InvalidArgumentError, InvalidCastError, InvalidFormatError,
  InvalidIntervalError, OutOfRangeError, ParseError, RuntimeError, UnitNotConfiguredError, UnknownGetterError,
  UnknownSetterError, UnknownUnitError, UnsupportedOperationError,
} from '../errors/index.js';
import { Unit } from '../enums/index.js';
import { CONSTANTS, singularUnit, pluralUnit } from '../core/units/index.js';
import { fromStringFields } from '../core/intervalFields.js';
import { timelibDiff } from '../core/timelibDiff.js';
import type { WallInterval } from '../core/wall.js';
import { scan } from '../parsing/timelib/scanner.js';
import { phpRound } from '../carbon/methods/rounding.js';
import type { LocalSettings, Settings } from '../context/settings.js';
import { EMPTY_LOCAL } from '../context/settings.js';
import { CarbonTimeZone, type TimeZoneInput } from '../timezone/CarbonTimeZone.js';
import { T, type Temporal } from '../engine/index.js';

/** A step closure (Carbon: interval built from a Closure, e.g. monthNoOverflow()). */
export type IntervalStepFn = (date: CarbonBase, negated: boolean) => unknown;
export type CascadeFactors = Record<string, [number, string]>;
export type IntervalInputLike = CarbonInterval | Temporal.Duration | string | IntervalStepFn;

const DEFAULT_CASCADE: CascadeFactors = {
  milliseconds: [1000, 'microseconds'],
  seconds: [1000, 'milliseconds'],
  minutes: [60, 'seconds'],
  hours: [60, 'minutes'],
  dayz: [24, 'hours'],
  weeks: [7, 'dayz'],
  months: [4, 'weeks'],
  years: [12, 'months'],
};

let cascadeFactors: CascadeFactors | null = null;
let flipCascade: Record<string, [string, number]> | null = null;
let floatSettersEnabled = false;
const macros: Record<string, MacroFunction | null> = {};

/** Carbon standardizeUnit(): rtrim 'sz' + 's', days → dayz. */
function standardizeUnit(unit: string): string {
  const u = `${unit.replace(/[sz]+$/, '')}s`;
  return u === 'days' ? 'dayz' : u;
}

function flipFactors(): Record<string, [string, number]> {
  if (!flipCascade) {
    flipCascade = {};
    for (const [to, [factor, from]] of Object.entries(CarbonInterval.getCascadeFactors())) {
      flipCascade[standardizeUnit(from)] = [standardizeUnit(to), factor];
    }
  }
  return flipCascade;
}

/** Carbon getFractionForMicroseconds(). */
function fractionForMicroseconds(micro: number): number {
  const fraction = micro / 1_000_000;
  const magnitude = Math.abs(micro);
  if (Math.abs(fraction * 1_000_000) < magnitude && Math.floor(magnitude) === magnitude) {
    const midpoint = (magnitude + 0.5) / 1_000_000;
    if (Math.floor(midpoint * 1_000_000) === magnitude) return fraction < 0 ? -midpoint : midpoint;
  }
  return fraction;
}

// PHP_INT_MAX as PHP compares it with a float (int → float): exactly 2^63
const MAX_INT = 2 ** 63;
function assertSafeForInteger(name: string, value: number): void {
  if (value && !Number.isInteger(value) && (value >= MAX_INT || value <= -MAX_INT)) {
    throw new OutOfRangeError(`${name} must be between ${-MAX_INT} and ${MAX_INT}, ${value} given`);
  }
}

const fmod = (a: number, b: number) => a % b;

export class CarbonInterval {
  // --- PHP DateInterval fields ---------------------------------------------------------------
  y = 0;
  m = 0;
  d = 0;
  h = 0;
  i = 0;
  s = 0;
  f = 0;
  /** PHP DateInterval::$invert (named `inverted` because invert() is a Carbon method). */
  inverted: 0 | 1 = 0;
  /** PHP DateInterval::$days: total days when created by a diff, false otherwise. */
  daysTotal: number | false = false;

  /** @internal */ _step: IntervalStepFn | null = null;
  /** @internal Carbon LocalFactory: the factory active when this object was created. */
  _clock: unknown = currentClock();
  /** @internal */ _start: CarbonBase | null = null;
  /** @internal */ _end: CarbonBase | null = null;
  /** @internal */ _absolute = false;
  /** @internal */ _initial: unknown[] | null = null;
  /** @internal */ _original: unknown = null;
  /** @internal */ _tzSetting: TimeZoneInput | null = null;
  /** @internal */ _local: LocalSettings = EMPTY_LOCAL;

  static readonly NO_LIMIT = -1;
  static readonly POSITIVE = 1;
  static readonly NEGATIVE = -1;
  static readonly PERIOD_PREFIX = 'P';
  static readonly PERIOD_YEARS = 'Y';
  static readonly PERIOD_MONTHS = 'M';
  static readonly PERIOD_DAYS = 'D';
  static readonly PERIOD_TIME_PREFIX = 'T';
  static readonly PERIOD_HOURS = 'H';
  static readonly PERIOD_MINUTES = 'M';
  static readonly PERIOD_SECONDS = 'S';

  constructor(
    years: number | string | IntervalInputLike | null = null,
    months: number | null = null,
    weeks: number | null = null,
    days: number | null = null,
    hours: number | null = null,
    minutes: number | null = null,
    seconds: number | null = null,
    microseconds: number | null = null,
    inverted = false,
  ) {
    this._original = arguments.length === 1 ? years : [...arguments];
    let y: unknown = years;
    if (typeof y === 'function') {
      this._step = y as IntervalStepFn;
      y = null;
    }
    if (y instanceof CarbonInterval) {
      this._copyFieldsFrom(y);
      return;
    }
    if (y !== null && typeof y === 'object' && y instanceof T().Duration) {
      const dur = y as Temporal.Duration;
      inverted = inverted !== (dur.sign < 0);
      const abs = dur.abs();
      const totalSeconds = abs.days * 86400 + abs.hours * 3600 + abs.minutes * 60 + abs.seconds;
      hours = Math.floor(totalSeconds / 3600);
      minutes = Math.floor((totalSeconds % 3600) / 60);
      seconds = totalSeconds % 60;
      microseconds = abs.milliseconds * 1000 + abs.microseconds;
      y = 0; months = 0; weeks = 0; days = 0;
    }
    const isStringSpec = typeof y === 'string' && !/^[\d.]/.test(y);
    if (!isStringSpec || Number(y)) {
      // numeric constructor: PHP builds a spec from the positive integer parts (DateInterval)
      const vals = { years: Number(y ?? 0), months: Number(months ?? 0), weeks: Number(weeks ?? 0), days: Number(days ?? 0), hours: Number(hours ?? 0), minutes: Number(minutes ?? 0), seconds: Number(seconds ?? 0) };
      const pos = (v: number) => (v > 0 ? v : 0);
      const allInt = Object.values(vals).every((v) => Number.isInteger(pos(v)));
      if (allInt) {
        this.y = pos(vals.years);
        this.m = pos(vals.months);
        this.d = pos(vals.weeks) * CarbonInterval.getDaysPerWeek() + pos(vals.days);
        this.h = pos(vals.hours);
        this.i = pos(vals.minutes);
        this.s = pos(vals.seconds);
      } else {
        this._initFromFloats(pos(vals.years), pos(vals.months), pos(vals.weeks), pos(vals.days), pos(vals.hours), pos(vals.minutes), pos(vals.seconds), 0);
      }
      if (inverted) this.inverted = 1;
    } else {
      let spec = y as string;
      if (spec.startsWith('-')) {
        inverted = !inverted;
        spec = spec.slice(1);
      }
      this._initFromSpec(spec);
      if (inverted) this.inverted = 1;
    }
    if (microseconds !== null && microseconds !== undefined) this.f = fractionForMicroseconds(microseconds);
    const named: Array<[string, unknown]> = [['years', y], ['months', months], ['weeks', weeks], ['days', days], ['hours', hours], ['minutes', minutes], ['seconds', seconds]];
    for (const [unit, value] of named) {
      if ((typeof value === 'number' || (typeof value === 'string' && /^[\d.-]+$/.test(value))) && Number(value) < 0) {
        this.set(unit, Number(value));
      }
    }
  }

  /** @internal PHP spec string (DateInterval ctor + Carbon's fallback for decimals/signs). */
  private _initFromSpec(spec: string): void {
    const strict = /^P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(spec);
    if (strict && spec !== 'P' && !spec.endsWith('T')) {
      const n = (x: string | undefined) => (x === undefined ? 0 : Number(x));
      this.y = n(strict[1]);
      this.m = n(strict[2]);
      this.d = n(strict[3]) * 7 + n(strict[4]);
      this.h = n(strict[5]);
      this.i = n(strict[6]);
      this.s = n(strict[7]);
      return;
    }
    const m = /^P(?:([+-]?\d*(?:\.\d+)?)Y)?(?:([+-]?\d*(?:\.\d+)?)M)?(?:([+-]?\d*(?:\.\d+)?)W)?(?:([+-]?\d*(?:\.\d+)?)D)?(?:T(?:([+-]?\d*(?:\.\d+)?)H)?(?:([+-]?\d*(?:\.\d+)?)M)?(?:([+-]?\d*(?:\.\d+)?)S)?)?$/.exec(spec);
    // PHP ≥ 8.3: new DateInterval() throws DateMalformedIntervalStringException, which Carbon lets through
    if (!m) throw new DateMalformedIntervalStringError(`Unknown or bad format (${spec})`);
    const n = (x: string | undefined) => (x === undefined || x === '' ? 0 : Number(x));
    const secondsRaw = m[7] ?? '0.0';
    const micro = Number((secondsRaw.split('.')[1] ?? '0').slice(0, 6).padEnd(6, '0'));
    this._initFromFloats(n(m[1]), n(m[2]), n(m[3]), n(m[4]), n(m[5]), n(m[6]), n(m[7]), micro);
  }

  /** @internal Carbon's fallback: integer parts assigned, remainders added via fromString(). */
  private _initFromFloats(years: number, months: number, weeks: number, days: number, hours: number, minutes: number, seconds: number, micro: number): void {
    for (const [k, v] of Object.entries({ year: years, month: months, week: weeks, day: days, hour: hours, minute: minutes, second: seconds })) assertSafeForInteger(k, v);
    const totalDays = weeks * CarbonInterval.getDaysPerWeek() + days;
    assertSafeForInteger('days total (including weeks)', totalDays);
    this.y = Math.trunc(years);
    this.m = Math.trunc(months);
    this.d = Math.trunc(totalDays);
    this.h = Math.trunc(hours);
    this.i = Math.trunc(minutes);
    this.s = Math.trunc(seconds);
    const secondFloatPart = micro / 1_000_000;
    this.f = fractionForMicroseconds(micro);
    const intervalMicro = Math.round(this.f * 1_000_000);
    const intervalSeconds = seconds - secondFloatPart;
    if (this.y !== years || this.m !== months || this.d !== totalDays || this.h !== hours || this.i !== minutes || this.s !== intervalSeconds || intervalMicro !== micro) {
      this.add(CarbonInterval.fromString(
        `${years - this.y} years ${months - this.m} months ${totalDays - this.d} days ${hours - this.h} hours ${minutes - this.i} minutes ${(intervalSeconds - this.s).toFixed(6)} seconds ${micro - intervalMicro} microseconds `,
      ));
    }
  }

  /** @internal */
  _copyFieldsFrom(other: CarbonInterval): void {
    this.y = other.y; this.m = other.m; this.d = other.d; this.h = other.h; this.i = other.i; this.s = other.s;
    this.f = other.f; this.inverted = other.inverted; this.daysTotal = other.daysTotal; this._step = other._step;
  }

  // --- factors ------------------------------------------------------------------------------

  static getCascadeFactors(): CascadeFactors {
    return cascadeFactors ?? DEFAULT_CASCADE;
  }

  /** Scoped per module (Carbon: static, process-wide). */
  static setCascadeFactors(factors: CascadeFactors | null): void {
    flipCascade = null;
    cascadeFactors = factors;
  }

  static enableFloatSetters(enabled = true): void {
    floatSettersEnabled = enabled;
  }

  static getFactor(source: string, target: string): number | null {
    const s = standardizeUnit(source);
    const t = standardizeUnit(target);
    const factors = flipFactors();
    const entry = factors[s];
    if (entry) {
      const [to, factor] = entry;
      if (to === t) return factor;
      const next = CarbonInterval.getFactor(to, t);
      return next === null ? null : factor * next;
    }
    return null;
  }

  static getFactorWithDefault(source: string, target: string): number | null {
    const factor = CarbonInterval.getFactor(source, target);
    if (factor) return factor;
    const defaults: Record<string, Record<string, number>> = {
      month: { year: 12 }, week: { month: 4 }, day: { week: 7 }, hour: { day: 24 }, minute: { hour: 60 },
      second: { minute: 60 }, millisecond: { second: 1000 }, microsecond: { millisecond: 1000 },
    };
    return defaults[source]?.[target] ?? null;
  }

  static getDaysPerWeek(): number { return CarbonInterval.getFactor('dayz', 'weeks') || 7; }
  static getHoursPerDay(): number { return CarbonInterval.getFactor('hours', 'dayz') || 24; }
  static getMinutesPerHour(): number { return CarbonInterval.getFactor('minutes', 'hours') || 60; }
  static getSecondsPerMinute(): number { return CarbonInterval.getFactor('seconds', 'minutes') || 60; }
  static getMillisecondsPerSecond(): number { return CarbonInterval.getFactor('milliseconds', 'seconds') || 1000; }
  static getMicrosecondsPerMillisecond(): number { return CarbonInterval.getFactor('microseconds', 'milliseconds') || 1000; }

  // --- creation -------------------------------------------------------------------------------

  static create(...args: ConstructorParameters<typeof CarbonInterval>): CarbonInterval {
    return new CarbonInterval(...args);
  }

  /** Carbon's compact grammar: "1y 2mo 3w 4d 5h 6m 7s 8ms 9µs" (fractions cascade). */
  static fromString(definition: string): CarbonInterval {
    const f = fromStringFields(definition);
    const r = new CarbonInterval(f.years, f.months, f.weeks, f.days, f.hours, f.minutes, f.seconds, f.microseconds);
    r._original = definition;
    return r;
  }

  /** Interval from the relative part of a PHP date string ("3 days 4 hours", "+1 week"). */
  static createFromDateString(datetime: string): CarbonInterval {
    const str = datetime.split(',').join(' ').split(' and ').join(' ');
    const t = scan(str);
    if (t.errors.length) throw new InvalidFormatError(`Could not create interval from: '${datetime}'`);
    const r = t.relative;
    const out = new CarbonInterval(0);
    out.y = r.y; out.m = r.m; out.d = r.d; out.h = r.h; out.i = r.i; out.s = r.s;
    out.f = fractionForMicroseconds(r.us);
    out._original = datetime;
    return out;
  }

  static createFromFormat(format: string, interval: string | null): CarbonInterval {
    const formats: Record<string, string> = { y: 'y', Y: 'y', o: 'y', m: 'm', n: 'm', W: 'weeks', d: 'd', j: 'd', z: 'd', h: 'h', g: 'h', H: 'h', G: 'h', i: 'i', s: 's', u: 'micro', v: 'milli' };
    const instance = new CarbonInterval(0);
    let rest = interval ?? '';
    const pad = /s([,.])([uv])$/.exec(format);
    if (pad) {
      const parts = rest.split(pad[1] as string);
      const last = parts.length - 1;
      parts[last] = (parts[last] as string).padEnd(pad[2] === 'v' ? 3 : 6, '0');
      rest = parts.join(pad[1] as string);
    }
    for (const expected of format) {
      const next = [...rest][0] ?? '';
      const unit = formats[expected];
      if (unit) {
        const m = /^-?\d+/.exec(rest);
        if (!m) throw new ParseError(`number expected, '${next}' found`);
        rest = rest.slice(m[0].length);
        const v = Number(m[0]);
        if (v !== 0) {
          if (unit === 'weeks') instance.set('weeks', instance.weeks() + v);
          else if (unit === 'micro') instance.f += v / 1_000_000;
          else if (unit === 'milli') instance.f += v / 1000;
          else (instance as unknown as Record<string, number>)[unit] = ((instance as unknown as Record<string, number>)[unit] ?? 0) + v;
        }
        continue;
      }
      if (next !== expected) throw new ParseError(`'${expected}' expected, '${next}' found`);
      rest = [...rest].slice(1).join('');
    }
    if (rest !== '') throw new ParseError(`end of string expected, '${rest}' found`);
    return instance;
  }

  /** Interval stepping to the same day next month (clamped). */
  static monthWithAnchorDay(day: number): CarbonInterval {
    return new CarbonInterval((date: CarbonBase, negated: boolean) => {
      const next = date.day(1).addUnit('month', negated ? -1 : 1);
      return next.day(Math.min(day, next.daysInMonth()));
    });
  }

  static monthNoOverflow(): CarbonInterval {
    return new CarbonInterval((date: CarbonBase, negated: boolean) => (negated ? date.subUnit('month', 1, false) : date.addUnit('month', 1, false)));
  }

  static yearWithAnchorDay(day: number): CarbonInterval {
    return new CarbonInterval((date: CarbonBase, negated: boolean) => {
      const next = date.day(1).addUnit('year', negated ? -1 : 1);
      return next.day(Math.min(day, next.daysInMonth()));
    });
  }

  static yearNoOverflow(): CarbonInterval {
    return new CarbonInterval((date: CarbonBase, negated: boolean) => (negated ? date.subUnit('year', 1, false) : date.addUnit('year', 1, false)));
  }

  /** Interval between two dates (PHP DateTime::diff semantics, D-11). */
  static diff(start: unknown, end: unknown = null, absolute = false, skip: string[] = []): CarbonInterval {
    const s = carbonOrMake(start);
    const e = carbonOrMake(end);
    const other = e._tz === s._tz ? e : e.copy().setTimezone(s._tz);
    const rt = timelibDiff(s._z, s._tz, other._z, s._tz);
    if (absolute) rt.invert = 0;
    const interval = new CarbonInterval(0);
    interval.y = rt.y; interval.m = rt.m; interval.d = rt.d; interval.h = rt.h; interval.i = rt.i; interval.s = rt.s;
    interval.f = fractionForMicroseconds(rt.us);
    interval.inverted = rt.invert;
    interval.daysTotal = rt.days;
    if (skip.length) interval._applySkip(skip);
    interval._absolute = absolute;
    interval._start = s;
    interval._end = e;
    interval._initial = interval._innerValues();
    return interval;
  }

  /** @internal skip units (Carbon instance($interval, $skip) via spec without skipped y/m). */
  private _applySkip(skip: string[]): void {
    const names = skip.map((x) => Unit.toName(x));
    const days = Math.abs(Number(this.daysTotal));
    if (days >= 28 && (!this.y || names.some((n) => ['y', 'year', 'years'].includes(n))) && (!this.m || names.some((n) => ['m', 'month', 'months'].includes(n)))) {
      this.y = 0;
      this.m = 0;
      this.d = days;
    }
  }

  static instance(interval: IntervalInputLike, skip: string[] = [], skipCopy = false): CarbonInterval {
    if (skipCopy && interval instanceof CarbonInterval) return interval;
    if (interval instanceof CarbonInterval) {
      const c = interval.copy();
      if (skip.length) c._applySkip(skip);
      return c;
    }
    const r = new CarbonInterval(interval);
    if (skip.length) r._applySkip(skip);
    return r;
  }

  /** Carbon make(): interval, ISO spec, Carbon short string, unit name, "N unit", Closure. */
  static make(interval: unknown, unit: Unit | string | null = null, skipCopy = false): CarbonInterval | null {
    let iv = interval instanceof Unit ? `1 ${interval.value}` : interval;
    const u = unit instanceof Unit ? unit.value : unit;
    if (u) iv = `${String(iv)} ${u}`;
    if (iv instanceof CarbonInterval || (iv !== null && typeof iv === 'object' && iv instanceof T().Duration)) {
      return CarbonInterval.instance(iv as IntervalInputLike, [], skipCopy);
    }
    if (typeof iv === 'function') {
      const r = new CarbonInterval(iv as IntervalStepFn);
      r._original = iv;
      return r;
    }
    if (typeof iv !== 'string') return null;
    const s = iv.trim().replace(/\s+/g, ' ');
    // Carbon makeFromString(): no leading '-' for ISO specs and only [a-z] unit letters here
    if (/^P[T\d]/.test(s)) return new CarbonInterval(s);
    if (/^(?:[ \t]*-?\d+(?:\.\d+)?[ \t]*[a-z]+)+$/i.test(s)) return CarbonInterval.fromString(s);
    const unitEnum = Unit.tryFrom(singularUnit(s));
    if (unitEnum !== null) return CarbonInterval.fromString(`1 ${unitEnum.value}`);
    const r = CarbonInterval.createFromDateString(s);
    return r.isEmpty() ? null : r;
  }

  /** Carbon fromDuration(). */
  static fromDuration(duration: Temporal.Duration): CarbonInterval {
    const r = new CarbonInterval(duration);
    r._original = duration;
    return r;
  }

  /** Compares two intervals by applying both to "now" (Carbon compareDateIntervals). */
  static compareDateIntervals(first: CarbonInterval, second: CarbonInterval): -1 | 0 | 1 {
    const Carbon = registry.CarbonImmutable as { now(): CarbonBase };
    const current = Carbon.now();
    const passed = current.copy().add(second);
    const a = current.copy().add(first);
    const x = a._z.epochNanoseconds;
    const y = passed._z.epochNanoseconds;
    return x < y ? -1 : x > y ? 1 : 0;
  }

  // --- accessors (D-04 methods) ----------------------------------------------------------------

  /** Carbon get(): unit names, total*, microExcludeMilli, daysExcludeWeeks… */
  get(name: Unit | string): number | string | null {
    const key = Unit.toName(name);
    if (key.startsWith('total')) return this.total(key.slice(5));
    const resolved = singularUnit(key.replace(/z+$/, '')).toLowerCase();
    switch (resolved) {
      case 'tzname':
      case 'tz_name':
        return this._tzSetting === null ? null : typeof this._tzSetting === 'string' ? this._tzSetting : (CarbonTimeZone.instance(this._tzSetting) as CarbonTimeZone).getName();
      case 'year': return this.y;
      case 'month': return this.m;
      case 'day': return this.d;
      case 'hour': return this.h;
      case 'minute': return this.i;
      case 'second': return this.s;
      case 'milli':
      case 'millisecond': return Math.trunc(phpRound(this.f * 1_000_000) / 1000);
      case 'micro':
      case 'microsecond': return phpRound(this.f * 1_000_000);
      case 'microexcludemilli': return phpRound(this.f * 1_000_000) % 1000;
      case 'week': return Math.trunc(this.d / Math.trunc(CarbonInterval.getDaysPerWeek()));
      case 'daysexcludeweek':
      case 'dayzexcludeweek': return this.d % Math.trunc(CarbonInterval.getDaysPerWeek());
      case 'locale': return (this as unknown as { locale(): string }).locale();
      default: throw new UnknownGetterError(`Unknown getter '${key}'`);
    }
  }

  /** Carbon set(): one unit or a map of units. Values are truncated to integers unless float setters are enabled. */
  set(name: string | Unit | Record<string, number>, value: number | null = null): this {
    const props: Record<string, unknown> = name !== null && typeof name === 'object' && !(name instanceof Unit) ? name : { [Unit.toName(name as string)]: value };
    for (const [key, val] of Object.entries(props)) {
      const v = val as number;
      switch (singularUnit(key.replace(/z+$/, ''))) {
        case 'year': this._setInt('y', 'year', v); break;
        case 'month': this._setInt('m', 'month', v); break;
        case 'week': {
          const days = v * Math.trunc(CarbonInterval.getDaysPerWeek());
          assertSafeForInteger('days total (including weeks)', days);
          this._setInt('d', 'day', days);
          break;
        }
        case 'day':
          if ((val as unknown) === false) break;
          this._setInt('d', 'day', v);
          break;
        case 'daysexcludeweek':
        case 'dayzexcludeweek': {
          const days = this.weeks() * Math.trunc(CarbonInterval.getDaysPerWeek()) + v;
          this._setInt('d', 'day', days);
          break;
        }
        case 'hour': this._setInt('h', 'hour', v); break;
        case 'minute': this._setInt('i', 'minute', v); break;
        case 'second': this._setInt('s', 'second', v); break;
        case 'milli':
        case 'millisecond':
          this.set('microseconds', v * 1000 + (this.microseconds() % 1000));
          break;
        case 'micro':
        case 'microsecond':
          this.f = fractionForMicroseconds(v);
          break;
        default:
          if (this._local.strictMode ?? true) throw new UnknownSetterError(`Unknown setter '${key}'`);
      }
    }
    return this;
  }

  private _setInt(field: 'y' | 'm' | 'd' | 'h' | 'i' | 's', unit: string, value: number): void {
    assertSafeForInteger(unit, value);
    const intValue = Math.trunc(value);
    this[field] = intValue;
    if (floatSettersEnabled && value !== intValue) {
      const order = ['year', 'month', 'day', 'hour', 'minute', 'second'];
      const fields = ['y', 'm', 'd', 'h', 'i', 's'] as const;
      let upper = true;
      order.forEach((name, idx) => {
        if (name === unit) {
          upper = false;
          return;
        }
        if (!upper && this[fields[idx] as 'y'] !== 0) {
          throw new RuntimeError(`You cannot set ${unit} to a float value as ${name} would be overridden, set it first to 0 explicitly if you really want to erase its value`);
        }
      });
      this.add(unit, value - intValue);
    }
  }

  years(): number { return this.y; }
  months(): number { return this.m; }
  weeks(): number { return this.get('weeks') as number; }
  dayz(): number { return this.d; }
  hours(): number { return this.h; }
  minutes(): number { return this.i; }
  seconds(): number { return this.s; }
  milliseconds(): number { return this.get('milliseconds') as number; }
  microseconds(): number { return this.get('microseconds') as number; }
  daysExcludeWeeks(): number { return this.get('daysExcludeWeeks') as number; }
  dayzExcludeWeeks(): number { return this.get('dayzExcludeWeeks') as number; }
  microExcludeMilli(): number { return this.get('microExcludeMilli') as number; }
  totalYears(): number { return this.total('years'); }
  totalMonths(): number { return this.total('months'); }
  totalWeeks(): number { return this.total('weeks'); }
  totalDays(): number { return this.total('days'); }
  totalDayz(): number { return this.total('dayz'); }
  totalHours(): number { return this.total('hours'); }
  totalMinutes(): number { return this.total('minutes'); }
  totalSeconds(): number { return this.total('seconds'); }
  totalMilliseconds(): number { return this.total('milliseconds'); }
  totalMicroseconds(): number { return this.total('microseconds'); }

  weeksAndDays(weeks: number, days: number): this {
    return this.set('dayz', weeks * CarbonInterval.getDaysPerWeek() + days);
  }

  isEmpty(): boolean {
    return this.y === 0 && this.m === 0 && this.d === 0 && !this.daysTotal && this.h === 0 && this.i === 0 && this.s === 0 && this.microseconds() === 0;
  }

  original(): unknown { return this._original; }

  start(): CarbonBase | null {
    this._checkStartAndEnd();
    return this._start;
  }

  end(): CarbonBase | null {
    this._checkStartAndEnd();
    return this._end;
  }

  optimize(): this {
    this._original = null;
    this._start = null;
    this._end = null;
    this._absolute = false;
    return this;
  }

  copy(): this {
    const c = new (this.constructor as typeof CarbonInterval)(0) as this;
    c._original = this._original;
    c._copyProperties(this);
    c._step = this._step;
    c.daysTotal = this.daysTotal;
    c._start = this._start;
    c._end = this._end;
    c._absolute = this._absolute;
    c._initial = this._initial;
    c._tzSetting = this._tzSetting;
    c._local = this._local;
    return c;
  }

  clone(): this { return this.copy(); }

  getStep(): IntervalStepFn | null { return this._step; }
  setStep(step: IntervalStepFn | null): void { this._step = step; }

  getSettings(): Settings {
    const out: Settings = {};
    if (this._local.strictMode != null) out.strictMode = this._local.strictMode;
    if (this._local.locale != null) out.locale = this._local.locale;
    if (this._tzSetting != null) out.timezone = this._tzSetting;
    return out;
  }

  settings(settings: Settings): this {
    this._local = Object.freeze({ ...this._local, strictMode: settings.strictMode ?? null, locale: (Array.isArray(settings.locale) ? settings.locale[0] : settings.locale) ?? this._local.locale ?? null, toStringFormat: settings.toStringFormat ?? null });
    if (settings.timezone != null) this.setTimezone(settings.timezone);
    return this;
  }

  setTimezone(timezone: TimeZoneInput): this {
    this._tzSetting = timezone;
    this._checkStartAndEnd();
    if (this._start) this._start = this._start.copy().setTimezone(timezone);
    if (this._end) this._end = this._end.copy().setTimezone(timezone);
    return this;
  }

  shiftTimezone(timezone: TimeZoneInput): this {
    this._tzSetting = timezone;
    this._checkStartAndEnd();
    if (this._start) this._start = this._start.copy().shiftTimezone(timezone);
    if (this._end) this._end = this._end.copy().shiftTimezone(timezone);
    return this;
  }

  private _innerValues(): unknown[] {
    return [this.y, this.m, this.d, this.h, this.i, this.s, this.f, this.inverted, this.daysTotal];
  }

  private _checkStartAndEnd(): void {
    if (this._initial !== null && (this._start !== null || this._end !== null)) {
      const now = this._innerValues();
      if (now.some((v, k) => v !== (this._initial as unknown[])[k])) {
        this._absolute = false;
        this._start = null;
        this._end = null;
      }
    }
  }

  private _checkNoStep(method: string): void {
    if (this._step !== null) throw new BadMethodCallError(`->${method}() cannot be called on an interval with a step`);
  }

  // --- arithmetic (mutating) -----------------------------------------------------------------

  invert(inverted?: boolean | number): this {
    this.inverted = (arguments.length === 0 ? !this.inverted : inverted) ? 1 : 0;
    return this;
  }

  abs(absolute = false): this {
    if (absolute && this.inverted) this.invert();
    return this;
  }

  absolute(absolute = true): this {
    return this.abs(absolute);
  }

  private _solveNegative(): this {
    if (!this.isEmpty() && this.y <= 0 && this.m <= 0 && this.d <= 0 && this.h <= 0 && this.i <= 0 && this.s <= 0 && this.microseconds() <= 0) {
      this.y = -this.y; this.m = -this.m; this.d = -this.d; this.h = -this.h; this.i = -this.i; this.s = -this.s;
      this.f = -this.f;
      this.invert();
    }
    return this;
  }

  add(unit: unknown, value: unknown = 1): this {
    this._checkNoStep('add');
    let u = unit;
    let v = value;
    if (typeof u === 'number' || (typeof u === 'string' && /^\s*[+-]?\d+(\.\d+)?\s*$/.test(u))) [v, u] = [u, v];
    if (typeof u === 'string' && !/^\s*-?\d/.test(u)) {
      u = `${String(v)} ${u}`;
      v = 1;
    }
    const interval = CarbonInterval.make(u instanceof Unit ? `1 ${u.value}` : u);
    if (!interval) throw new InvalidIntervalError('This type of data cannot be added/subtracted.');
    if (Number(v) !== 1) interval.times(Number(v));
    const sign = (this.inverted === 1) !== (interval.inverted === 1) ? -1 : 1;
    this.y += interval.y * sign;
    this.m += interval.m * sign;
    this.d += (interval.daysTotal === false ? interval.d : interval.daysTotal) * sign;
    this.h += interval.h * sign;
    this.i += interval.i * sign;
    this.s += interval.s * sign;
    this.f = fractionForMicroseconds(this.microseconds() + interval.microseconds() * sign);
    return this._solveNegative();
  }

  sub(unit: unknown, value: unknown = 1): this {
    this._checkNoStep('sub');
    let u = unit;
    let v = value;
    if (typeof u === 'number' || (typeof u === 'string' && /^\s*[+-]?\d+(\.\d+)?\s*$/.test(u))) [v, u] = [u, v];
    return this.add(u, -Number(v));
  }

  subtract(unit: unknown, value: unknown = 1): this {
    return this.sub(unit, value);
  }

  plus(years = 0, months = 0, weeks = 0, days = 0, hours = 0, minutes = 0, seconds = 0, microseconds = 0): this {
    return this.add(`${years} years ${months} months ${weeks} weeks ${days} days ${hours} hours ${minutes} minutes ${seconds} seconds ${microseconds} microseconds`);
  }

  minus(years = 0, months = 0, weeks = 0, days = 0, hours = 0, minutes = 0, seconds = 0, microseconds = 0): this {
    return this.sub(`${years} years ${months} months ${weeks} weeks ${days} days ${hours} hours ${minutes} minutes ${seconds} seconds ${microseconds} microseconds`);
  }

  times(factorInput: number): this {
    this._checkNoStep('times');
    let factor = factorInput;
    if (factor < 0) {
      this.inverted = this.inverted ? 0 : 1;
      factor = -factor;
    }
    const micro = this.microseconds();
    this.y = phpRound(this.y * factor);
    this.m = phpRound(this.m * factor);
    this.d = phpRound(this.d * factor);
    this.h = phpRound(this.h * factor);
    this.i = phpRound(this.i * factor);
    this.s = phpRound(this.s * factor);
    this.f = fractionForMicroseconds(phpRound(micro * factor));
    return this;
  }

  shares(divider: number): this {
    return this.times(1 / divider);
  }

  /** @internal Carbon copyProperties() */
  _copyProperties(other: CarbonInterval, ignoreSign = false): this {
    this.y = other.y; this.m = other.m; this.d = other.d; this.h = other.h; this.i = other.i; this.s = other.s; this.f = other.f;
    if (!ignoreSign) this.inverted = other.inverted;
    return this;
  }

  multiply(factorInput: number): this {
    this._checkNoStep('multiply');
    let factor = factorInput;
    if (factor < 0) {
      this.inverted = this.inverted ? 0 : 1;
      factor = -factor;
    }
    const years = this.y * factor;
    const yearPart = Math.trunc(years);
    let remainder = 0;
    if (yearPart) {
      this.y = 0;
      remainder = (years - yearPart) * new CarbonInterval(1).totalMicroseconds();
    }
    const sign = this.inverted ? -1 : 1;
    const result = new CarbonInterval(yearPart);
    result.set('microseconds', phpRound(this.totalMicroseconds() * sign * factor + remainder));
    result.cascade();
    return this._copyProperties(result.invert(this.inverted !== result.inverted));
  }

  divide(divider: number): this {
    return this.multiply(1 / divider);
  }

  cascade(): this {
    return this._doCascade(false);
  }

  private _invertCascade(values: Record<string, number>): this {
    const negated = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, -v]));
    return this.set(negated)._doCascade(true).invert();
  }

  private _doCascade(deep: boolean): this {
    const original: Record<string, number> = { ...this.toArray() } as unknown as Record<string, number>;
    const perMs = CarbonInterval.getMicrosecondsPerMillisecond();
    original.milliseconds = Math.trunc((original.microseconds as number) / perMs);
    original.microseconds = (original.microseconds as number) % perMs;
    original.weeks = Math.trunc(this.d / CarbonInterval.getDaysPerWeek());
    original.daysExcludeWeeks = fmod(this.d, CarbonInterval.getDaysPerWeek());
    delete original.days;
    const data: Record<string, number> = { ...original };
    const previous: Array<[string, number]> = [];
    for (const [src, [tgt, factor]] of Object.entries(flipFactors())) {
      const source = src === 'dayz' ? 'daysExcludeWeeks' : src;
      const target = tgt === 'dayz' ? 'daysExcludeWeeks' : tgt;
      const value = data[source] ?? 0;
      const modulo = fmod(factor + fmod(value, factor), factor);
      data[source] = modulo;
      data[target] = (data[target] ?? 0) + (value - modulo) / factor;
      let decimal = fmod(data[source] as number, 1);
      if (decimal !== 0) {
        let unit = source;
        for (const [subUnit, subFactor] of previous) {
          data[unit] = (data[unit] as number) - decimal;
          data[subUnit] = (data[subUnit] as number) + decimal * subFactor;
          decimal = fmod(data[subUnit] as number, 1);
          if (decimal === 0) break;
          unit = subUnit;
        }
      }
      previous.unshift([source, factor]);
    }
    if (!deep) {
      let positive: boolean | null = null;
      for (const value of Object.values(data)) {
        if (value) {
          if (positive === null) {
            positive = value > 0;
            continue;
          }
          if ((value > 0) !== positive) return this._invertCascade(original)._solveNegative();
        }
      }
    }
    return this.set(data)._solveNegative();
  }

  hasNegativeValues(): boolean {
    return Object.values(this.toArray()).some((v) => v < 0);
  }

  hasPositiveValues(): boolean {
    return Object.values(this.toArray()).some((v) => v > 0);
  }

  /** Total of the interval in the given unit, using cascade factors (or the start/end dates when known). */
  total(unitInput: string): number {
    const unit = unitInput.toLowerCase();
    let realUnit = unit;
    if (unit === 'days' || unit === 'weeks') realUnit = 'dayz';
    else if (!['microseconds', 'milliseconds', 'seconds', 'minutes', 'hours', 'dayz', 'months', 'years'].includes(unit)) {
      throw new UnknownUnitError(`Unknown unit '${unit}'.`);
    }
    this._checkStartAndEnd();
    if (this._start && this._end) {
      const diff = this._start.diffInUnit(unit, this._end);
      return this._absolute ? Math.abs(diff) : diff;
    }
    let result = 0;
    let cumulative = 0;
    let found = false;
    const factors = flipFactors();
    const daysPerWeek = Math.trunc(CarbonInterval.getDaysPerWeek());
    const micro = this.microseconds();
    const values: Record<string, number> = {
      years: this.y, months: this.m, weeks: Math.trunc(this.d / daysPerWeek), dayz: fmod(this.d, daysPerWeek),
      hours: this.h, minutes: this.i, seconds: this.s, milliseconds: Math.trunc(micro / 1000), microseconds: micro % 1000,
    };
    if (factors.dayz && factors.dayz[0] !== 'weeks') {
      values.dayz = (values.dayz as number) + (values.weeks as number) * daysPerWeek;
      values.weeks = 0;
    }
    let target: string | undefined;
    for (const [source, [tgt, factor]] of Object.entries(factors)) {
      target = tgt;
      if (source === realUnit) {
        found = true;
        result += values[source] ?? 0;
        cumulative = 1;
      }
      if (tgt === realUnit) found = true;
      if (cumulative) {
        cumulative *= factor;
        result += (values[tgt] ?? 0) * cumulative;
        continue;
      }
      result = (result + (values[source] ?? 0)) / factor;
    }
    if (target !== undefined && !cumulative) result += values[target] ?? 0;
    if (!found) throw new UnitNotConfiguredError(`Unit ${unit} have no configuration to get total from other units.`);
    if (this.inverted) result *= -1;
    if (unit === 'weeks') result /= daysPerWeek;
    return result;
  }

  // --- comparison ------------------------------------------------------------------------------

  private _resolve(other: unknown): CarbonInterval | null {
    return other instanceof CarbonInterval ? other : CarbonInterval.make(other);
  }

  compare(interval: CarbonInterval): -1 | 0 | 1 {
    return CarbonInterval.compareDateIntervals(this, interval);
  }

  equalTo(interval: unknown): boolean {
    const other = this._resolve(interval);
    if (other === null) return false;
    if (this._step) return this._step === other._step;
    if (this.isEmpty()) return other.isEmpty();
    const a = this.copy().cascade();
    const b = other.copy().cascade();
    return a.inverted === b.inverted && JSON.stringify(a.getNonZeroValues()) === JSON.stringify(b.getNonZeroValues());
  }
  eq(interval: unknown): boolean { return this.equalTo(interval); }
  notEqualTo(interval: unknown): boolean { return !this.eq(interval); }
  ne(interval: unknown): boolean { return this.notEqualTo(interval); }
  greaterThan(interval: unknown): boolean {
    const other = this._resolve(interval);
    return other === null || this.totalMicroseconds() > other.totalMicroseconds();
  }
  gt(interval: unknown): boolean { return this.greaterThan(interval); }
  greaterThanOrEqualTo(interval: unknown): boolean { return this.greaterThan(interval) || this.equalTo(interval); }
  gte(interval: unknown): boolean { return this.greaterThanOrEqualTo(interval); }
  lessThan(interval: unknown): boolean {
    const other = this._resolve(interval);
    return other !== null && this.totalMicroseconds() < other.totalMicroseconds();
  }
  lt(interval: unknown): boolean { return this.lessThan(interval); }
  lessThanOrEqualTo(interval: unknown): boolean { return this.lessThan(interval) || this.equalTo(interval); }
  lte(interval: unknown): boolean { return this.lessThanOrEqualTo(interval); }
  between(a: unknown, b: unknown, equal = true): boolean {
    return equal ? this.greaterThanOrEqualTo(a) && this.lessThanOrEqualTo(b) : this.greaterThan(a) && this.lessThan(b);
  }
  betweenIncluded(a: unknown, b: unknown): boolean { return this.between(a, b, true); }
  betweenExcluded(a: unknown, b: unknown): boolean { return this.between(a, b, false); }
  isBetween(a: unknown, b: unknown, equal = true): boolean { return this.between(a, b, equal); }

  // --- output --------------------------------------------------------------------------------

  toArray(): { years: number; months: number; weeks: number; days: number; hours: number; minutes: number; seconds: number; microseconds: number } {
    return {
      years: this.y, months: this.m, weeks: this.weeks(), days: this.daysExcludeWeeks(), hours: this.h,
      minutes: this.i, seconds: this.s, microseconds: this.microseconds(),
    };
  }

  getNonZeroValues(): Record<string, number> {
    return Object.fromEntries(Object.entries(this.toArray()).filter(([, v]) => Math.trunc(v) !== 0));
  }

  getValuesSequence(): Record<string, number> {
    const nonZero = Object.keys(this.getNonZeroValues());
    if (!nonZero.length) return {};
    const first = nonZero[0];
    const last = nonZero[nonZero.length - 1];
    const out: Record<string, number> = {};
    let record = false;
    for (const [unit, count] of Object.entries(this.toArray())) {
      if (unit === first) record = true;
      if (record) out[unit] = count;
      if (unit === last) record = false;
    }
    return out;
  }

  /** PHP DateInterval::format() (%y %Y %m %M %d %D %a %h %H %i %I %s %S %f %F %R %r %%). */
  format(format: string): string {
    const micro = Math.round(Math.abs(this.f) * 1_000_000);
    let out = '';
    for (let k = 0; k < format.length; k++) {
      const c = format[k];
      if (c !== '%' || k === format.length - 1) {
        out += c;
        continue;
      }
      const t = format[++k];
      const two = (n: number) => (n < 0 ? `-${String(-n).padStart(2, '0')}` : String(n).padStart(2, '0'));
      switch (t) {
        case 'Y': out += two(this.y); break; // PHP: at least 2 digits
        case 'y': out += String(this.y); break;
        case 'M': out += two(this.m); break;
        case 'm': out += String(this.m); break;
        case 'D': out += two(this.d); break;
        case 'd': out += String(this.d); break;
        case 'H': out += two(this.h); break;
        case 'h': out += String(this.h); break;
        case 'I': out += two(this.i); break;
        case 'i': out += String(this.i); break;
        case 'S': out += two(this.s); break;
        case 's': out += String(this.s); break;
        case 'F': out += String(micro).padStart(6, '0'); break;
        case 'f': out += String(micro); break;
        case 'a': {
          let days = this.daysTotal;
          if (days === false && this._start && this._end) {
            days = CarbonInterval.diff(this._start, this._end).daysTotal;
          }
          out += days === false ? '(unknown)' : String(days);
          break;
        }
        case 'R': out += this.inverted ? '-' : '+'; break;
        case 'r': out += this.inverted ? '-' : ''; break;
        case '%': out += '%'; break;
        default: out += `%${t}`;
      }
    }
    return out;
  }

  /** ISO 8601 duration (Carbon getDateIntervalSpec). */
  spec(microseconds = false, withNegatives = false): string {
    return CarbonInterval.getDateIntervalSpec(this, microseconds, [], withNegatives);
  }

  static getDateIntervalSpec(interval: CarbonInterval, microseconds = false, skip: string[] = [], withNegatives = false): string {
    const pick = (v: number) => (withNegatives ? v : Math.abs(v));
    let date: Array<[string, number | string]> = [['Y', pick(interval.y)], ['M', pick(interval.m)], ['D', pick(interval.d)]].filter(([, v]) => v) as Array<[string, number]>;
    const names = skip.map((x) => Unit.toName(x));
    const days = Math.abs(Math.trunc(Number(interval.daysTotal)));
    const hasY = date.some(([k]) => k === 'Y');
    const hasM = date.some(([k]) => k === 'M');
    if (days >= 28 && (!hasY || names.some((n) => ['y', 'year', 'years'].includes(n))) && (!hasM || names.some((n) => ['m', 'month', 'months'].includes(n)))) {
      date = [['D', withNegatives ? (interval.daysTotal as number) : days]];
    }
    let seconds: number | string = pick(interval.s);
    if (microseconds && interval.f !== 0) seconds = (seconds + (withNegatives ? interval.f : Math.abs(interval.f))).toFixed(6);
    const time = ([['H', pick(interval.h)], ['M', pick(interval.i)], ['S', seconds]] as Array<[string, number | string]>).filter(([, v]) => v && v !== '0.000000');
    let spec = `${withNegatives && interval.inverted ? '-' : ''}P`;
    for (const [k, v] of date) spec += `${v}${k}`;
    if (time.length) {
      spec += 'T';
      for (const [k, v] of time) spec += `${v}${k}`;
    }
    return spec === 'P' ? 'PT0S' : spec;
  }

  /** Carbon __toString() requires forHumans() (Milestone 4) unless toStringFormat is set. */
  toString(): string {
    const format = this._local.toStringFormat ?? null;
    if (typeof format === 'function') return (format as (i: CarbonInterval) => string)(this);
    if (typeof format === 'string' && format !== '') return this.format(format);
    return this.spec(true, true);
  }

  toJSON(): string {
    return this.spec(true, true);
  }

  /** Returns a normalised copy (there is no native DateInterval in JS). */
  toDateInterval(): CarbonInterval {
    return this.copy();
  }

  /** Temporal.Duration equivalent; throws for mixed-sign intervals (Temporal requires uniform sign). */
  toDuration(): Temporal.Duration {
    const fields = { years: this.y, months: this.m, days: this.d, hours: this.h, minutes: this.i, seconds: this.s, microseconds: this.microseconds() };
    const signs = new Set(Object.values(fields).filter((v) => v !== 0).map(Math.sign));
    if (signs.size > 1) throw new UnsupportedOperationError('Mixed-sign intervals cannot be represented as Temporal.Duration.');
    const sign = this.inverted ? -1 : 1;
    return T().Duration.from({
      years: fields.years * sign, months: fields.months * sign, days: fields.days * sign, hours: fields.hours * sign,
      minutes: fields.minutes * sign, seconds: fields.seconds * sign,
      milliseconds: Math.trunc(fields.microseconds / 1000) * sign, microseconds: (fields.microseconds % 1000) * sign,
    });
  }

  /** DateTime::add()/sub() field view of this interval (used by date arithmetic). */
  toWallInterval(): WallInterval {
    return { y: this.y, m: this.m, d: this.d, h: this.h, i: this.i, s: this.s, f: this.microseconds(), invert: this.inverted === 1 };
  }

  /** Carbon convertDate(): applies the interval (or its step) to a date. */
  convertDate(date: CarbonBase, negated = false): CarbonBase {
    if (this._step) {
      const stepped = this._step(date.copy(), negated) as CarbonBase;
      return date.modify(stepped.rawFormat('Y-m-d H:i:s.u e O'));
    }
    return negated ? date.rawSub(this) : date.rawAdd(this);
  }

  // --- rounding --------------------------------------------------------------------------------

  roundUnit(unit: string, precision: number | string = 1, fn: 'round' | 'floor' | 'ceil' = 'round'): this {
    if (CarbonInterval.getCascadeFactors() !== DEFAULT_CASCADE) {
      const f = fn === 'floor' ? Math.floor : fn === 'ceil' ? Math.ceil : phpRound;
      const value = f(this.total(unit) / Number(precision)) * Number(precision);
      const inverted = value < 0;
      return this._copyProperties(CarbonInterval.fromString(`${Math.abs(value).toFixed(12)} ${unit}`).invert(inverted).cascade());
    }
    const initiallyInverted = !!this.inverted;
    if (initiallyInverted) this.invert();
    const C = registry.CarbonImmutable as { parse(t: string, tz: string): CarbonBase };
    const base = C.parse('2000-01-01 00:00:00', 'UTC').roundUnit(unit, Number(precision), fn);
    let next = base.add(this);
    const inverted = next._z.epochNanoseconds < base._z.epochNanoseconds;
    if (inverted) next = base.sub(this);
    this._copyProperties(CarbonInterval.diff(next.roundUnit(unit, Number(precision), fn), base));
    return this.invert(initiallyInverted !== inverted);
  }

  floorUnit(unit: string, precision: number | string = 1): this { return this.roundUnit(unit, precision, 'floor'); }
  ceilUnit(unit: string, precision: number | string = 1): this { return this.roundUnit(unit, precision, 'ceil'); }

  round(precision: number | string = 1, fn: 'round' | 'floor' | 'ceil' = 'round'): this {
    let unit = 'second';
    let p: number | string = precision;
    if (typeof precision === 'string') {
      const m = /^\s*(\d+)?\s*(\w+)(\W.*)?$/.exec(precision);
      if (m) {
        if ((m[3] ?? '').trim() !== '') throw new InvalidIntervalError('Rounding is only possible with single unit intervals.');
        p = Number(m[1] || 1);
        unit = m[2] as string;
      }
    }
    return this.roundUnit(unit, p, fn);
  }
  floor(precision: number | string = 1): this { return this.round(precision, 'floor'); }
  ceil(precision: number | string = 1): this { return this.round(precision, 'ceil'); }

  // --- periods (CarbonPeriod is attached by src/period) -----------------------------------------

  toPeriod(...params: unknown[]): unknown {
    return (CarbonInterval as unknown as { _toPeriod(i: CarbonInterval, p: unknown[]): unknown })._toPeriod(this, params);
  }

  stepBy(interval: unknown, unit: Unit | string | null = null): unknown {
    return (CarbonInterval as unknown as { _stepBy(i: CarbonInterval, iv: unknown, u: unknown): unknown })._stepBy(this, interval, unit);
  }

  /** The factory this object was created through (Carbon getClock()), or null. */
  getClock(): unknown {
    return this._clock;
  }

  cast<C>(ctor: { instance(i: CarbonInterval): C }): C {
    if (typeof ctor?.instance !== 'function') throw new InvalidCastError('The given class is not a sub-class of CarbonInterval.');
    return ctor.instance(this);
  }

  // --- macros (per-class registry, like Carbon's static $macros) ------------------------------------

  static macro(name: string, macro: MacroFunction | null): void {
    if (macro !== null) installIntervalMacro(name);
    macros[name] = macro;
  }

  static hasMacro(name: string): boolean {
    return macros[name] != null;
  }

  static getMacro(name: string): MacroFunction | null {
    return macros[name] ?? null;
  }

  static resetMacros(): void {
    for (const k of Object.keys(macros)) delete macros[k];
  }

  /** Registers the callables returned by each method of `mixin` (Carbon Mixin::mixin). */
  static mixin(mixin: object): void {
    for (const [name, macro] of mixinMacros(mixin)) CarbonInterval.macro(name, macro);
  }

  /** Static macro call (Carbon __callStatic): the macro runs on a zero interval. */
  static callMacro(name: string, ...args: unknown[]): unknown {
    const interval = new this(0);
    if (!macros[name]) {
      if (registry.Carbon?.isStrictModeEnabled() ?? true) throw new BadFluentConstructorError(`Unknown fluent constructor '${name}'.`);
      return null;
    }
    return bindMacroContext(null, () => (macros[name] as MacroFunction).apply(interval, args));
  }

  /** Calls a registered macro on this interval (Carbon __call → callMacro). */
  callMacro(name: string, ...args: unknown[]): unknown {
    const macro = macros[name];
    if (!macro) {
      if (this._local.strictMode ?? registry.Carbon?.isStrictModeEnabled() ?? true) throw new BadFluentSetterError(`Unknown fluent setter '${name}'`);
      return this;
    }
    return bindMacroContext(this, () => macro.apply(this, args));
  }
}

function installIntervalMacro(name: string): void {
  assertMacroName(name, [CarbonInterval.prototype, CarbonInterval], 'CarbonInterval');
  installShim(CarbonInterval.prototype, name, function (this: CarbonInterval, ...args: unknown[]) {
    return this.callMacro(name, ...args);
  });
  installShim(CarbonInterval, name, function (this: typeof CarbonInterval, ...args: unknown[]) {
    return this.callMacro(name, ...args);
  });
}

function carbonOrMake(value: unknown): CarbonBase {
  if (value instanceof CarbonBase) return value;
  const C = registry.Carbon as { make(v: unknown): CarbonBase | null; now(): CarbonBase };
  return C.make(value) ?? C.now();
}

// --- generated unit families (Carbon __callStatic / __call) -----------------------------------------
type Fn = (...args: unknown[]) => unknown;
const proto = CarbonInterval.prototype as unknown as Record<string, Fn>;
const statics = CarbonInterval as unknown as Record<string, Fn>;
const UNIT_SETTERS = ['years', 'year', 'months', 'month', 'weeks', 'week', 'days', 'day', 'dayz', 'daysExcludeWeeks', 'dayzExcludeWeeks', 'hours', 'hour', 'minutes', 'minute', 'seconds', 'second', 'milliseconds', 'millisecond', 'microseconds', 'microsecond'];
for (const name of UNIT_SETTERS) {
  const instanceFn = function (this: CarbonInterval, ...args: unknown[]) {
    if (args.length === 0 && typeof (CarbonInterval.prototype as unknown as Record<string, unknown>)[`_get_${name}`] === 'function') {
      return (this as unknown as Record<string, Fn>)[`_get_${name}`]!();
    }
    return this.set(name, (args[0] ?? 1) as number);
  };
  // instance: getter when called without argument (D-04), setter otherwise; plain getters defined above win
  if (!Object.prototype.hasOwnProperty.call(proto, name)) {
    Object.defineProperty(proto, name, { value: instanceFn, writable: true, configurable: true });
  } else {
    const getter = proto[name] as Fn;
    Object.defineProperty(proto, name, {
      value: function (this: CarbonInterval, ...args: unknown[]) {
        return args.length === 0 ? getter.call(this) : this.set(name, args[0] as number);
      },
      writable: true,
      configurable: true,
    });
  }
  statics[name] = (value: unknown = 1) => new CarbonInterval(0).set(name, value as number);
}
// singular getters for years()-style plural readers
for (const [single, plural] of [['year', 'years'], ['month', 'months'], ['week', 'weeks'], ['day', 'dayz'], ['hour', 'hours'], ['minute', 'minutes'], ['second', 'seconds'], ['millisecond', 'milliseconds'], ['microsecond', 'microseconds']] as const) {
  const target = proto[plural] as Fn;
  Object.defineProperty(proto, single, {
    value: function (this: CarbonInterval, ...args: unknown[]) {
      return args.length === 0 ? target.call(this) : this.set(single, args[0] as number);
    },
    writable: true,
    configurable: true,
  });
}
// days(): reads d like dayz() (DateInterval::$days is `daysTotal`)
Object.defineProperty(proto, 'days', {
  value: function (this: CarbonInterval, ...args: unknown[]) {
    return args.length === 0 ? this.d : this.set('days', args[0] as number);
  },
  writable: true,
  configurable: true,
});

for (const unit of ['Years', 'Months', 'Weeks', 'Days', 'Hours', 'Minutes', 'Seconds', 'Milliseconds', 'Microseconds']) {
  proto[`add${unit}`] = function (this: CarbonInterval, value: unknown = 0) {
    return this.add(value, unit);
  };
  proto[`sub${unit}`] = function (this: CarbonInterval, value: unknown = 0) {
    return this.sub(value, unit);
  };
}
for (const action of ['round', 'floor', 'ceil'] as const) {
  for (const unit of ['Millennium', 'Millennia', 'Century', 'Centuries', 'Decade', 'Decades', 'Year', 'Years', 'Quarter', 'Quarters', 'Month', 'Months', 'Week', 'Weeks', 'Day', 'Days', 'Hour', 'Hours', 'Minute', 'Minutes', 'Second', 'Seconds', 'Millisecond', 'Milliseconds', 'Microsecond', 'Microseconds']) {
    proto[`${action}${unit}`] = function (this: CarbonInterval, precision: unknown = 1) {
      return this.roundUnit(unit, precision as number, action);
    };
  }
}

export interface CarbonInterval {
  year(): number; year(value: number): this;
  month(): number; month(value: number): this;
  week(): number; week(value: number): this;
  day(): number; day(value: number): this;
  days(): number; days(value: number): this;
  hour(): number; hour(value: number): this;
  minute(): number; minute(value: number): this;
  second(): number; second(value: number): this;
  millisecond(): number; millisecond(value: number): this;
  microsecond(): number; microsecond(value: number): this;
  addYears(v?: number): this; addMonths(v?: number): this; addWeeks(v?: number): this; addDays(v?: number): this;
  addHours(v?: number): this; addMinutes(v?: number): this; addSeconds(v?: number): this; addMilliseconds(v?: number): this; addMicroseconds(v?: number): this;
  subYears(v?: number): this; subMonths(v?: number): this; subWeeks(v?: number): this; subDays(v?: number): this;
  subHours(v?: number): this; subMinutes(v?: number): this; subSeconds(v?: number): this; subMilliseconds(v?: number): this; subMicroseconds(v?: number): this;
  roundYear(p?: number): this; roundMonth(p?: number): this; roundWeek(p?: number): this; roundDay(p?: number): this; roundHour(p?: number): this; roundMinute(p?: number): this; roundSecond(p?: number): this;
  floorYear(p?: number): this; floorMonth(p?: number): this; floorWeek(p?: number): this; floorDay(p?: number): this; floorHour(p?: number): this; floorMinute(p?: number): this; floorSecond(p?: number): this;
  ceilYear(p?: number): this; ceilMonth(p?: number): this; ceilWeek(p?: number): this; ceilDay(p?: number): this; ceilHour(p?: number): this; ceilMinute(p?: number): this; ceilSecond(p?: number): this;
}

// eslint-disable-next-line @typescript-eslint/no-namespace
export declare namespace CarbonInterval {
  function years(value?: number): CarbonInterval;
  function year(value?: number): CarbonInterval;
  function months(value?: number): CarbonInterval;
  function month(value?: number): CarbonInterval;
  function weeks(value?: number): CarbonInterval;
  function week(value?: number): CarbonInterval;
  function days(value?: number): CarbonInterval;
  function day(value?: number): CarbonInterval;
  function dayz(value?: number): CarbonInterval;
  function daysExcludeWeeks(value?: number): CarbonInterval;
  function dayzExcludeWeeks(value?: number): CarbonInterval;
  function hours(value?: number): CarbonInterval;
  function hour(value?: number): CarbonInterval;
  function minutes(value?: number): CarbonInterval;
  function minute(value?: number): CarbonInterval;
  function seconds(value?: number): CarbonInterval;
  function second(value?: number): CarbonInterval;
  function milliseconds(value?: number): CarbonInterval;
  function millisecond(value?: number): CarbonInterval;
  function microseconds(value?: number): CarbonInterval;
  function microsecond(value?: number): CarbonInterval;
}

void CONSTANTS; void pluralUnit; void InvalidArgumentError;

pinClassName(CarbonInterval, 'CarbonInterval');
