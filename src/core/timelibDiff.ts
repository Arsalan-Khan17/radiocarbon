/**
 * Port of timelib_diff() (PHP DateTime::diff) — TECHNICAL-DECISIONS D-11.
 *
 * Produces PHP DateInterval components y m d h i s us + invert + days. Day borrowing and the DST
 * corrections follow timelib's interval.c; the borrowing direction was calibrated against PHP 8.5.13
 * (see docs/research/measured-behaviours.md §1b) and is verified by tests/fixtures/cases/interval.json.
 */
import type { CarbonTimeZone } from '../timezone/CarbonTimeZone.js';
import { daysInMonth, daysFromCivil } from './calendar.js';
import { microOf, type Zdt } from './wall.js';
import { isDst } from '../format/php.js';

export interface RelTime {
  y: number;
  m: number;
  d: number;
  h: number;
  i: number;
  s: number;
  us: number;
  invert: 0 | 1;
  days: number | false;
}

interface T {
  z: Zdt;
  tz: CarbonTimeZone;
  y: number; m: number; d: number; h: number; i: number; s: number; us: number;
  sse: number;
  off: number;
  dst: boolean;
}

function view(z: Zdt, tz: CarbonTimeZone): T {
  return {
    z, tz,
    y: z.year, m: z.month, d: z.day, h: z.hour, i: z.minute, s: z.second, us: microOf(z),
    sse: Math.floor(z.epochMilliseconds / 1000),
    off: Math.round(z.offsetNanoseconds / 1e9),
    dst: isDst(z, tz),
  };
}

const sameZone = (a: T, b: T) => a.tz.getType() === 3 && b.tz.getType() === 3 && a.tz.getName() === b.tz.getName();

/** do_range_limit(start, end, adj, a, b) */
function rangeLimit(start: number, end: number, adj: number, a: number, b: number): [number, number] {
  if (a < start) {
    const k = Math.floor((start - a - 1) / adj) + 1;
    b -= k;
    a += adj * k;
  }
  if (a >= end) {
    const k = Math.floor(a / adj);
    b += k;
    a -= adj * k;
  }
  return [a, b];
}

/** timelib_diff_days() */
export function diffDays(one: T, two: T): number {
  if (sameZone(one, two)) {
    const [earliest, latest] = one.sse < two.sse || (one.sse === two.sse && one.us <= two.us) ? [one, two] : [two, one];
    const hour = (t: T) => t.h + t.i / 60 + t.s / 3600 + t.us / 3_600_000_000;
    let days = Math.abs(daysFromCivil(earliest.y, earliest.m, earliest.d) - daysFromCivil(latest.y, latest.m, latest.d));
    if (hour(latest) < hour(earliest) && days > 0) days--;
    return days;
  }
  return Math.trunc(Math.abs((one.sse - two.sse) / 86400));
}

function sortOldToNew(one: T, two: T): [T, T, 0 | 1] {
  if (sameZone(one, two)) {
    const a = [one.y, one.m, one.d, one.h, one.i, one.s, one.us];
    const b = [two.y, two.m, two.d, two.h, two.i, two.s, two.us];
    for (let k = 0; k < a.length; k++) {
      if ((a[k] as number) !== (b[k] as number)) return (a[k] as number) > (b[k] as number) ? [two, one, 1] : [one, two, 0];
    }
    return [one, two, 0];
  }
  if (one.sse > two.sse || (one.sse === two.sse && one.us > two.us)) return [two, one, 1];
  return [one, two, 0];
}

