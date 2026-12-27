/**
 * radiocarbon/lite: the part of Carbon that web pages use, in a few KiB.
 *
 * Same names, arguments and results as the full library for what it covers, on Date and Intl alone.
 * It has millisecond precision, and no periods, intervals, macros or phrases such as "next friday".
 * What it does not support throws; it never returns a guess. See docs/LITE.md.
 */
import { DAY, diffDays, diffMonths, diffParts, diffYears, fromWall, getDefaultTimezone, needsFull, offset, setDefaultTimezone, shift, toWall, utc, zoneName } from './zone.js';
import { altNumber, choose, DAYS, message, MONTHS, normalizeLocale, ordinalSuffix } from './locale.js';
import { pinClassName } from '../core/classNames.js';
import type { GeneratedMethods } from './methods.js';

export { getDefaultTimezone, setDefaultTimezone };

/** ISO-like text ("2026-03-29", "2026-03-29T01:30:00Z"), a Date, a date of either library, or nothing for now. */
export type DateInput = string | Date | Base | { valueOf(): number; tzName(): string } | null | undefined;
export type Unit = 'millisecond' | 'second' | 'minute' | 'hour' | 'day' | 'week' | 'weekday' | 'month' | 'quarter' | 'year' | 'decade' | 'century' | 'millennium';
export type UnitInput = Unit | `${Exclude<Unit, 'century' | 'millennium'>}s` | 'centuries' | 'millennia';
export interface HumanDiffOptions {
  /** The date to compare with. Default: now. */
  other?: DateInput;
  /** 0 automatic, 1 no "ago" or "before", 2 relative to now, 3 relative to the other date. */
  syntax?: number | null;
  /** "3h" in place of "3 hours", where the language has short units. */
  short?: boolean;
  /** How many units to show. Default 1; -1 for all. */
  parts?: number;
  /** true: the language's own list ("1 day, 2 hours and 5 minutes"); or a separator; or [separator, last separator]. */
  join?: boolean | string | [string, string];
  /** "an hour ago" in place of "1 hour ago". */
  aUnit?: boolean;
}

/** Fixed units in milliseconds, whole days and whole months. */
const MS: Record<string, number> = { millisecond: 1, second: 1e3, minute: 6e4, hour: 36e5 };
const IN_DAYS: Record<string, number> = { day: 1, week: 7 };
const IN_MONTHS: Record<string, number> = { month: 1, quarter: 3, year: 12, decade: 120, century: 1200, millennium: 12000 };
const HUMAN = 'year month week day hour minute second'.split(' ');
const SHORT = 'y m w d h min s'.split(' ');
const pad = (n: number, length = 2) => (n < 0 ? '-' : '') + String(Math.abs(n)).padStart(length, '0');
const single = (unit: string) => unit.toLowerCase().replace(/ies$/, 'y').replace(/ia$/, 'ium').replace(/s$/, '');
/** Carbon works to the microsecond: rounded there, then cut to the millisecond. */
const wholeMs = (ms: number) => Math.floor(Math.round(ms * 1e3) / 1e3);

let testNow: Base | null = null;
let defaultLocale = 'en';

type Constructor<T> = new (date?: DateInput, timezone?: string | null) => T;

class Base {
  /** @internal epoch milliseconds */ declare _t: number;
  /** @internal timezone name */ declare _z: string;
  /** @internal language */ declare _l: string;
  /** @internal changes itself instead of returning a new date */ declare _mutable: boolean;

