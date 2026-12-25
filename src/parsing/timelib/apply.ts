/**
 * Applies a scanned TimelibTime to a base time, reproducing timelib:
 *  - construction (`new DateTime($s, $tz)`): timelib_fill_holes(now) then timelib_update_ts()
 *  - `DateTime::modify($s)`: php_date_modify() field copy then timelib_update_ts()
 *
 * timelib_update_ts order: do_adjust_special_early → do_adjust_relative (weekday, normalise,
 * add relative, first/last day of, normalise) → do_adjust_special (weekday counting) → local→UTC.
 */
import { InvalidFormatError } from '../../errors/index.js';
import type { CarbonTimeZone } from '../../timezone/CarbonTimeZone.js';
import { dayOfWeek, daysFromCivil, civilFromDays, normalizeFields } from '../../core/calendar.js';
import { fromWall, wallOf, type Zdt } from '../../core/wall.js';
import {
  scan, SPECIAL_DAY_OF_WEEK_IN_MONTH, SPECIAL_LAST_DAY_OF_WEEK_IN_MONTH, SPECIAL_WEEKDAY,
  type TimelibTime,
} from './scanner.js';

interface F {
  y: number;
  m: number;
  d: number;
  h: number;
  i: number;
  s: number;
  us: number;
}

const isSet = (n: number): boolean => !Number.isNaN(n);

function normalize(f: F): void {
  const n = normalizeFields(f.y, f.m, f.d, f.h, f.i, f.s, f.us);
  f.y = n.year; f.m = n.month; f.d = n.day; f.h = n.hour; f.i = n.minute; f.s = n.second; f.us = n.microsecond;
}

/** do_adjust_for_weekday() */
function adjustForWeekday(f: F, t: TimelibTime): void {
  const r = t.relative;
  const currentDow = dayOfWeek(f.y, f.m, f.d);
  if (r.weekdayBehavior === 2) {
    let weekday = r.weekday;
    if (currentDow === 0 && weekday !== 0) weekday -= 7;
    if (weekday === 0 && currentDow !== 0) weekday = 7;
    f.d -= currentDow;
    f.d += weekday;
    return;
  }
  let difference = r.weekday - currentDow;
  if ((r.d < 0 && difference < 0) || (r.d >= 0 && difference <= -r.weekdayBehavior)) {
    difference += 7;
  }
  if (r.weekday >= 0) {
    f.d += difference;
  } else {
    f.d -= 7 - (Math.abs(r.weekday) - currentDow);
  }
  r.haveWeekdayRelative = false;
}

/**
 * do_adjust_special_weekday(): "+N weekdays". Implemented as weekday stepping; verified against
 * PHP fixtures (tests/fixtures/cases/parse-relative.json).
 */
function adjustSpecialWeekday(f: F, amount: number): void {
  let days = daysFromCivil(f.y, f.m, f.d);
  const isWeekend = (d: number) => {
    const dow = (((d + 4) % 7) + 7) % 7;
    return dow === 0 || dow === 6;
  };
  if (amount === 0) {
    while (isWeekend(days)) days++;
  } else {
    const step = amount > 0 ? 1 : -1;
    let left = Math.abs(amount);
    while (left > 0) {
      days += step;
      if (!isWeekend(days)) left--;
    }
  }
  const c = civilFromDays(days);
  f.y = c.year; f.m = c.month; f.d = c.day;
}

/** timelib_update_ts() field phase (everything before the local→UTC conversion). */
function updateFields(f: F, t: TimelibTime): void {
  const r = t.relative;
  // do_adjust_special_early
  if (r.haveSpecialRelative) {
    if (r.specialType === SPECIAL_DAY_OF_WEEK_IN_MONTH) {
      f.d = 1;
      f.m += r.m;
      r.m = 0;
    } else if (r.specialType === SPECIAL_LAST_DAY_OF_WEEK_IN_MONTH) {
      f.d = 1;
      f.m += r.m + 1;
      r.m = 0;
    }
  }
  normalize(f);
  // do_adjust_relative
  if (r.haveWeekdayRelative) adjustForWeekday(f, t);
  normalize(f);
  if (t.haveRelative) {
    f.us += r.us;
    f.s += r.s;
    f.i += r.i;
    f.h += r.h;
    f.d += r.d;
    f.m += r.m;
    f.y += r.y;
  }
  if (r.firstLastDayOf === 1) {
    f.d = 1;
  } else if (r.firstLastDayOf === 2) {
    f.d = 0;
    f.m++;
  }
  normalize(f);
  // do_adjust_special
  if (r.haveSpecialRelative && r.specialType === SPECIAL_WEEKDAY) {
    adjustSpecialWeekday(f, r.specialAmount);
  }
  normalize(f);
}

