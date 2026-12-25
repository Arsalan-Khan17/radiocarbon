/**
 * Port of PHP DateTime::createFromFormat() (timelib_parse_from_format) and getLastErrors().
 *
 * Format characters: d j D l S z m n M F y Y X x a A g h G H i s u v e O P p T U, whitespace,
 * # ; : / . , - ( ) ! | + \ * ?, other characters must match literally.
 * After scanning: unset time parts are zeroed when any time part was given; out-of-range dates
 * and times only produce *warnings* and overflow (2021-02-30 → 2021-03-02), as in PHP.
 */
import type { CarbonTimeZone } from '../timezone/CarbonTimeZone.js';
import { daysInMonth, normalizeFields } from '../core/calendar.js';
import { fromWall, wallOf, fromEpochNs, type Zdt } from '../core/wall.js';
import { scan, UNSET, type TimelibTime } from './timelib/scanner.js';
import { CarbonTimeZone as TZ } from '../timezone/CarbonTimeZone.js';
import { dayOfWeek } from '../core/calendar.js';

export interface LastErrors {
  warning_count: number;
  warnings: Record<number, string>;
  error_count: number;
  errors: Record<number, string>;
}

const isSet = (n: number) => !Number.isNaN(n);

interface FState {
  y: number; m: number; d: number; h: number; i: number; s: number; us: number;
  zone: CarbonTimeZone | null;
  haveDate: boolean;
  haveTime: boolean;
  relS: number;
  weekday: number | null;
  epoch: boolean;
}

const MONTHS: Record<string, number> = {
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
  jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
  i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12,
};
const DAYS: Record<string, number> = {
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
  sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6,
};

export interface FromFormatResult {
  zdt: Zdt | null;
  tz: CarbonTimeZone | null;
  lastErrors: LastErrors;
}

/**
 * @param nowFor returns "now" in a timezone (clock-aware)
 * @param mockTz  when a test clock is active, Carbon uses the mock's timezone if none is given
 */