/** timelib_do_rel_normalize() with the calibrated day-borrowing rule. */
function relNormalize(base: T, rt: RelTime): void {
  [rt.us, rt.s] = rangeLimit(0, 1_000_000, 1_000_000, rt.us, rt.s);
  [rt.s, rt.i] = rangeLimit(0, 60, 60, rt.s, rt.i);
  [rt.i, rt.h] = rangeLimit(0, 60, 60, rt.i, rt.h);
  [rt.h, rt.d] = rangeLimit(0, 24, 24, rt.h, rt.d);
  [rt.m, rt.y] = rangeLimit(0, 12, 12, rt.m, rt.y);
  let year = base.y;
  let month = base.m;
  if (!rt.invert) {
    while (rt.d < 0) {
      month--;
      if (month < 1) {
        month += 12;
        year--;
      }
      rt.d += daysInMonth(year, month);
      rt.m--;
    }
  } else {
    while (rt.d < 0) {
      rt.d += daysInMonth(year, month);
      rt.m--;
      month++;
      if (month > 12) {
        month -= 12;
        year++;
      }
    }
  }
  [rt.m, rt.y] = rangeLimit(0, 12, 12, rt.m, rt.y);
}

/** Offset and start (epoch s) of the offset period containing `epochSeconds` in tz. */
function offsetInfo(tz: CarbonTimeZone, ref: Zdt, epochSeconds: number): { offset: number; transition: number } {
  const instant = ref.toInstant().add({ seconds: epochSeconds - Math.floor(ref.epochMilliseconds / 1000) });
  const zz = instant.toZonedDateTimeISO(tz.temporalId);
  const prev = zz.add({ nanoseconds: 1 }).getTimeZoneTransition('previous');
  return { offset: Math.round(zz.offsetNanoseconds / 1e9), transition: prev ? Math.floor(prev.epochMilliseconds / 1000) : Number.MIN_SAFE_INTEGER };
}

const DAY = 86400;
const HOUR = 3600;

export function timelibDiff(z1: Zdt, tz1: CarbonTimeZone, z2: Zdt, tz2: CarbonTimeZone): RelTime {
  const [one, two, invert] = sortOldToNew(view(z1, tz1), view(z2, tz2));
  const rt: RelTime = { y: two.y - one.y, m: two.m - one.m, d: two.d - one.d, h: two.h - one.h, i: two.i - one.i, s: two.s - one.s, us: two.us - one.us, invert, days: 0 };

  if (sameZone(one, two)) {
    let dstCorr = two.off - one.off;
    rt.days = diffDays(one, two);
    if (two.sse < one.sse) {
      const flipped = Math.abs(rt.i * 60 + rt.s - dstCorr);
      rt.h = Math.trunc(flipped / HOUR);
      rt.i = Math.trunc((flipped - rt.h * HOUR) / 60);
      rt.s = flipped % 60;
      rt.invert = rt.invert ? 0 : 1;
    }
    relNormalize(rt.invert ? one : two, rt);
    if (one.dst && !two.dst) {
      if (two.sse - one.sse + dstCorr < DAY) {
        rt.h -= Math.trunc(dstCorr / HOUR);
        rt.i -= Math.trunc((dstCorr % HOUR) / 60);
      }
    } else if (!one.dst && two.dst) {
      // calibrated: the transition lookup uses two's own instant (NY and Sydney fixtures)
      const info = offsetInfo(two.tz, two.z, two.sse);
      if (
        !(one.sse + DAY > info.transition && one.sse + DAY <= two.sse) &&
        two.sse >= info.transition &&
        ((two.sse - one.sse + dstCorr) % DAY) > (two.sse - info.transition)
      ) {
        rt.h -= Math.trunc(dstCorr / HOUR);
        rt.i -= Math.trunc((dstCorr % HOUR) / 60);
      }
    } else if (two.sse - one.sse >= DAY) {
      const info = offsetInfo(two.tz, two.z, two.sse);
      dstCorr = one.off - info.offset;
      if (two.sse >= info.transition - dstCorr && two.sse < info.transition) {
        rt.d--;
        rt.h = 24;
      }
    }
    return rt;
  }

  if (one.tz.getType() !== 3 && one.dst) rt.h += 1;
  if (two.tz.getType() !== 3 && two.dst) rt.h -= 1;
  rt.s = rt.s - two.off + one.off;
  rt.days = diffDays(one, two);
  relNormalize(rt.invert ? one : two, rt);
  return rt;
}
