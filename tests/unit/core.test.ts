/**
 * Unit tests for behaviour that PHP fixtures cannot cover (TS-specific design: mutability
 * isolation, factories, scoped clocks, typed errors, engine-independent helpers).
 */
import { describe, expect, it, afterEach } from 'vitest';
import {
  Carbon, CarbonImmutable, CarbonTimeZone, Factory, FactoryImmutable, Unit, WeekDay, Month, OverflowMode,
  InvalidFormatError, InvalidTimeZoneError, InvalidDateError, UnknownUnitError, UnknownGetterError, CarbonError,
} from '../../src/index.js';
import { UNMAPPED, ARITH, ROUND, COMPARE, OF_IN } from '../../src/generated/magic.js';

afterEach(() => CarbonImmutable.setTestNow(null));

describe('mutability (spec §19 Mutability)', () => {
  it('Carbon mutates and returns the same instance; chaining works', () => {
    const d = Carbon.parse('2026-01-31 10:00:00');
    const r = d.addMonth().startOfDay().addHours(3);
    expect(r).toBe(d);
    expect(d.toDateTimeString()).toBe('2026-03-03 03:00:00');
  });
  it('CarbonImmutable never changes the receiver', () => {
    const d = CarbonImmutable.parse('2026-01-31 10:00:00');
    const before = d.toISOString();
    for (const m of ['addMonth', 'startOfDay', 'endOfWeek', 'utc', 'roundHour', 'nextWeekday'] as const) {
      const r = (d as unknown as Record<string, () => CarbonImmutable>)[m]!();
      expect(r).not.toBe(d);
    }
    expect(d.setTimezone('Asia/Karachi').tzName()).toBe('Asia/Karachi');
    expect(d.toISOString()).toBe(before);
  });
  it('copy() does not share state', () => {
    const a = Carbon.parse('2026-06-15 10:00:00');
    const b = a.copy();
    b.addYear();
    expect(a.year()).toBe(2026);
    expect(b.year()).toBe(2027);
  });
  it('toMutable/toImmutable convert classes', () => {
    const i = CarbonImmutable.parse('2026-06-15');
    const m = i.toMutable();
    expect(m).toBeInstanceOf(Carbon);
    expect(m.toImmutable()).toBeInstanceOf(CarbonImmutable);
    expect(Carbon.instance(i)).toBeInstanceOf(Carbon);
  });
});

describe('properties as methods (D-04)', () => {
  it('unit methods read without argument and set with one', () => {
    const d = CarbonImmutable.parse('2026-03-07 12:34:56.789012');
    expect([d.year(), d.month(), d.day(), d.hour(), d.minute(), d.second(), d.micro(), d.milli()]).toEqual([2026, 3, 7, 12, 34, 56, 789012, 789]);
    expect(d.year(2020).toDateString()).toBe('2020-03-07');
    expect(d.get('dayOfYear')).toBe(66);
    expect(d.set({ year: 2025, month: 12 }).toDateString()).toBe('2025-12-07');
  });
  it('unknown getter throws a typed error', () => {
    expect(() => CarbonImmutable.now().get('nope')).toThrow(UnknownGetterError);
  });
});

describe('generated magic methods (D-05)', () => {
  it('every Carbon @method is mapped (coverage gate)', () => {
    expect(UNMAPPED).toEqual([]);
    expect(ARITH.length + ROUND.length + COMPARE.length + OF_IN.length).toBeGreaterThan(450);
  });
  it('a sample of each family is installed', () => {
    const d = CarbonImmutable.parse('2026-06-15 10:20:30');
    expect(d.addQuartersNoOverflow(1).toDateString()).toBe('2026-09-15');
    expect(d.floorHours(6).toDateTimeString()).toBe('2026-06-15 06:00:00');
    expect(d.isSameWeek('2026-06-17')).toBe(true);
    expect(d.dayOfQuarter()).toBe(76);
    expect(d.dayOfQuarter(1).toDateString()).toBe('2026-04-01');
    expect(d.hoursInDay()).toBe(24);
  });
});

describe('factories and clocks (D-09, D-15)', () => {
  it('Factory creates Carbon, FactoryImmutable creates CarbonImmutable', () => {
    expect(new Factory().now()).toBeInstanceOf(Carbon);
    expect(new FactoryImmutable().now()).toBeInstanceOf(CarbonImmutable);
  });
  it('factory timezone setting is injected into creation methods', () => {
    const f = new FactoryImmutable({ timezone: 'Asia/Karachi' });
    expect(f.parse('2026-06-15 10:00:00').tzName()).toBe('Asia/Karachi');
    expect(f.create(2026, 6, 15).tzName()).toBe('Asia/Karachi');
  });
  it('factory settings are isolated from the default factory', () => {
    const f = new FactoryImmutable();
    f.useMonthsOverflow(false);
    expect(f.parse('2024-01-31').addMonth().toDateString()).toBe('2024-02-29');
    expect(CarbonImmutable.parse('2024-01-31').addMonth().toDateString()).toBe('2024-03-02');
  });
  it('withTestNow is scoped and restored even when the callback throws', () => {
    expect(CarbonImmutable.hasTestNow()).toBe(false);
    expect(() =>
      CarbonImmutable.withTestNow('2000-01-01 00:00:00', () => {
        expect(CarbonImmutable.now().year()).toBe(2000);
        throw new Error('boom');
      }),
    ).toThrow('boom');
    expect(CarbonImmutable.hasTestNow()).toBe(false);
  });
  it('withTestNow keeps the clock until an async callback settles', async () => {
    const p = CarbonImmutable.withTestNow('2001-02-03 04:05:06', async () => {
      await Promise.resolve();
      return CarbonImmutable.now().toDateTimeString();
    });
    await expect(p).resolves.toBe('2001-02-03 04:05:06');
    expect(CarbonImmutable.hasTestNow()).toBe(false);
  });
  it('closure test now receives the real now', () => {
    CarbonImmutable.setTestNow((now: CarbonImmutable) => now.copy().year(1999));
    expect(CarbonImmutable.now().year()).toBe(1999);
  });
  it('sleep() advances a frozen test clock without waiting', async () => {
    CarbonImmutable.setTestNow('2026-01-01 00:00:00');
    await CarbonImmutable.sleep(90);
    expect(CarbonImmutable.now().toTimeString()).toBe('00:01:30');
  });
});