export function formatErrors(input: string, t: TimelibTime): string {
  const e = t.errors[0];
  if (!e) return '';
  return `Failed to parse time string (${input}) at position ${e.position} (${e.char}): ${e.message}`;
}

export interface ParseOutcome {
  zdt: Zdt;
  tz: CarbonTimeZone;
  hadZone: boolean;
}

/**
 * `new DateTime($input, $tz)` semantics. `nowFor(tz)` returns the current time in a timezone
 * (from the active clock). `defaultTz` is the timezone used when the string has none.
 */
export function constructFromString(input: string, defaultTz: CarbonTimeZone, nowFor: (tz: CarbonTimeZone) => Zdt): ParseOutcome {
  const t = scan(input);
  if (t.errors.length) {
    throw new InvalidFormatError(`DateTime::__construct(): ${formatErrors(input, t)}`);
  }
  const tz = t.zone ?? defaultTz;
  const now = wallOf(nowFor(tz));
  // timelib_fill_holes(TIMELIB_NO_CLOBBER)
  if (t.haveDate && !t.haveTime) {
    t.h = 0; t.i = 0; t.s = 0; t.us = 0;
  }
  const f: F = {
    y: isSet(t.y) ? t.y : now.year,
    m: isSet(t.m) ? t.m : now.month,
    d: isSet(t.d) ? t.d : now.day,
    h: isSet(t.h) ? t.h : now.hour,
    i: isSet(t.i) ? t.i : now.minute,
    s: isSet(t.s) ? t.s : now.second,
    // timelib_fill_holes: unset µs come from now; HAVE_TIME/UNHAVE_TIME macros set 0 explicitly
    us: isSet(t.us) ? t.us : now.microsecond,
  };
  updateFields(f, t);
  const zdt = fromWall({ year: f.y, month: f.m, day: f.d, hour: f.h, minute: f.i, second: f.s, microsecond: f.us }, tz);
  return { zdt, tz, hadZone: t.zone !== null };
}

/**
 * `DateTime::modify($input)` semantics (php_date_modify). Returns null-free result or throws
 * InvalidFormatError (Carbon converts PHP's warning+false into an exception).
 */
export function modifyWithString(base: Zdt, baseTz: CarbonTimeZone, input: string): { zdt: Zdt; tz: CarbonTimeZone } {
  const t = scan(input);
  if (t.errors.length) {
    throw new InvalidFormatError(`DateTime::modify(): ${formatErrors(input, t)}`);
  }
  const w = wallOf(base);
  const f: F = { y: w.year, m: w.month, d: w.day, h: w.hour, i: w.minute, s: w.second, us: w.microsecond };
  if (isSet(t.y)) f.y = t.y;
  if (isSet(t.m)) f.m = t.m;
  if (isSet(t.d)) f.d = t.d < 1 ? 1 : t.d;
  if (isSet(t.h)) {
    f.h = t.h;
    if (isSet(t.i)) {
      f.i = t.i;
      f.s = isSet(t.s) ? t.s : 0;
    } else {
      f.i = 0;
      f.s = 0;
    }
  }
  if (isSet(t.us)) f.us = t.us;
  let tz = baseTz;
  if (t.isTimestamp && t.zone) tz = t.zone;
  updateFields(f, t);
  return { zdt: fromWall({ year: f.y, month: f.m, day: f.d, hour: f.h, minute: f.i, second: f.s, microsecond: f.us }, tz), tz };
}

/** Carbon hasRelativeKeywords() helper: does the string contain relative parts? */
export function scanHasRelative(input: string): boolean {
  const t = scan(input);
  return t.haveRelative;
}

export { scan };
