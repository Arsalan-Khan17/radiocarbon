/**
 * Construction helpers (Carbon Traits/Creator.php __construct, instance(); Traits/Test.php).
 *
 * - `nowFor(tz)` is the clock: the active factory's test now (value or closure) when set,
 *   otherwise the engine's real time, in the requested timezone.
 * - `constructFrom()` reproduces Carbon's constructor input handling.
 */
import { T } from '../engine/index.js';
import { InvalidFormatError, InvalidTypeError } from '../errors/index.js';
import { EMPTY_LOCAL, type LocalSettings } from '../context/settings.js';
import { defaultTimezoneObject } from '../context/runtime.js';
import { FactoryImmutable } from '../factory/Factory.js';
import { CarbonTimeZone, type TimeZoneInput } from '../timezone/CarbonTimeZone.js';
import { fromWall, wallOf, fromEpochNs, type Zdt } from '../core/wall.js';
import { Month, WeekDay } from '../enums/index.js';
import { constructFromString, hasRelativeKeywords, modifyWithString } from './timelib/apply.js';
import { CarbonBase, _installConstructFrom, type CarbonClass } from '../carbon/CarbonBase.js';

/** Truncates a ZonedDateTime to microseconds (PHP precision). */
export function truncateToMicro(z: Zdt): Zdt {
  return z.nanosecond === 0 ? z : z.with({ nanosecond: 0 });
}

/** Resolves the active factory's test now into a ZonedDateTime, or null. */
function testNowZdt(tz: CarbonTimeZone): Zdt | null {
  const factory = FactoryImmutable.getInstance();
  let testNow = factory.getTestNow();
  if (testNow == null) return null;
  if (typeof testNow === 'function') {
    const realNow = realNowFor(tz);
    const base = (FactoryImmutable.getInstance().getClassName() as CarbonClass)._wrap(realNow, tz, EMPTY_LOCAL, null);
    testNow = testNow(base);
    if (testNow == null) return null;
  }
  const z = toZdt(testNow as never, tz);
  return z.withTimeZone(tz.temporalId);
}

function realNowFor(tz: CarbonTimeZone): Zdt {
  return truncateToMicro(T().Now.instant().toZonedDateTimeISO(tz.temporalId));
}

/** Current time in tz from the active clock (test now or real). */
export function nowFor(tz: CarbonTimeZone): Zdt {
  return testNowZdt(tz) ?? realNowFor(tz);
}

/** Whether a test clock is active. */
export function hasMockedNow(): boolean {
  return FactoryImmutable.getInstance().hasTestNow();
}

/**
 * Converts any supported date object to a ZonedDateTime. Strings/numbers are not accepted here.
 * - CarbonBase: its own state
 * - Temporal.ZonedDateTime: as-is; Instant: UTC; PlainDateTime/PlainDate: in `fallbackTz`
 * - JS Date: its instant in `fallbackTz`
 */
export function toZdt(value: unknown, fallbackTz: CarbonTimeZone): Zdt {
  const Tp = T();
  if (value instanceof CarbonBase) return value._z;
  if (value instanceof Tp.ZonedDateTime) return value;
  if (value instanceof Tp.Instant) return value.toZonedDateTimeISO('UTC');
  if (value instanceof Tp.PlainDateTime) return value.toZonedDateTime(fallbackTz.temporalId, { disambiguation: 'compatible' });
  if (value instanceof Tp.PlainDate) return value.toZonedDateTime({ timeZone: fallbackTz.temporalId });
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw new InvalidFormatError('Invalid JS Date given.');
    return Tp.Instant.fromEpochMilliseconds(value.getTime()).toZonedDateTimeISO(fallbackTz.temporalId);
  }
  throw new InvalidTypeError(`Unsupported date input: ${Object.prototype.toString.call(value)}`);
}

/** The PHP-style timezone of a date object (Carbon keeps its own, Temporal ids are wrapped). */
export function tzOf(value: unknown, fallbackTz: CarbonTimeZone): CarbonTimeZone {
  if (value instanceof CarbonBase) return value._tz;
  const Tp = T();
  if (value instanceof Tp.ZonedDateTime) return new CarbonTimeZone(value.timeZoneId);
  if (value instanceof Tp.Instant) return new CarbonTimeZone('UTC');
  return fallbackTz;
}

export function isDateObject(value: unknown): boolean {
  if (value instanceof CarbonBase || value instanceof Date) return true;
  const Tp = T();
  return value instanceof Tp.ZonedDateTime || value instanceof Tp.Instant || value instanceof Tp.PlainDateTime || value instanceof Tp.PlainDate;
}