export function createFromFormat(
  format: string,
  input: string,
  timezone: CarbonTimeZone | null,
  defaultTz: CarbonTimeZone,
  nowFor: (tz: CarbonTimeZone) => Zdt,
  mock = false,
): FromFormatResult {
  const errors: Record<number, string> = {};
  const warnings: Record<number, string> = {};
  let errorCount = 0;
  let warningCount = 0;
  const err = (pos: number, msg: string) => {
    if (errors[pos] === undefined) errors[pos] = msg; else errors[pos] = msg;
    errorCount++;
  };
  const warn = (pos: number, msg: string) => {
    warnings[pos] = msg;
    warningCount++;
  };

  const st: FState = { y: UNSET, m: UNSET, d: UNSET, h: UNSET, i: UNSET, s: UNSET, us: UNSET, zone: null, haveDate: false, haveTime: false, relS: 0, weekday: null, epoch: false };
  // Carbon rawCreateFromFormat() with a test clock prepends "Y-m-d H:i:s.u " of the mock (time
  // zeroed when the format has time characters) unless the format contains an unescaped ! or |.
  if (mock && !/(?<!\\)(?:\\{2})*[!|]/.test(format)) {
    const seedTz = timezone ?? defaultTz;
    const m = wallOf(nowFor(seedTz));
    const zeroTime = /[HhGgisvuB]/.test(format);
    st.y = m.year; st.m = m.month; st.d = m.day;
    st.h = zeroTime ? 0 : m.hour; st.i = zeroTime ? 0 : m.minute; st.s = zeroTime ? 0 : m.second; st.us = zeroTime ? 0 : m.microsecond;
    st.haveDate = true;
  }
  let p = 0;
  let f = 0;
  let allowExtra = false;
  const ch = () => input[p] ?? '';
  const isDigit = (c: string) => c >= '0' && c <= '9';

  const getNr = (maxLen: number): [number, number] => {
    // timelib_get_nr skips leading non-digits? No: TIMELIB_CHECK_NUMBER already required a digit.
    let str = '';
    while (p < input.length && isDigit(ch()) && str.length < maxLen) {
      str += ch();
      p++;
    }
    return [str === '' ? UNSET : Number(str), str.length];
  };
  const checkNumber = (begin: number): boolean => {
    if (!isDigit(ch())) {
      err(begin, 'Unexpected data found.');
      return false;
    }
    return true;
  };
  const resetFields = () => {
    st.y = 1970; st.m = 1; st.d = 1; st.h = 0; st.i = 0; st.s = 0; st.us = 0; st.zone = null;
    st.relS = 0; st.weekday = null; st.epoch = false;
  };
  const resetUnset = () => {
    if (!isSet(st.y)) st.y = 1970;
    if (!isSet(st.m)) st.m = 1;
    if (!isSet(st.d)) st.d = 1;
    if (!isSet(st.h)) st.h = 0;
    if (!isSet(st.i)) st.i = 0;
    if (!isSet(st.s)) st.s = 0;
    if (!isSet(st.us)) st.us = 0;
  };

  while (f < format.length && p < input.length) {
    const begin = p;
    const fc = format[f] as string;
    switch (fc) {
      case 'D':
      case 'l': {
        const m = /^[A-Za-z]+/.exec(input.slice(p));
        const dow = m ? DAYS[m[0].toLowerCase()] : undefined;
        if (dow === undefined) {
          err(begin, 'A textual day could not be found');
        } else {
          p += (m as RegExpExecArray)[0].length;
          st.weekday = dow;
        }
        break;
      }
      case 'd':
      case 'j': {
        if (!checkNumber(begin)) break;
        const [v] = getNr(2);
        st.d = v;
        st.haveDate = true;
        break;
      }
      case 'S':
        if (/^(st|nd|rd|th)/i.test(input.slice(p, p + 2))) p += 2;
        break;
      case 'z': {
        if (!checkNumber(begin)) break;
        if (!isSet(st.y)) err(begin, "A 'day of year' can only come after a year has been found");
        const [v] = getNr(3);
        if (isSet(st.y)) {
          st.haveDate = true;
          st.m = 1;
          st.d = v + 1;
          const n = normalizeFields(st.y, st.m, st.d, 0, 0, 0, 0);
          st.y = n.year; st.m = n.month; st.d = n.day;
        }
        break;
      }
      case 'm':
      case 'n': {
        if (!checkNumber(begin)) break;
        st.m = getNr(2)[0];
        st.haveDate = true;
        break;
      }
      case 'M':
      case 'F': {
        while (ch() === ' ' || ch() === '\t' || ch() === '-' || ch() === '.' || ch() === '/') p++;
        const m = /^[A-Za-z]+/.exec(input.slice(p));
        const mo = m ? MONTHS[m[0].toLowerCase()] : undefined;
        if (mo === undefined) {
          err(begin, 'A textual month could not be found');
        } else {
          p += (m as RegExpExecArray)[0].length;
          st.m = mo;
          st.haveDate = true;
        }
        break;
      }
      case 'y': {
        if (!checkNumber(begin)) break;
        const [v, len] = getNr(2);
        st.y = len < 4 && v < 100 ? (v < 70 ? v + 2000 : v + 1900) : v;
        st.haveDate = true;
        break;
      }
      case 'Y': {
        if (!checkNumber(begin)) break;
        st.y = getNr(4)[0];
        st.haveDate = true;
        break;
      }
      case 'X':
      case 'x': {
        let sign = 1;
        if (ch() === '+' || ch() === '-') {
          if (ch() === '-') sign = -1;
          p++;
        }
        if (!checkNumber(begin)) break;
        st.y = sign * getNr(19)[0];
        st.haveDate = true;
        break;
      }
      case 'g':
      case 'h': {
        if (!checkNumber(begin)) break;
        st.h = getNr(2)[0];
        if (st.h > 12) {
          err(begin, 'Hour cannot be higher than 12');
          break;
        }
        st.haveTime = true;
        break;
      }
      case 'G':
      case 'H': {
        if (!checkNumber(begin)) break;
        st.h = getNr(2)[0];
        st.haveTime = true;
        break;
      }
      case 'a':
      case 'A': {
        if (!isSet(st.h)) {
          err(begin, 'Meridian can only come after an hour has been found');
          break;
        }
        const m = /^([AaPp])\.?[Mm]\.?/.exec(input.slice(p));
        if (!m) {
          err(begin, 'A meridian could not be found');
          break;
        }
        p += m[0].length;
        const pm = /[Pp]/.test(m[1] as string);
        st.haveTime = true;
        if (st.h !== 12) {
          st.h += pm ? 12 : 0;
        } else if (!pm) {
          st.h = 0;
        }
        break;
      }
      case 'i': {
        if (!checkNumber(begin)) break;
        const [v, len] = getNr(2);
        if (len !== 2) {
          err(begin, 'A two digit minute could not be found');
          break;
        }
        st.haveTime = true;
        st.i = v;
        break;
      }
      case 's': {
        if (!checkNumber(begin)) break;
        const [v, len] = getNr(2);
        if (len !== 2) {
          err(begin, 'A two digit second could not be found');
          break;
        }
        st.haveTime = true;
        st.s = v;
        break;
      }
      case 'u': {
        if (!checkNumber(begin)) break;
        const [v, len] = getNr(6);
        st.us = v * 10 ** (6 - len);
        break;
      }
      case 'v': {
        if (!checkNumber(begin)) break;
        const [v, len] = getNr(3);
        st.us = v * 10 ** (3 - len) * 1000;
        break;
      }
      case ' ':
        while (ch() === ' ' || ch() === '\t' || ch() === '\u00a0' || ch() === '\u202f') p++;
        break;
      case 'U': {
        if (!/[0-9+-]/.test(ch())) {
          err(begin, 'Unexpected data found.');
          break;
        }
        let sign = 1;
        while (ch() === '+' || ch() === '-') {
          if (ch() === '-') sign = -sign;
          p++;
        }
        const [v] = getNr(24);
        st.y = 1970; st.m = 1; st.d = 1; st.h = 0; st.i = 0; st.s = 0;
        st.relS += sign * v;
        st.zone = new TZ('+00:00');
        st.epoch = true;
        break;
      }
      case '#':
        if (';:/.,-()'.includes(ch())) {
          p++;
        } else {
          err(begin, 'The separation symbol ([;:/.,-]) could not be found');
        }
        break;
      case ';': case ':': case '/': case '.': case ',': case '-': case '(': case ')':
        if (ch() === fc) {
          p++;
        } else {
          err(begin, 'The separation symbol could not be found');
        }
        break;
      case '!':
        resetFields();
        break;
      case '|':
        resetUnset();
        break;
      case '+':
        allowExtra = true;
        break;
      case '\\': {
        if (f + 1 >= format.length) {
          err(begin, 'Escaped character expected');
          break;
        }
        f++;
        if (ch() === format[f]) {
          p++;
        } else {
          err(begin, 'The escaped character could not be found');
        }
        break;
      }
      case '*':
        while (p < input.length && !/[ \t.,:;/0-9-]/.test(ch())) p++;
        break;
      case '?':
        p++;
        break;
      case 'e':
      case 'P':
      case 'p':
      case 'T':
      case 'O': {
        const parsed = scanZone(input, p);
        if (parsed === null) {
          err(begin, 'The timezone could not be found in the database');
          break;
        }
        p = parsed.end;
        st.zone = parsed.zone;
        break;
      }
      default:
        if (fc !== ch()) err(begin, 'The format separator does not match');
        p++;
    }
    f++;
  }

  if (p < input.length) {
    if (allowExtra) warn(p, 'Trailing data');
    else err(p, 'Trailing data');
  }
  if (f < format.length) {
    let done = false;
    while (f < format.length && !done) {
      switch (format[f]) {
        case '!': resetFields(); break;
        case '|': resetUnset(); break;
        case '+': break;
        default:
          err(p, 'Not enough data available to satisfy format');
          done = true;
      }
      f++;
    }
  }

  // clean up: any time part set → zero the unset ones
  if (isSet(st.h) || isSet(st.i) || isSet(st.s) || isSet(st.us)) {
    if (!isSet(st.h)) st.h = 0;
    if (!isSet(st.i)) st.i = 0;
    if (!isSet(st.s)) st.s = 0;
    if (!isSet(st.us)) st.us = 0;
  }
  if (isSet(st.h) && isSet(st.i) && isSet(st.s) && !(st.h >= 0 && st.h <= 23 && st.i >= 0 && st.i <= 59 && st.s >= 0 && st.s <= 59)) {
    warn(p, 'The parsed time was invalid');
  }
  if (isSet(st.y) && isSet(st.m) && isSet(st.d) && !(st.m >= 1 && st.m <= 12 && st.d >= 1 && st.d <= daysInMonth(st.y, st.m))) {
    warn(p, 'The parsed date was invalid');
  }

  const lastErrors: LastErrors = { warning_count: warningCount, warnings, error_count: errorCount, errors };
  if (errorCount > 0) return { zdt: null, tz: null, lastErrors };

  const tz = st.zone ?? timezone ?? defaultTz;
  // timelib_fill_holes(TIMELIB_NO_CLOBBER | TIMELIB_OVERRIDE_TIME)
  const now = wallOf(nowFor(tz));
  const fields = {
    year: isSet(st.y) ? st.y : now.year,
    month: isSet(st.m) ? st.m : now.month,
    day: isSet(st.d) ? st.d : now.day,
    hour: isSet(st.h) ? st.h : now.hour,
    minute: isSet(st.i) ? st.i : now.minute,
    second: isSet(st.s) ? st.s : now.second,
    microsecond: isSet(st.us) ? st.us : now.microsecond,
  };
  if (st.weekday !== null) {
    // weekday relative with behavior 1: move forward to that weekday (today counts)
    const n = normalizeFields(fields.year, fields.month, fields.day, 0, 0, 0, 0);
    const current = dayOfWeek(n.year, n.month, n.day);
    let diff = st.weekday - current;
    if (diff <= -1) diff += 7;
    fields.day += diff;
  }
  let zdt: Zdt;
  if (st.epoch) {
    zdt = fromEpochNs(BigInt(st.relS) * 1_000_000_000n + BigInt(fields.microsecond) * 1000n, tz);
  } else {
    zdt = fromWall(fields, tz);
  }
  return { zdt, tz, lastErrors: warningCount === 0 && errorCount === 0 ? lastErrors : lastErrors };
}

/** Timezone at position (for e/O/P/p/T): reuses the timelib zone scanner. */
function scanZone(input: string, pos: number): { zone: CarbonTimeZone; end: number } | null {
  const rest = input.slice(pos);
  const m = /^(?:\(?[+-]\d{1,2}(?::?\d{2})?(?::?\d{2})?\)?|Z\b|[A-Za-z][A-Za-z0-9_/+-]*)/.exec(rest);
  if (!m) return null;
  const token = m[0];
  try {
    const t: TimelibTime = scan(`2000-01-01 00:00 ${token}`);
    if (t.errors.length || !t.zone) return null;
    return { zone: t.zone, end: pos + token.length };
  } catch {
    return null;
  }
}