describe('timezones (spec §15)', () => {
  it('keeps PHP timezone names and types', () => {
    expect(new CarbonTimeZone('asia/karachi').getName()).toBe('asia/karachi');
    expect(new CarbonTimeZone('UTC').getType()).toBe(3);
    expect(new CarbonTimeZone('utc').getType()).toBe(2);
    expect(new CarbonTimeZone('+0530').getName()).toBe('+05:30');
    expect(new CarbonTimeZone(5).getName()).toBe('+05:00');
    expect(new CarbonTimeZone('EDT').abbreviationIsDst).toBe(true);
  });
  it('setTimezone keeps the instant, shiftTimezone keeps the wall clock', () => {
    const d = CarbonImmutable.parse('2026-06-15 12:00:00', 'UTC');
    expect(d.setTimezone('Asia/Karachi').toDateTimeString()).toBe('2026-06-15 17:00:00');
    expect(d.shiftTimezone('Asia/Karachi').toDateTimeString()).toBe('2026-06-15 12:00:00');
    expect(d.shiftTimezone('Asia/Karachi').eq(d)).toBe(false);
  });
  it('invalid timezone throws a typed error', () => {
    expect(() => CarbonImmutable.now('Mars/Olympus')).toThrow(InvalidTimeZoneError);
  });
  it('lists transitions via the engine', () => {
    const t = new CarbonTimeZone('Europe/London').getTransitions(1767225600, 1798761600);
    expect(t.slice(1).map((x) => x.time.slice(0, 10))).toEqual(['2026-03-29', '2026-10-25']);
  });
});

describe('errors (D-19)', () => {
  it('invalid input never becomes an unrelated valid date', () => {
    expect(() => CarbonImmutable.parse('not a date')).toThrow(InvalidFormatError);
    expect(() => CarbonImmutable.createSafe(2021, 2, 30)).toThrow(InvalidDateError);
    expect(() => CarbonImmutable.now().startOf('fortnight')).toThrow(UnknownUnitError);
  });
  it('errors carry stable codes and Carbon exception names', () => {
    try {
      CarbonImmutable.parse('nope');
    } catch (e) {
      expect(e).toBeInstanceOf(CarbonError);
      expect((e as CarbonError).code).toBe('INVALID_FORMAT');
      expect((e as CarbonError).carbonExceptionName).toBe('InvalidFormatException');
    }
  });
});

describe('enums', () => {
  it('match Carbon backing values', () => {
    expect(WeekDay.from(1)).toBe(WeekDay.Monday);
    expect(WeekDay.fromNumber(-1)).toBe(WeekDay.Saturday);
    expect(Month.fromNumber(13)).toBe(Month.January);
    expect(Unit.tryFrom('nope')).toBeNull();
    expect(OverflowMode.cases()).toHaveLength(3);
    expect(CarbonImmutable.parse('2026-06-15').startOfWeek(WeekDay.Sunday).toDateString()).toBe('2026-06-14');
  });
});

describe('JS interop', () => {
  it('relational operators work through valueOf(); JSON uses toJSON()', () => {
    const a = CarbonImmutable.parse('2026-01-01');
    const b = CarbonImmutable.parse('2026-01-02');
    expect(a < b).toBe(true);
    expect(JSON.parse(JSON.stringify({ a }))).toEqual({ a: '2026-01-01T00:00:00.000000Z' });
    expect(`${a}`).toBe('2026-01-01 00:00:00');
  });
  it('accepts JS Date and Temporal inputs', () => {
    const fromDate = CarbonImmutable.instance(new Date(Date.UTC(2026, 0, 2, 3, 4, 5, 6)));
    expect(fromDate.toISOString()).toBe('2026-01-02T03:04:05.006000Z');
    const z = CarbonImmutable.parse('2026-01-02 03:04:05', 'Asia/Karachi').toTemporal();
    expect(CarbonImmutable.instance(z).tzName()).toBe('Asia/Karachi');
    expect(CarbonImmutable.parse('2026-01-02').toDate()).toBeInstanceOf(Date);
  });
  it('nanosecond precision is a documented extension (D-03)', () => {
    const d = CarbonImmutable.parse('2026-01-01').setNanosecond(123456789);
    expect(d.nanosecond()).toBe(123456789);
    expect(d.micro()).toBe(123456);
  });
});