/** Carbon createFromTimestampUTC() core: timestamp → ZonedDateTime in "+00:00". */
export function zdtFromTimestamp(timestamp: number | string | bigint): { z: Zdt; tz: CarbonTimeZone } {
  const tz = new CarbonTimeZone('+00:00');
  const [seconds, micro] = integerAndDecimalParts(timestamp, 6);
  const ns = BigInt(seconds) * 1_000_000_000n + BigInt(micro) * 1000n;
  return { z: fromEpochNs(ns, tz), tz };
}

/**
 * Carbon getIntegerAndDecimalParts(): splits a timestamp (int, float or numeric string) into an
 * integer part and a decimal part scaled to `decimals` digits (sign applied to both).
 */
export function integerAndDecimalParts(value: number | string | bigint, decimals = 6): [number, number] {
  if (typeof value === 'bigint') return [Number(value), 0];
  let str: string;
  if (typeof value === 'number') {
    str = value.toFixed(decimals);
  } else {
    const trimmed = value.trim();
    str = /^[+-]?(\d+\.?\d*|\.\d+)[eE][+-]?\d+$/.test(trimmed) ? Number(trimmed).toFixed(decimals) : trimmed;
  }
  const sign = str.startsWith('-') ? -1 : 1;
  let integer = 0;
  let decimal = 0;
  for (const chunk of str.split(/[^\d.]+/)) {
    if (chunk === '') continue;
    const [intPart = '', decPart = ''] = chunk.split('.');
    integer += intPart === '' ? 0 : Number.parseInt(intPart, 10);
    decimal += decPart === '' ? 0 : Number(`0.${decPart}`);
  }
  const overflow = Math.floor(decimal);
  integer += overflow;
  decimal -= overflow;
  return [sign * integer, decimal === 0 ? 0 : sign * Math.round(decimal * 10 ** decimals)];
}

/** Carbon's constructor semantics. */
export function constructFrom(
  _cls: CarbonClass,
  time: unknown,
  timezone: TimeZoneInput | null | undefined,
): { _z: Zdt; _tz: CarbonTimeZone; _local: LocalSettings } {
  let tz = CarbonTimeZone.instance(timezone ?? null);
  let input: unknown = time;
  if (input instanceof Month) {
    input = `${input.name} 1`;
  } else if (input instanceof WeekDay) {
    input = input.name;
  } else if (input !== null && input !== undefined && typeof input === 'object') {
    // DateTimeInterface: re-read "Y-m-d H:i:s.u" in the (given or own) timezone, like Carbon
    const ownTz = tzOf(input, defaultTimezoneObject());
    let z = toZdt(input, ownTz);
    let targetTz = ownTz;
    if (tz !== null) {
      z = z.withTimeZone(tz.temporalId);
      targetTz = tz;
    }
    const w = wallOf(z);
    return { _z: fromWall({ ...w, nanosecond: 0 }, targetTz), _tz: targetTz, _local: EMPTY_LOCAL };
  }

  if (typeof input === 'string' && input.startsWith('@')) {
    const r = zdtFromTimestamp(input.slice(1));
    return { _z: r.z, _tz: r.tz, _local: EMPTY_LOCAL };
  }
  if (typeof input === 'number' || typeof input === 'bigint' || (typeof input === 'string' && isNumericString(input) && !/^\d{1,14}$/.test(input))) {
    const r = zdtFromTimestamp(input as number | string);
    return { _z: r.z, _tz: r.tz, _local: EMPTY_LOCAL };
  }

  const str = input === null || input === undefined ? 'now' : String(input);
  const isNow = str === '' || str === 'now';
  // Carbon mockConstructorParameters(): with a test clock, "now" and relative strings are applied to the
  // mocked now with modify() and re-read as "Y-m-d H:i:s.u" in the target timezone (a timezone written in
  // the string is therefore not kept), exactly as Carbon does.
  if (hasMockedNow() && (isNow || hasRelativeKeywords(str))) {
    const targetTz = tz ?? defaultTimezoneObject();
    let mock = nowFor(targetTz);
    if (!isNow) mock = modifyWithString(mock, targetTz, str).zdt;
    const w = wallOf(mock);
    return { _z: fromWall({ ...w, nanosecond: 0 }, targetTz), _tz: targetTz, _local: EMPTY_LOCAL };
  }
  const outcome = constructFromString(str === '' ? 'now' : str, tz ?? defaultTimezoneObject(), nowFor);
  tz = outcome.tz;
  return { _z: outcome.zdt, _tz: tz, _local: EMPTY_LOCAL };
}

/** PHP is_numeric() for strings. */
export function isNumericString(s: string): boolean {
  return /^\s*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?\s*$/.test(s);
}

_installConstructFrom(constructFrom);