  constructor(date?: DateInput, timezone?: string | null) {
    let tz = timezone ?? getDefaultTimezone();
    let t: number;
    this._l = defaultLocale;
    if (date === null || date === undefined || date === '' || date === 'now') {
      t = testNow ? testNow._t : Date.now();
      if (testNow) tz = timezone ?? testNow._z;
    } else if (typeof date === 'string') {
      const m = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])(?:[T ]([01]\d|2[0-4]):([0-5]\d)(?::([0-5]\d)(?:[.,](\d{1,9}))?)?)?\s*(Z|[+-]\d\d:?\d\d)?$/i.exec(date.trim());
      if (!m || (m[4] === '24' && +`${m[5]}${m[6] ?? ''}`)) return needsFull(`reading the date '${date}'`);
      const zone = m[8]?.toUpperCase();
      if (zone) tz = zone;
      const n = (k: number) => +(m[k] ?? 0);
      t = fromWall(utc(n(1), n(2) - 1, n(3), n(4), n(5), n(6), +(m[7] ?? '').padEnd(3, '0').slice(0, 3)), tz);
    } else {
      t = +date;
      if (Number.isNaN(t) || typeof date !== 'object') throw new Error(`Invalid date (${String(date)})`);
      if ('tzName' in date) tz = timezone ?? date.tzName();
      if (date instanceof Base) this._l = date._l;
    }
    this._t = t;
    this._z = zoneName(tz);
  }

  static now<T>(this: Constructor<T>, timezone?: string | null): T { return new this(null, timezone); }
  static parse<T>(this: Constructor<T>, date?: DateInput, timezone?: string | null): T { return new this(date, timezone); }
  static today<T extends Base>(this: Constructor<T>, timezone?: string | null): T { return new this(null, timezone).startOf('day'); }
  static tomorrow<T extends Base>(this: Constructor<T>, timezone?: string | null): T { return new this(null, timezone).add(1, 'day').startOf('day'); }
  static yesterday<T extends Base>(this: Constructor<T>, timezone?: string | null): T { return new this(null, timezone).sub(1, 'day').startOf('day'); }
  static create<T extends Base>(this: Constructor<T>, year: number | null = 0, month: number | null = 1, day: number | null = 1, hour: number | null = 0, minute: number | null = 0, second: number | null = 0, timezone?: string | null): T {
    const now = new this(null, timezone); // null takes the current value, as in PHP
    return now._set(fromWall(utc(year ?? now.year(), (month ?? now.month()) - 1, day ?? now.day(), hour ?? now.hour(), minute ?? now.minute(), 0, Math.floor((second ?? now.second()) * 1e3)), now._z));
  }
  static createFromTimestamp<T extends Base>(this: Constructor<T>, seconds: number, timezone?: string | null): T {
    return new this(new Date(seconds * 1e3), timezone ?? '+00:00');
  }
  static createFromTimestampMs<T extends Base>(this: Constructor<T>, milliseconds: number, timezone?: string | null): T {
    return new this(new Date(milliseconds), timezone ?? '+00:00');
  }
  /** Fixes "now" for lite dates. null goes back to the real clock. */
  static setTestNow(date: DateInput = null): void { testNow = date === null ? null : new Base(date); }
  static setLocale(locale: string): void { defaultLocale = normalizeLocale(locale); }
  static getLocale(): string { return defaultLocale; }

  /** @internal */
  _new(t: number, tz = this._z): this {
    const date = Object.create(Object.getPrototypeOf(this)) as this;
    date._t = t;
    date._z = tz;
    date._l = this._l;
    return date;
  }
  /** @internal */
  _set(t: number, tz = this._z): this {
    if (!this._mutable) return this._new(t, tz);
    this._t = t;
    this._z = tz;
    return this;
  }
  /** @internal */
  _wall(): Date { return toWall(this._t, this._z); }
  /** @internal text is read in this date's timezone; dates keep their own */
  _other(date: DateInput): Base {
    return date instanceof Base ? date : new Base(date, date && typeof date === 'object' ? null : this._z);
  }

  copy(): this { return this._new(this._t); }
  clone(): this { return this.copy(); }
  toImmutable(): CarbonImmutable { return new CarbonImmutable(this); }
  toMutable(): Carbon { return new Carbon(this); }
  toDate(): Date { return new Date(this._t); }
  valueOf(): number { return this._t; }
  getTimestamp(): number { return Math.floor(this._t / 1e3); }
  timestamp(): number { return this.getTimestamp(); }
  getTimestampMs(): number { return this._t; }

  tzName(): string { return this._z; }
  setTimezone(timezone: string): this {
    return this._set(this._t, zoneName(timezone));
  }
  tz(): string;
  tz(timezone: string): this;
  tz(timezone?: string): this | string { return timezone === undefined ? this._z : this.setTimezone(timezone); }
  utc(): this { return this.setTimezone('UTC'); }

  locale(): string;
  /** Import the language too: `import 'radiocarbon/locales/fr'`. */
  locale(locale: string): this;
  locale(locale?: string): this | string {
    if (!locale) return this._l;
    const date = this._set(this._t);
    date._l = normalizeLocale(locale);
    return date;
  }

  add(value: number, unit: UnitInput, overflow?: boolean): this;
  add(unit: UnitInput, value?: number, overflow?: boolean): this;
  add(a: number | string, b: number | string = 1, overflow = true): this {
    const [value, name] = (typeof a === 'string' ? [b, a] : [a, b]) as [number, string];
    if (typeof value !== 'number' || typeof name !== 'string') return needsFull(`add(${JSON.stringify(a)})`);
    const unit = single(name);
    const { _t: t, _z: tz } = this;
    const weekday = unit === 'weekday';
    if (!weekday && !MS[unit] && !IN_DAYS[unit] && !IN_MONTHS[unit]) return needsFull(`the unit '${name}'`);
    if (!value || !Number.isFinite(value)) return this._set(t);
    if (MS[unit]) return this._set(t + wholeMs(value * MS[unit]!));
    if (weekday) {
      if (value % 1) return needsFull('part of a weekday');
      const step = Math.sign(value);
      let days = 0;
      for (let left = Math.abs(value), day = this.dayOfWeek(); left;) {
        days += step;
        day = (day + step + 7) % 7;
        if (day % 6) left--;
      }
      return this._set(Math.floor(shift(t, tz, 0, days) / 1e3) * 1e3); // PHP sets the time again, to the second
    }
    if (IN_DAYS[unit]) {
      const days = value * IN_DAYS[unit];
      const whole = Math.trunc(days);
      return this._set((whole ? shift(t, tz, 0, whole) : t) + wholeMs((days - whole) * DAY));
    }
    // PHP drops the part of a year or a month after the point
    const size = IN_MONTHS[unit]!;
    const base = size < 12 ? 1 : 12;
    const months = Math.trunc((value * size) / base) * base;
    let next = shift(t, tz, months, 0);
    if (!overflow) {
      const wall = toWall(next, tz);
      if (wall.getUTCDate() !== this._wall().getUTCDate()) next = fromWall(wall.setUTCDate(0), tz);
    }
    return this._set(next);
  }
  sub(value: number, unit: UnitInput, overflow?: boolean): this;
  sub(unit: UnitInput, value?: number, overflow?: boolean): this;
  sub(a: number | string, b: number | string = 1, overflow = true): this {
    return typeof a === 'string' ? this.add(-b, a as Unit, overflow) : this.add(-a, b as Unit, overflow);
  }

  /** `weekStartsAt` (0 Sunday to 6 Saturday) applies to weeks. Default: the language's first day. */
  startOf(unit: UnitInput, weekStartsAt?: number): this { return this._set(this._edge(unit, 0, weekStartsAt)); }
  /** The last millisecond of the unit. */
  endOf(unit: UnitInput, weekEndsAt?: number): this { return this._set(this._edge(unit, 1, weekEndsAt === undefined ? undefined : (weekEndsAt + 1) % 7)); }
  /** @internal */
  _edge(name: string, end: 0 | 1, weekStart = this._weekStart()): number {
    const unit = single(name);
    const w = this._wall();
    const [year, month, day] = [w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate()];
    const [ms, months] = [MS[unit], IN_MONTHS[unit]];
    let wall: number;
    if (ms) wall = Math.floor(+w / ms + end) * ms;
    else if (unit === 'day') wall = utc(year, month, day + end);
    else if (unit === 'week') wall = utc(year, month, day - ((w.getUTCDay() - weekStart + 7) % 7) + end * 7);
    else if (months && months < 13) wall = utc(year, month - (month % months) + end * months);
    else return needsFull(`startOf('${name}') and endOf('${name}')`);
    return fromWall(wall - end, this._z);
  }
  /** @internal */
  _weekStart(): number { return Number(message(this._l, 'first_day_of_week') ?? 1); }

  /** Carbon's setters accept values past the end of a unit: month(13) is January of the next year. */
  setDate(year: number, month: number, day: number): this {
    const time = +this._wall() - utc(this.year(), this.month() - 1, this.day());
    return this._set(fromWall(utc(year, month - 1, day) + time, this._z));
  }
  setTime(hour: number, minute = 0, second = 0): this {
    return this._set(fromWall(utc(this.year(), this.month() - 1, this.day(), hour, minute, second), this._z));
  }

  dayOfWeek(): number { return this._wall().getUTCDay(); }
  dayOfWeekIso(): number { return this.dayOfWeek() || 7; }
  dayOfYear(): number { return +this.format('z') + 1; }
  daysInMonth(): number { return +this.format('t'); }
  quarter(): number { return Math.ceil(this.month() / 3); }
  isLeapYear(): boolean { return this.format('L') === '1'; }
  /** Week number by the language's rules. */
  week(): number { return this._week(this._weekStart(), Number(message(this._l, 'day_of_first_week_of_year') ?? 1)); }
  isoWeek(): number { return this._week(1, 4); }
  /** @internal */
  _week(first: number, dayOfFirstWeek: number): number {
    const monday = (day: number) => day - ((((day + 4 - first) % 7) + 7) % 7); // day 0 was a Thursday
    const firstWeek = (year: number) => monday(utc(year, 0, dayOfFirstWeek) / DAY);
    const start = monday(Math.floor(+this._wall() / DAY));
    let year = this.year();
    if (firstWeek(year) > start) year--;
    const week = (start - firstWeek(year)) / 7 + 1;
    const startYear = new Date(start * DAY).getUTCFullYear();
    return week > (firstWeek(startYear + 1) - firstWeek(startYear)) / 7 ? 1 : week;
  }

  /** PHP date() codes. T, I, B, x and X need the full library. */
  format(format: string): string {
    const w = this._wall();
    const minutes = Math.trunc(offset(this._t, this._z) / 6e4);
    const [year, month, day, hour, weekday] = [w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate(), w.getUTCHours(), w.getUTCDay()];
    const zone = (separator: string) => (minutes < 0 ? '-' : '+') + pad(Math.floor(Math.abs(minutes) / 60)) + separator + pad(Math.abs(minutes) % 60);
    const length = new Date(utc(year, month + 1, 0)).getUTCDate();
    const code = (c: string): string | number => {
      switch (c) {
        case 'd': return pad(day);
        case 'j': return day;
        case 'D': return DAYS[weekday]!.slice(0, 3);
        case 'l': return DAYS[weekday]!;
        case 'N': return weekday || 7;
        case 'w': return weekday;
        case 'S': return ordinalSuffix(day);
        case 'z': return (utc(year, month, day) - utc(year, 0)) / DAY;
        case 'W': return pad(this.isoWeek());
        case 'o': return toWall(this._t + (4 - (weekday || 7)) * DAY, this._z).getUTCFullYear();
        case 'm': return pad(month + 1);
        case 'n': return month + 1;
        case 'M': return MONTHS[month]!.slice(0, 3);
        case 'F': return MONTHS[month]!;
        case 't': return length;
        case 'L': return +(new Date(utc(year, 2, 0)).getUTCDate() === 29);
        case 'Y': return pad(year, 4);
        case 'y': return pad(Math.abs(year) % 100);
        case 'a': return hour < 12 ? 'am' : 'pm';
        case 'A': return hour < 12 ? 'AM' : 'PM';
        case 'g': return hour % 12 || 12;
        case 'G': return hour;
        case 'h': return pad(hour % 12 || 12);
        case 'H': return pad(hour);
        case 'i': return pad(w.getUTCMinutes());
        case 's': return pad(w.getUTCSeconds());
        case 'v': return pad(w.getUTCMilliseconds(), 3);
        case 'u': return `${pad(w.getUTCMilliseconds(), 3)}000`;
        case 'e': return this._z;
        case 'P': return zone(':');
        case 'p': return /^(utc|z)$/i.test(this._z) ? 'Z' : zone(':');
        case 'O': return zone('');
        case 'Z': return offset(this._t, this._z) / 1e3;
        case 'U': return this.getTimestamp();
        case 'c': return this.format('Y-m-d\\TH:i:sP');
        case 'r': return this.format('D, d M Y H:i:s O');
        case 'T': case 'I': case 'B': case 'x': case 'X': return needsFull(`format('${c}')`);
        default: return c;
      }
    };
    return format.replace(/\\([^])|([A-Za-z])/g, (_, escaped: string | undefined, c: string) => escaped ?? String(code(c)));
  }

  /** Moment-style tokens in the date's language ("LLLL", "dddd D MMMM"). Eras and week-years need the full library. */
  isoFormat(format: string): string { return this._iso(format, format, 0); }
  /** @internal `context` is the format as the user wrote it: languages choose the grammatical case from it */
  _iso(format: string, context: string, depth: number): string {
    const l = this._l;
    const name = (group: string, index: number, english: string): string => {
      const names = message(l, group);
      if (typeof names === 'function') return String(names(this, context, index) || english);
      if (message(l, `${group}_standalone.${index}`)) {
        const pattern = message(l, `${group.split('_')[0]}_regexp`) as string | undefined;
        if (!context || (pattern && !new RegExp(pattern.slice(1, -1)).test(context))) group += '_standalone';
      }
      return String(message(l, `${group}.${index}`) ?? english);
    };
    const ordinal = (n: number, period: string) => {
      const text = message(l, 'ordinal') ?? n;
      return String(typeof text === 'function' ? text(n, period) : text).replace(':number', String(n)).replace(':period', period);
    };
    const PHP: Record<string, string> = { D: 'j', DD: 'd', M: 'n', MM: 'm', YY: 'y', YYYY: 'Y', d: 'w', e: 'w', E: 'N', H: 'G', HH: 'H', h: 'g', hh: 'h', mm: 'i', ss: 's', X: 'U', Z: 'P', ZZ: 'O', zz: 'e', hmm: 'gi', hmmss: 'gis', Hmm: 'Gi', Hmmss: 'Gis' };
    const token = (code: string): string | number => {
      if (PHP[code]) return this.format(PHP[code]);
      if (code[0] === 'S') return this.format('u').padEnd(9, '0').slice(0, code.length);
      const [month, weekday] = [this.month() - 1, this.dayOfWeek()];
      switch (code) {
        case 'MMMM': return name('months', month, MONTHS[month]!);
        case 'MMM': return name('months_short', month, MONTHS[month]!.slice(0, 3));
        case 'dddd': return name('weekdays', weekday, DAYS[weekday]!);
        case 'ddd': return name('weekdays_short', weekday, DAYS[weekday]!.slice(0, 3));
        case 'dd': return name('weekdays_min', weekday, DAYS[weekday]!.slice(0, 3));
        case 'Do': return ordinal(this.day(), 'D');
        case 'Mo': return ordinal(month + 1, 'M');
        case 'Qo': return ordinal(this.quarter(), 'M');
        case 'DDDo': return ordinal(this.dayOfYear(), 'DDD');
        case 'Wo': return ordinal(this.isoWeek(), 'W');
        case 'wo': return ordinal(this.week(), 'w');
        case 'A': return this._meridiem(false);
        case 'a': return this._meridiem(true);
        case 'Y': return this.year();
        case 'Q': return this.quarter();
        case 'DDD': return this.dayOfYear();
        case 'DDDD': return pad(this.dayOfYear(), 3);
        case 'W': return this.isoWeek();
        case 'WW': return pad(this.isoWeek());
        case 'w': return this.week();
        case 'ww': return pad(this.week());
        case 'k': return this.hour() || 24;
        case 'kk': return pad(this.hour() || 24);
        case 'm': return this.minute();
        case 's': return this.second();
        case 'x': return this._t;
        case 'OY': return altNumber(l, this.year());
        case 'OM': return altNumber(l, month + 1);
        case 'OD': return altNumber(l, this.day());
        case 'OH': return altNumber(l, this.hour());
        case 'Oh': return altNumber(l, this.hour() % 12 || 12);
        case 'Om': return altNumber(l, this.minute());
        case 'Os': return altNumber(l, this.second());
        default: return needsFull(`isoFormat('${code}')`);
      }
    };
    return format.replace(
      /\\([^]?)|\[([^\]]*)\]?|LTS|LT|l{1,4}|L{1,4}|O[YMDHhms]|[Hh]mm(?:ss)?|Mo|M{1,4}|DDDo|Do|D{1,4}|d{1,4}|wo|ww?|Wo|WW?|Qo?|Y{5,6}|Y{4}|YY?|N{1,5}|yo|y{1,4}|g{1,5}|G{1,5}|[eEaA]|hh?|HH?|kk?|mm?|ss?|S{1,9}|[xX]|zz?|ZZ?/g,
      (code, escaped?: string, literal?: string) => {
        if (literal !== undefined) return literal.replace(/\\([^])/g, '$1');
        if (escaped !== undefined) return escaped;
        if (!/^l/i.test(code)) return String(token(code));
        const text = message(l, `formats.${code}`) ?? String(message(l, `formats.${code.toUpperCase()}`) ?? '').replace(/MMMM|MM|DD|dddd/g, (x) => x.slice(1));
        return depth < 5 ? this._iso(String(text), context, depth + 1) : code;
      },
    );
  }
  /** @internal */
  _meridiem(lower: boolean): string {
    const l = this._l;
    const [hour, half] = [this.hour(), this.hour() < 12 ? 0 : 1];
    const rule = message(l, 'meridiem');
    if (typeof rule === 'function') return String(rule(hour, this.minute(), lower) ?? '');
    const own = lower ? message(l, `meridiem.${half + 2}`) : undefined;
    if (own !== undefined) return String(own);
    const text = String(message(l, `meridiem.${half}`) ?? rule ?? ['AM', 'PM'][half]);
    return lower ? text.toLowerCase() : text;
  }

  /** "Today at 2:05 PM", "Last Monday at 9:00 AM", compared with now or another date. */
  calendar(date?: DateInput, formats: Record<string, string> = {}): string {
    const other = this._other(date);
    const [current, reference] = [this.copy().startOf('day'), other._new(other._t, this._z).startOf('day')];
    const days = reference.diffInDays(current);
    const key = days <= -7 ? 'sameElse' : days < -1 ? 'lastWeek' : days < 0 ? 'lastDay' : days < 1 ? 'sameDay' : days < 2 ? 'nextDay' : days < 7 ? 'nextWeek' : 'sameElse';
    const english: Record<string, string> = { sameDay: '[Today at] LT', nextDay: '[Tomorrow at] LT', nextWeek: 'dddd [at] LT', lastDay: '[Yesterday at] LT', lastWeek: '[Last] dddd [at] LT', sameElse: 'L' };
    const text = formats[key] ?? message(this._l, `calendar.${key}`) ?? english[key];
    return this.isoFormat(String(typeof text === 'function' ? text(current, reference) : text));
  }

  /** @internal */
  _diff(unit: string, date: DateInput, absolute = false): number {
    const { _t: b, _z: tz } = this._other(date);
    const args = [this._t, b, this._z, tz] as const;
    const value = MS[unit] ? (b - this._t) / MS[unit]
      : IN_DAYS[unit] ? diffDays(...args) / IN_DAYS[unit]
        : IN_MONTHS[unit]! < 12 ? diffMonths(...args) / IN_MONTHS[unit]! : (diffYears(...args) / IN_MONTHS[unit]!) * 12;
    return absolute ? Math.abs(value) : value;
  }

  /** "3 hours ago", "2 days after". Takes a date and options, or options alone. */
  diffForHumans(options: HumanDiffOptions): string;
  diffForHumans(date?: DateInput, options?: HumanDiffOptions | number | null, short?: boolean, parts?: number): string;
  diffForHumans(date?: DateInput | HumanDiffOptions, options?: HumanDiffOptions | number | null, short = false, parts = 1): string {
    let settings: HumanDiffOptions = { short, parts: Math.min(7, Math.max(1, parts)) };
    if (date && typeof date === 'object' && !(date instanceof Date) && !('tzName' in date)) {
      settings = { ...settings, ...(date as HumanDiffOptions) };
      date = settings.other;
    } else if (options && typeof options === 'object') settings = { ...settings, ...options };
    else settings.syntax = options as number | null;
    for (const key in settings) if (!/^(other|syntax|short|parts|join|aUnit)$/.test(key)) needsFull(`the diffForHumans() option '${key}'`);
    const l = this._l;
    const relative = settings.syntax || (date ? 0 : 2);
    const { parts: values, invert } = diffParts(this._t, this._other(date as DateInput)._t, this._z);
    const direction = relative === 2 ? (invert ? 'from_now' : 'ago') : invert ? 'after' : 'before';
    // years, months, then days split into weeks and days
    values.splice(2, 1, Math.floor(values[2]! / 7), values[2]! % 7);

    const separator = message(l, 'list.0') ?? message(l, 'list') ?? ' ';
    let join = settings.join ?? (separator === '' ? '' : ' ');
    if (join === true) join = [String(separator), String(message(l, 'list.1') ?? separator)];
    if (join === false) join = ' ';
    const [glue, last] = typeof join === 'string' ? [join, join] : join;
    const space = glue === ' ' ? ' ' : '';

    const picked = values.flatMap((n, k) => (n > 0 ? [k] : [])).slice(0, settings.parts! < 0 ? 7 : settings.parts);
    const lastOnly = message(l, `${direction}_mode`) === 'last';
    const word = (key: string, n: number, declined: boolean) => (declined ? choose(l, `${key}_${direction}`, n, space) : undefined) ?? choose(l, key, n, space);
    const text = (k: number, n: number, declined: boolean) =>
      (settings.short ? word(SHORT[k]!, n, declined) : settings.aUnit ? word(`a_${HUMAN[k]}`, n, declined) : undefined) ?? word(HUMAN[k]!, n, declined) ?? HUMAN[k]!;
    const absolute = relative === 1;
    const list = picked.map((k, index) => text(k, values[k]!, !absolute && (!lastOnly || index === picked.length - 1)));
    if (!list.length) list.push(text(6, 0, !absolute && settings.parts === 1));
    const end = list.pop()!;
    const time = list.length ? list.join(glue) + last + end : end;
    if (absolute) return time;
    const phrase = message(l, direction) ?? direction;
    return typeof phrase === 'function' ? String(phrase(time, space)) : String(phrase).replace(':time', time).replace(':optional-space', space);
  }
  from(date?: DateInput, options?: HumanDiffOptions | number | null, short?: boolean, parts?: number): string { return this.diffForHumans(date, options, short, parts); }
  fromNow(options?: HumanDiffOptions | number | null, short?: boolean, parts?: number): string { return this.diffForHumans(null, options, short, parts); }
  ago(options?: HumanDiffOptions | number | null, short?: boolean, parts?: number): string { return this.diffForHumans(null, options, short, parts); }

  between(from: DateInput, to: DateInput, equal = true): boolean {
    const [a, b] = [this._other(from)._t, this._other(to)._t].sort((x, y) => x - y) as [number, number];
    return equal ? this._t >= a && this._t <= b : this._t > a && this._t < b;
  }
  isPast(): boolean { return this._t < this._other(null)._t; }
  isFuture(): boolean { return this._t > this._other(null)._t; }
  isToday(): boolean { return this._same('Y-m-d', null); }
  isTomorrow(): boolean { return this._same('Y-m-d', this._other(null)._plus(1)); }
  isYesterday(): boolean { return this._same('Y-m-d', this._other(null)._plus(-1)); }
  isWeekend(): boolean { return this.dayOfWeek() % 6 === 0; }
  isWeekday(): boolean { return !this.isWeekend(); }
  /** @internal */
  _plus(days: number): Base { return this._new(shift(this._t, this._z, 0, days)); }
  /** @internal each date is read on its own clock, as in PHP */
  _same(format: string, date: DateInput): boolean { return this.format(format) === this._other(date).format(format); }

  toDateString(): string { return this.format('Y-m-d'); }
  toTimeString(): string { return this.format('H:i:s'); }
  toDateTimeString(): string { return this.format('Y-m-d H:i:s'); }
  toFormattedDateString(): string { return this.format('M j, Y'); }
  toDayDateTimeString(): string { return this.format('D, M j, Y g:i A'); }
  toIso8601String(): string { return this.format('c'); }
  toAtomString(): string { return this.format('c'); }
  /** UTC with six decimals, the form Laravel sends. */
  toISOString(): string { return this._new(this._t, 'UTC').format('Y-m-d\\TH:i:s.u\\Z'); }
  toJSON(): string { return this.toISOString(); }
  toString(): string { return this.toDateTimeString(); }
}

