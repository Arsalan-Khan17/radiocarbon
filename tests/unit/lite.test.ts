/**
 * radiocarbon/lite beside the full library: the same random calls must give the same results, and what
 * lite leaves out must throw. The PHP results are checked in tests/compatibility/lite.test.ts.
 */
import { afterEach, describe, expect, it } from 'vitest';
import * as full from '../../src/index.js';
import * as lite from '../../src/lite/index.js';

type AnyDate = Record<string, (...args: unknown[]) => unknown>;
type Library = { CarbonImmutable: { parse(date: string, tz: string): unknown } };

/** Seeded, so a failure can be repeated. */
function random(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ZONES = ['UTC', 'Asia/Karachi', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Kathmandu', 'Europe/London', 'Europe/Paris', 'America/New_York', 'America/Sao_Paulo', 'America/St_Johns', 'Australia/Sydney', 'Australia/Lord_Howe', 'Pacific/Apia', 'Pacific/Chatham', 'Africa/Casablanca', 'Asia/Tehran', '+05:30', '-03:00'];
const LANGUAGES = ['en', 'en_GB', 'fr', 'de', 'es', 'ru', 'uk', 'pl', 'cs', 'ar', 'ur', 'fa', 'ja', 'zh_CN', 'tr', 'lt', 'hi', 'sl', 'pt_BR', 'nl'];
/** Days on or next to clock changes, month ends and leap days. */
const HARD_DAYS = ['2024-03-30', '2024-03-31', '2024-04-06', '2024-04-07', '2024-10-05', '2024-10-06', '2024-10-26', '2024-10-27', '2024-11-02', '2024-11-03', '2025-03-08', '2025-03-09', '2025-03-30', '2025-10-26', '2025-11-02', '2024-01-31', '2024-02-28', '2024-02-29', '2023-02-28', '2024-12-31', '2025-01-01', '2024-08-31', '2011-12-29', '2011-12-31'];
const two = (n: number) => String(n).padStart(2, '0');

const next = random(20261228);
const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!;
const int = (from: number, to: number) => from + Math.floor(next() * (to - from + 1));
function day(): string {
  return next() < 0.5 ? pick(HARD_DAYS) : `${int(1970, 2060)}-${two(int(1, 12))}-${two(int(1, 28))}`;
}
const time = () => `${two(next() < 0.5 ? int(0, 4) : int(0, 23))}:${pick(['00', '30', two(int(0, 59))])}:${pick(['00', '59', two(int(0, 59))])}`;

interface Sample { date: string; zone: string; other: string; otherZone: string; language: string; n: number }
const samples = Array.from({ length: 4000 }, (): Sample => {
  const zone = pick(ZONES);
  return { date: `${day()} ${time()}`, zone, other: `${day()} ${time()}`, otherZone: next() < 0.7 ? zone : pick(ZONES), language: pick(LANGUAGES), n: int(-40, 40) };
});

const UNITS = ['Second', 'Minute', 'Hour', 'Day', 'Week', 'Month', 'Quarter', 'Year'];
const show = (value: unknown) => (value as AnyDate).format!('Y-m-d H:i:s.v P e');
const CALLS: Record<string, (a: AnyDate, b: AnyDate, s: Sample) => unknown> = {
  add: (a, _, { n }) => [...UNITS, 'Weekday', 'Decade'].map((u) => show(a[`add${u}s`]!(n))),
  'fractions of a day or less': (a, _, { n }) => ['Second', 'Minute', 'Hour', 'Day', 'Week'].map((u) => show(a[`add${u}s`]!(n / 4))),
  'add without overflow': (a, _, { n }) => ['Month', 'Quarter', 'Year'].map((u) => show(a[`add${u}sNoOverflow`]!(n))),
  startOf: (a) => UNITS.map((u) => show(a[`startOf${u}`]!())),
  endOf: (a) => UNITS.map((u) => show(a[`endOf${u}`]!())),
  setters: (a, _, { n }) => [a.year!(2000 + n), a.month!(n), a.day!(n), a.hour!(n), a.minute!(n), a.second!(n), a.setDate!(2024, n, n), a.setTime!(n, n, n), a.setTimezone!('Asia/Tokyo')].map(show),
  getters: (a) => ['year', 'month', 'day', 'hour', 'minute', 'second', 'dayOfWeek', 'dayOfWeekIso', 'dayOfYear', 'daysInMonth', 'quarter', 'week', 'isoWeek', 'timestamp', 'getTimestampMs', 'isLeapYear', 'isWeekend', 'isMonday', 'tzName'].map((m) => a[m]!()),
  format: (a) => [a.format!('d D j l N S w z W F m M n t L o Y y a A g G h H i s v u e P p O Z U c r \\Y\\m'), a.toJSON!(), String(a), a.toDayDateTimeString!(), a.toFormattedDateString!(), a.toIso8601String!()],
  isoFormat: (a) => ['LT', 'LTS', 'L', 'LL', 'LLL', 'LLLL', 'l', 'll', 'lll', 'llll', 'dddd D MMMM', 'MMMM', 'ddd D MMM YY', 'dd Do [de] MMMM YYYY', 'E e d DDD DDDD Q W WW w ww', 'h hh H HH k kk m mm s ss SSS A a Z ZZ X x', 'OD OM OY OH Oh Om Os', '\\D[D]D'].map((f) => a.isoFormat!(f)),
  calendar: (a, b) => [a.calendar!(b), a.calendar!((a.copy!() as AnyDate).addDays!(2))],
  diffForHumans: (a, b) => [a.diffForHumans!(b), a.diffForHumans!(b, null, true), a.diffForHumans!(b, 1), a.diffForHumans!(b, { aUnit: true }), a.diffForHumans!(a)],
  'diffForHumans in several parts': (a, b) => [a.diffForHumans!(b, { parts: 2 }), a.diffForHumans!(b, { parts: 3, join: true }), a.diffForHumans!(b, { parts: -1, join: ' + ' }), a.diffForHumans!(b, null, true, 7), a.diffForHumans!({ other: b, parts: 4, syntax: 1 })],
  'fixed differences': (a, b) => ['Milliseconds', 'Seconds', 'Minutes', 'Hours'].map((u) => a[`diffIn${u}`]!(b)),
  'calendar differences': (a, b) => ['Days', 'Weeks', 'Months', 'Quarters', 'Years', 'Decades'].flatMap((u) => [a[`diffIn${u}`]!(b), b[`diffIn${u}`]!(a, true)]),
  comparisons: (a, b) => [...['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'isBefore', 'isAfter'].map((m) => a[m]!(b)), ...UNITS.map((u) => a[`isSame${u}`]!(b)), a.between!(b, a), a.between!(b, a, false), a.isPast!(), a.isToday!()],
};

const near = (a: unknown, b: unknown): boolean => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a)) : Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => near(x, b[i])) : a === b);

