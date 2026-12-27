/**
 * Timezone arithmetic for radiocarbon/lite on Date and Intl only: no Temporal and no polyfill.
 * An instant is epoch milliseconds. A "wall" value is the local clock reading written as if it were UTC.
 */
export const DAY = 864e5;
const YEAR_1 = -62135596800000; // Intl prints years before 1 without their sign; offsets do not change back there

export const needsFull = (what: string): never => {
  throw new Error(`radiocarbon/lite does not support ${what}. Use the full library: import from 'radiocarbon'.`);
};

/** Offsets already asked for: Intl is slow and one call often needs the same instant several times. */
const known = new Map<string, number>();
const formatters: Record<string, Intl.DateTimeFormat> = {};
let defaultTimezone: string | undefined;

export const getDefaultTimezone = (): string => (defaultTimezone ??= new Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
/** Timezone used when none is given. Starts as the host's. Not shared with the full library. */
export function setDefaultTimezone(timezone: string): void {
  defaultTimezone = zoneName(timezone);
}
/** "+0530" → "+05:30", "utc" → "UTC". Throws for an unknown timezone. */
export function zoneName(timezone: string): string {
  offset(0, timezone);
  // PHP reads these as fixed offsets, Intl as places with summer time: an hour apart for half of the year
  if (/^[CEMW]ET$/i.test(timezone)) needsFull(`the timezone '${timezone}' (a city such as Europe/Paris works)`);
  return timezone.replace(/^([+-]\d\d)(\d\d)$/, '$1:$2').replace(/^utc$/i, 'UTC').replace(/^GMT[+-]0$/i, '+00:00');
}

/** Offset from UTC in milliseconds at an instant. Throws for an unknown timezone. */
export function offset(t: number, tz: string): number {
  if (/^(utc|z)$/i.test(tz)) return 0;
  const m = /^([+-])(\d\d):?(\d\d)$/.exec(tz);
  if (m) return +`${m[1]}1` * (+m[2]! * 60 + +m[3]!) * 6e4;
  let format = formatters[tz];
  if (!format) {
    try {
      format = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    } catch {
      throw new Error(`Unknown or bad timezone (${tz})`);
    }
    formatters[tz] = format;
  }
  const at = Math.floor(Math.max(t, YEAR_1 + DAY) / 1e3) * 1e3;
  const key = tz + at;
  const hit = known.get(key);
  if (hit !== undefined) return hit;
  const p: Record<string, number> = {};
  for (const { type, value } of format.formatToParts(at)) p[type] = +value;
  const result = utc(p.year!, p.month! - 1, p.day, p.hour, p.minute, p.second) - at;
  if (known.size > 999) known.clear();
  known.set(key, result);
  return result;
}

/** Date.UTC() without its special case for years 0 to 99. Fields may overflow, as in PHP. */
export const utc = (year: number, month: number, day = 1, hour = 0, minute = 0, second = 0, ms = 0): number =>
  new Date(new Date(0).setUTCFullYear(year, month, day)).setUTCHours(hour, minute, second, ms);

export const toWall = (t: number, tz: string): Date => new Date(t + offset(t, tz));

/** Wall clock to instant. A repeated hour gives its first occurrence, a skipped one moves forward (as PHP). */
export function fromWall(wall: number, tz: string): number {
  const before = wall - offset(wall - DAY, tz);
  if (+toWall(before, tz) === wall) return before;
  const after = wall - offset(wall + DAY, tz);
  return +toWall(after, tz) === wall ? after : before;
}

/** Adds calendar months, then days, to the wall clock. Days past the end of a month overflow. */
export function shift(t: number, tz: string, months: number, days: number): number {
  const w = toWall(t, tz);
  return fromWall(w.setUTCFullYear(w.getUTCFullYear(), w.getUTCMonth() + months, w.getUTCDate() + days), tz);
}

const timeOfDay = (wall: number) => ((wall % DAY) + DAY) % DAY;

/** Fractional days from a to b: the last part is measured against the real length of that day. */
export function diffDays(a: number, b: number, tzA: string, tzB: string): number {
  const tz = tzA === tzB ? tzA : 'UTC';
  const [start, end] = a <= b ? [a, b] : [b, a];
  const from = +toWall(start, tz);
  const to = +toWall(end, tz);
  let days = Math.abs(Math.floor(to / DAY) - Math.floor(from / DAY));
  if (days && timeOfDay(to) < timeOfDay(from)) days--;
  const floor = shift(start, tz, 0, days);
  const next = days + (floor <= end ? 1 : -1);
  const size = shift(start, tz, 0, next) - floor;
  const part = end - floor;
  return ((b < a ? -1 : 1) * (days * (size - part) + next * part)) / size;
}

/** Whole units plus the share of the next one, both measured in days (Carbon diffInMonths, diffInYears). */
function between(start: number, end: number, tz: string, tzEnd: string, whole: number, months: number): number {
  const floor = shift(start, tz, whole * months, 0);
  if (floor >= end) return whole;
  const done = diffDays(floor, end, tz, tzEnd);
  return whole + done / (diffDays(end, shift(start, tz, (whole + 1) * months, 0), tzEnd, tz) + done);
}

export function diffMonths(a: number, b: number, tzA: string, tzB: string): number {
  const tz = tzA === tzB ? tzA : 'UTC';
  const [from, to] = [toWall(a, tz), toWall(b, tz)];
  const inMonth = (d: Date) => +d - utc(d.getUTCFullYear(), d.getUTCMonth());
  let months = (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + to.getUTCMonth() - from.getUTCMonth();
  if (months > 0 && inMonth(from) > inMonth(to)) months--;
  else if (months < 0 && inMonth(from) < inMonth(to)) months++;
  months = Math.abs(months);
  return a <= b ? between(a, b, tz, tz, months, 1) : -between(b, a, tz, tz, months, 1);
}

export function diffYears(a: number, b: number, tzA: string, tzB: string): number {
  if (a > b) return -diffYears(b, a, tzB, tzA);
  const [from, to] = [toWall(a, tzA), toWall(b, tzA)];
  const inYear = (d: Date) => [d.getUTCMonth(), d.getUTCDate(), timeOfDay(+d)].reduce((sum, x, i) => sum * [1, 100, DAY][i]! + x, 0);
  const years = to.getUTCFullYear() - from.getUTCFullYear() - (inYear(to) < inYear(from) ? 1 : 0);
  return between(a, b, tzA, tzB, years, 12);
}

/** By comparing January with July. Good for the borrowing below; not a fact to print (Ireland, Morocco). */
function isDst(t: number, tz: string): boolean {
  const year = toWall(t, tz).getUTCFullYear();
  return offset(t, tz) > Math.min(offset(utc(year, 0), tz), offset(utc(year, 6), tz));
}

/**
 * Whole years, months, days, hours, minutes and seconds between two instants, and whether b is before a.
 * Port of src/core/timelibDiff.ts (PHP DateTime::diff) for two dates in one timezone.
 */
export function diffParts(a: number, b: number, tz: string): { parts: number[]; invert: boolean } {
  let one = toWall(a, tz);
  let two = toWall(b, tz);
  let invert = one > two;
  if (invert) [one, two, a, b] = [two, one, b, a];
  const fields = (d: Date) => [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds()];
  const start = fields(one);
  let [y, m, d, h, i, s, ms] = fields(two).map((x, k) => x - start[k]!) as [number, number, number, number, number, number, number];
  const seconds = Math.floor(b / 1e3) - Math.floor(a / 1e3);
  const change = (offset(b, tz) - offset(a, tz)) / 1e3;
  if (seconds < 0) { // the clock went back in between: later on the wall, earlier in time
    const flipped = Math.abs(i * 60 + s - change);
    h = Math.trunc(flipped / 3600);
    i = Math.trunc((flipped % 3600) / 60);
    s = flipped % 60;
    invert = !invert;
  }
  const carry = (value: number, size: number): [number, number] => [((value % size) + size) % size, Math.floor(value / size)];
  let c: number;
  [ms, c] = carry(ms, 1e3);
  [s, c] = carry(s + c, 60);
  [i, c] = carry(i + c, 60);
  [h, c] = carry(h + c, 24);
  d += c;
  // Borrowed days come from the month before the later date, or from the earlier date's own month when inverted
  const base = invert ? one : two;
  for (let k = invert ? 1 : 0; d < 0; k += invert ? 1 : -1) {
    d += new Date(utc(base.getUTCFullYear(), base.getUTCMonth() + k, 0)).getUTCDate();
    m--;
  }
  [m, c] = carry(m, 12);
  y += c;
  const [dstA, dstB] = [isDst(a, tz), isDst(b, tz)];
  if (dstA !== dstB) {
    let adjust = seconds + change < 86400;
    if (dstB) {
      // start of the current offset period, when it lies within the last day
      let low = b - DAY;
      let high = b;
      if (offset(low, tz) === offset(b, tz)) adjust = false;
      else {
        while (high - low > 1e3) {
          const middle = Math.floor((low + high) / 2e3) * 1e3;
          if (offset(middle, tz) === offset(b, tz)) high = middle;
          else low = middle;
        }
        adjust = !(a + DAY > high && a + DAY <= b) && (seconds + change) % 86400 > (b - high) / 1e3;
      }
    }
    if (adjust) {
      h -= Math.trunc(change / 3600);
      i -= Math.trunc((change % 3600) / 60);
    }
  }
  return { parts: [y, m, d, h, i, s], invert };
}