interface Base extends GeneratedMethods {}

const define = (name: string, value: (this: Base, ...args: never[]) => unknown) => Object.defineProperty(Base.prototype, name, { value, writable: true, configurable: true });
const capital = (word: string) => word[0]!.toUpperCase() + word.slice(1);
const SAME: Record<string, string> = { second: 'Y-m-d H:i:s', minute: 'Y-m-d H:i', hour: 'Y-m-d H', day: 'Y-m-d', week: 'o-W', month: 'Y-n', year: 'Y' };

for (const unit of [...Object.keys({ ...MS, ...IN_DAYS, ...IN_MONTHS }), 'weekday'] as Unit[]) {
  const names = [capital(unit), capital(unit).replace(/y$/, unit === 'century' ? 'ie' : 'y').replace(/ium$/, 'ia') + (unit === 'millennium' ? '' : 's')];
  for (const name of names) for (const [suffix, overflow] of [['', true], ['NoOverflow', false]] as const) {
    if (!overflow && !IN_MONTHS[unit]) continue;
    for (const [verb, sign] of [['add', 1], ['sub', -1]] as const) define(`${verb}${name}${suffix}`, function (value = 1, ...more) {
      return more.length ? needsFull(`a second argument in ${verb}${name}()`) : this.add(value * sign, unit, overflow);
    });
  }
  if (unit !== 'weekday') define(`diffIn${names[1]}`, function (date: DateInput, absolute: boolean) { return this._diff(unit, date, absolute); });
}
for (const unit of [...Object.keys(SAME), 'quarter'] as Unit[]) {
  define(`startOf${capital(unit)}`, function (day: number) { return this.startOf(unit, day); });
  define(`endOf${capital(unit)}`, function (day: number) { return this.endOf(unit, day); });
  define(`isSame${capital(unit)}`, function (date: DateInput) {
    return unit === 'quarter' ? this._same('Y', date) && this.quarter() === this._other(date).quarter() : this._same(SAME[unit]!, date);
  });
}
['year', 'month', 'day', 'hour', 'minute', 'second'].forEach((unit, index) => define(unit, function (value?: number) {
  const w = this._wall();
  const fields = [w.getUTCFullYear(), w.getUTCMonth() + 1, w.getUTCDate(), w.getUTCHours(), w.getUTCMinutes(), w.getUTCSeconds()] as [number, number, number, number, number, number];
  if (value === undefined) return fields[index];
  fields[index] = value;
  fields[1]--;
  return this._set(fromWall(utc(...fields, w.getUTCMilliseconds()), this._z));
}));
DAYS.forEach((day, index) => define(`is${day}`, function () { return this.dayOfWeek() === index; }));
for (const [names, test] of [
  ['equalTo eq', (a, b) => a === b], ['notEqualTo ne', (a, b) => a !== b],
  ['greaterThan gt isAfter', (a, b) => a > b], ['greaterThanOrEqualTo gte', (a, b) => a >= b],
  ['lessThan lt isBefore', (a, b) => a < b], ['lessThanOrEqualTo lte', (a, b) => a <= b],
] as Array<[string, (a: number, b: number) => boolean]>) for (const name of names.split(' ')) define(name, function (date: DateInput) { return test(this._t, this._other(date)._t); });

// These take an argument in the full library: refused here, not ignored
for (const name of ['timestamp', 'dayOfWeek', 'dayOfYear', 'week', 'isoWeek', 'toTimeString', 'toDateTimeString', 'toISOString'] as const) {
  const method = Base.prototype[name] as () => unknown;
  define(name, function (...args) { return args.length ? needsFull(`an argument in ${name}()`) : method.call(this); });
}

/** Changes itself: `date.addDay()` moves `date`. */
export class Carbon extends Base {}
/** Every change returns a new date. */
export class CarbonImmutable extends Base {}
Carbon.prototype._mutable = true;
pinClassName(Carbon, 'Carbon');
pinClassName(CarbonImmutable, 'CarbonImmutable');
