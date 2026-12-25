/**
 * Wall-clock ↔ instant primitives with PHP (timelib) semantics.
 *
 * - Local wall time → instant uses Temporal `disambiguation: 'compatible'`, which matched PHP for
 *   the measured gap/overlap cases (TECHNICAL-DECISIONS D-08).
 * - `addWall` reproduces timelib_add_wall(): the y/m/d part of an interval is applied to wall-clock
 *   fields (with PHP day overflow), then the h/i/s/µs part is applied to the instant.
 * - `subWall` reproduces timelib_sub_wall(): time part first, then the date part.
 */
import { T, type Temporal } from '../engine/index.js';
import type { CarbonTimeZone } from '../timezone/CarbonTimeZone.js';
import { normalizeFields } from './calendar.js';

export type Zdt = Temporal.ZonedDateTime;

export interface WallFields {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  microsecond: number;
  nanosecond?: number;
}

/** Microsecond part (0..999999) of a ZonedDateTime. */
export function microOf(z: Zdt): number {
  return z.millisecond * 1000 + z.microsecond;
}

export function wallOf(z: Zdt): Required<WallFields> {
  return {
    year: z.year,
    month: z.month,
    day: z.day,
    hour: z.hour,
    minute: z.minute,
    second: z.second,
    microsecond: microOf(z),
    nanosecond: z.nanosecond,
  };
}

/** Builds a ZonedDateTime from (possibly overflowing) wall fields in the given timezone. */
export function fromWall(f: WallFields, tz: CarbonTimeZone): Zdt {
  const n = normalizeFields(f.year, f.month, f.day, f.hour, f.minute, f.second, f.microsecond, f.nanosecond ?? 0);
  const pdt = new (T().PlainDateTime)(
    n.year, n.month, n.day, n.hour, n.minute, n.second,
    Math.floor(n.microsecond / 1000), n.microsecond % 1000, n.nanosecond,
  );
  return pdt.toZonedDateTime(tz.temporalId, { disambiguation: 'compatible' });
}

/** Instant (epoch ns) → ZonedDateTime in tz. */
export function fromEpochNs(ns: bigint, tz: CarbonTimeZone): Zdt {
  return T().Instant.fromEpochNanoseconds(ns).toZonedDateTimeISO(tz.temporalId);
}

export interface WallInterval {
  y: number;
  m: number;
  d: number;
  h: number;
  i: number;
  s: number;
  /** microseconds */
  f: number;
  invert: boolean;
}

function secondsPartNs(iv: WallInterval): bigint {
  return (BigInt(iv.h) * 3600n + BigInt(iv.i) * 60n + BigInt(iv.s)) * 1_000_000_000n + BigInt(Math.round(iv.f)) * 1000n;
}

/** timelib_add_wall(): date part on wall clock (with overflow), then time part on the instant. */
export function addWall(z: Zdt, iv: WallInterval, tz: CarbonTimeZone): Zdt {
  const bias = iv.invert ? -1 : 1;
  let r = z;
  if (iv.y || iv.m || iv.d) {
    const w = wallOf(r);
    r = fromWall({ ...w, year: w.year + bias * iv.y, month: w.month + bias * iv.m, day: w.day + bias * iv.d }, tz);
  }
  const ns = secondsPartNs(iv);
  if (ns !== 0n) {
    r = fromEpochNs(r.epochNanoseconds + (bias === 1 ? ns : -ns), tz);
  }
  return r;
}

/** timelib_sub_wall(): time part on the instant first, then date part on wall clock. */
export function subWall(z: Zdt, iv: WallInterval, tz: CarbonTimeZone): Zdt {
  const bias = iv.invert ? -1 : 1;
  let r = z;
  const ns = secondsPartNs(iv);
  if (ns !== 0n) {
    r = fromEpochNs(r.epochNanoseconds - (bias === 1 ? ns : -ns), tz);
  }
  if (iv.y || iv.m || iv.d) {
    const w = wallOf(r);
    r = fromWall({ ...w, year: w.year - bias * iv.y, month: w.month - bias * iv.m, day: w.day - bias * iv.d }, tz);
  }
  return r;
}
