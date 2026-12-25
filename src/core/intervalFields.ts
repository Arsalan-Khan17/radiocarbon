/**
 * Interval-string → DateInterval fields, shared by date arithmetic and (Milestone 3) CarbonInterval.
 *
 * - `fromStringFields()` ports CarbonInterval::fromString() (Carbon's "1 day 2 hours" grammar,
 *   fractions cascading to smaller units with the default factors; fractional years/months dropped).
 * - `phpFloatToString()` reproduces PHP's `(string) $float` (precision = 14) used by Carbon when
 *   building such strings (Traits/Units.php getNumberAsString()).
 */
import { InvalidIntervalError } from '../errors/index.js';
import type { WallInterval } from './wall.js';

export interface IntervalFields {
  years: number;
  months: number;
  weeks: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  microseconds: number;
}

/** PHP (string) cast of a float with precision=14 ("%.14G"). */
export function phpFloatToString(value: number): string {
  if (Number.isInteger(value) && Math.abs(value) < 1e15) return String(value);
  if (!Number.isFinite(value)) return value > 0 ? 'INF' : value < 0 ? '-INF' : 'NAN';
  const exp = Math.floor(Math.log10(Math.abs(value)));
  if (exp < -5 || exp >= 15) {
    const [mantissa = '0', e = '0'] = value.toExponential(13).split('e');
    const m = mantissa.replace(/\.?0+$/, '');
    const en = Number(e);
    return `${m.includes('.') ? m : `${m}.0`}E${en < 0 ? '-' : '+'}${Math.abs(en)}`;
  }
  return String(Number(value.toPrecision(14)));
}

/** Carbon Units::getNumberAsString(). */
export function getNumberAsString(value: number): string {
  const s = phpFloatToString(value);
  if (value < -1 || value > 1) {
    return s.includes('E') ? value.toFixed(0) : s;
  }
  return s.includes('E') ? value.toFixed(14) : s;
}

/** CarbonInterval::fromString() → constructor arguments (years … microseconds). */
export function fromStringFields(definition: string): IntervalFields {
  const out: IntervalFields = { years: 0, months: 0, weeks: 0, days: 0, hours: 0, minutes: 0, seconds: 0, microseconds: 0 };
  if (definition === '' || definition === '0') return out;
  let milliseconds = 0;
  const parts: Array<[string | null, number, string]> = [];
  const re = /(-?\d+(?:\.\d+)?)[ \t]*([^\d \t]*)/gi;
  for (const m of definition.matchAll(re)) parts.push([m[0], Number(m[1]), m[2] ?? '']);
  for (let index = 0; index < parts.length; index++) {
    const [part, value, unitRaw] = parts[index] as [string | null, number, string];
    let intValue = Math.trunc(value);
    let fraction = value - intValue;
    const rounded = Math.round(fraction * 1e6) / 1e6;
    if (rounded === 1) {
      fraction = 0;
      intValue++;
    } else if (rounded === 0) {
      fraction = 0;
    }
    const unit = unitRaw === 'µs' ? 'µs' : unitRaw.toLowerCase();
    switch (unit) {
      case 'millennia':
      case 'millennium':
        out.years += intValue * 1000;
        break;
      case 'century':
      case 'centuries':
        out.years += intValue * 100;
        break;
      case 'decade':
      case 'decades':
        out.years += intValue * 10;
        break;
      case 'year': case 'years': case 'y': case 'yr': case 'yrs':
        out.years += intValue;
        break;
      case 'quarter':
      case 'quarters':
        out.months += intValue * 3;
        break;
      case 'month': case 'months': case 'mo': case 'mos':
        out.months += intValue;
        break;
      case 'week': case 'weeks': case 'w':
        out.weeks += intValue;
        if (fraction) parts.push([null, fraction * 7, 'd']);
        break;
      case 'day': case 'days': case 'd':
        out.days += intValue;
        if (fraction) parts.push([null, fraction * 24, 'h']);
        break;
      case 'hour': case 'hours': case 'h':
        out.hours += intValue;
        if (fraction) parts.push([null, fraction * 60, 'm']);
        break;
      case 'minute': case 'minutes': case 'm':
        out.minutes += intValue;
        if (fraction) parts.push([null, fraction * 60, 's']);
        break;
      case 'second': case 'seconds': case 's':
        out.seconds += intValue;
        if (fraction) parts.push([null, fraction * 1000, 'ms']);
        break;
      case 'millisecond': case 'milliseconds': case 'milli': case 'millis': case 'ms':
        milliseconds += intValue;
        if (fraction) out.microseconds += Math.round(fraction * 1000);
        break;
      case 'microsecond': case 'microseconds': case 'micro': case 'micros': case 'µs':
        out.microseconds += intValue;
        break;
      default:
        throw new InvalidIntervalError(`Invalid part ${part ?? ''} in definition ${definition}`);
    }
  }
  out.microseconds += milliseconds * 1000;
  return out;
}

/**
 * CarbonInterval constructor → PHP DateInterval fields: d = weeks*7 + days, f from microseconds.
 * Negative components are not representable in the positional constructor (Carbon writes only
 * positive values into the spec); arithmetic callers pass absolute values plus `invert`.
 */
export function toWallInterval(f: IntervalFields, invert: boolean): WallInterval {
  return {
    y: f.years,
    m: f.months,
    d: f.weeks * 7 + f.days,
    h: f.hours,
    i: f.minutes,
    s: f.seconds,
    f: f.microseconds,
    invert,
  };
}

/**
 * ISO 8601 duration ("P1Y2M3DT4H5M6S", Carbon also accepts weeks combined with days and
 * fractional seconds) → fields. Leading "-" inverts.
 */
export function isoDurationFields(spec: string): { fields: IntervalFields; invert: boolean } | null {
  let s = spec.trim();
  let invert = false;
  if (s.startsWith('-')) {
    invert = true;
    s = s.slice(1);
  }
  const m = /^P(?:([+-]?\d*(?:\.\d+)?)Y)?(?:([+-]?\d*(?:\.\d+)?)M)?(?:([+-]?\d*(?:\.\d+)?)W)?(?:([+-]?\d*(?:\.\d+)?)D)?(?:T(?:([+-]?\d*(?:\.\d+)?)H)?(?:([+-]?\d*(?:\.\d+)?)M)?(?:([+-]?\d*(?:\.\d+)?)S)?)?$/i.exec(s);
  if (!m || s === 'P' || /T$/i.test(s)) return null;
  const n = (x: string | undefined) => (x === undefined || x === '' ? 0 : Number(x));
  const secondsRaw = m[7] ?? '0';
  const microseconds = Number((secondsRaw.split('.')[1] ?? '0').slice(0, 6).padEnd(6, '0'));
  return {
    fields: {
      years: Math.trunc(n(m[1])), months: Math.trunc(n(m[2])), weeks: Math.trunc(n(m[3])), days: Math.trunc(n(m[4])),
      hours: Math.trunc(n(m[5])), minutes: Math.trunc(n(m[6])), seconds: Math.trunc(n(m[7])), microseconds,
    },
    invert,
  };
}