describe('radiocarbon/lite gives the results of the full library', () => {
  for (const [name, call] of Object.entries(CALLS)) {
    it(name, () => {
      const wrong: unknown[] = [];
      for (const s of samples) {
        const [expected, actual] = [full, lite].map((library) => {
          const make = (date: string, zone: string) => ((library as unknown as Library).CarbonImmutable.parse(date, zone) as AnyDate).locale!(s.language) as AnyDate;
          return call(make(s.date, s.zone), make(s.other, s.otherZone), s);
        });
        if (!near(expected, actual)) wrong.push({ s, expected, actual });
      }
      const [first] = wrong as Array<{ s: Sample; expected: unknown[]; actual: unknown[] }>;
      const at = first ? first.expected.findIndex((x, i) => !near(x, first.actual[i])) : 0;
      expect(wrong.length, first && `${JSON.stringify(first.s)} [${at}] full: ${String(first.expected[at])} lite: ${String(first.actual[at])}`).toBe(0);
    }, 120_000);
  }
});

describe('radiocarbon/lite on its own', () => {
  const { Carbon, CarbonImmutable } = lite;
  afterEach(() => {
    Carbon.setTestNow(null);
    Carbon.setLocale('en');
  });

  it('changes Carbon in place and leaves CarbonImmutable alone', () => {
    const mutable = Carbon.parse('2026-01-31', 'UTC');
    expect(mutable.addDay()).toBe(mutable);
    expect(mutable.toDateString()).toBe('2026-02-01');
    const immutable = CarbonImmutable.parse('2026-01-31', 'UTC');
    expect(immutable.addDay().toDateString()).toBe('2026-02-01');
    expect(immutable.toDateString()).toBe('2026-01-31');
    for (const read of ['endOfDay', 'locale'] as const) expect(immutable[read]('fr' as never)).not.toBe(immutable);
  });

  it('never changes a Carbon that it only reads', () => {
    const [a, b] = [Carbon.parse('2026-03-29 12:30', 'Europe/Paris'), Carbon.parse('2024-01-31 09:00', 'Asia/Tokyo')];
    a.diffInMonths(b); a.diffInDays(b); a.diffForHumans(b, { parts: 3 }); a.calendar(b); a.isSameMonth(b); a.isToday(); a.isTomorrow(); a.toJSON(); a.week(); a.isoFormat('LLLL w');
    expect([a.format('c e'), b.format('c e')]).toEqual(['2026-03-29T12:30:00+02:00 Europe/Paris', '2024-01-31T09:00:00+09:00 Asia/Tokyo']);
  });

  it('works with now', () => {
    Carbon.setTestNow(Carbon.parse('2026-06-15 10:20:30', 'UTC'));
    expect(CarbonImmutable.now('UTC').toDateTimeString()).toBe('2026-06-15 10:20:30');
    expect(Carbon.today('UTC').toDateTimeString()).toBe('2026-06-15 00:00:00');
    expect(Carbon.tomorrow('UTC').isTomorrow()).toBe(true);
    expect(Carbon.yesterday('UTC').isYesterday()).toBe(true);
    expect(Carbon.now('UTC').subHours(3).diffForHumans()).toBe('3 hours ago');
    expect(Carbon.now('UTC').diffForHumans()).toBe('0 seconds ago');
    expect(Carbon.now('UTC').addDays(2).fromNow({ parts: 2 })).toBe('2 days from now');
  });

  it('accepts Date and the dates of the full library', () => {
    expect(new Carbon(new Date(0), 'UTC').toJSON()).toBe('1970-01-01T00:00:00.000000Z');
    const date = full.Carbon.parse('2026-06-15 10:20:30', 'Asia/Karachi');
    expect(Carbon.parse(date).format('c e')).toBe('2026-06-15T10:20:30+05:00 Asia/Karachi');
    expect(Carbon.parse('2026-06-16 10:20:30', 'Asia/Karachi').diffInDays(date)).toBe(-1);
  });

  it('keeps names in subclasses and JSON', () => {
    class Booking extends CarbonImmutable {}
    const booking = Booking.parse('2026-06-15', 'UTC').addDay();
    expect(booking).toBeInstanceOf(Booking);
    expect(JSON.stringify({ booking })).toBe('{"booking":"2026-06-16T00:00:00.000000Z"}');
  });

  it('throws for what it does not support', () => {
    const date = CarbonImmutable.parse('2026-06-15', 'UTC');
    const refused = [
      () => Carbon.parse('next friday'), () => Carbon.parse('15/06/2026'), () => Carbon.parse('2026-13-01'), () => Carbon.parse('2026-06-15 24:30'), () => Carbon.parse('2026-06-15', 'CET'),
      () => date.format('T'), () => date.format('I'), () => date.isoFormat('NNNN'), () => date.startOf('century'), () => date.add(1, 'fortnight' as never), () => date.add('3 days' as never),
      () => date.diffForHumans({ skip: 'week' } as never), () => (date.addMonths as (...a: unknown[]) => unknown)(1, false), () => (date.dayOfYear as (...a: unknown[]) => unknown)(3),
    ];
    for (const call of refused) expect(call, String(call)).toThrow(/radiocarbon\/lite does not support/);
    expect(() => Carbon.parse('2026-06-15', 'Mars/Base')).toThrow('Unknown or bad timezone (Mars/Base)');
    expect(() => new Carbon(new Date('nonsense'))).toThrow('Invalid date');
    expect(() => new Carbon(123 as never)).toThrow('Invalid date');
  });

  it('uses English for a language that was not imported', () => {
    expect(CarbonImmutable.parse('2026-06-15', 'UTC').locale('xx').isoFormat('LL')).toBe('June 15, 2026');
  });
});
