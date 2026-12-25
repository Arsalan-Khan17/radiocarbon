import { describe, expect, it } from 'vitest';
import { Carbon, CarbonImmutable, engineName } from '../../src/index.js';

describe('smoke (measured PHP Carbon 3.16.1 values, docs/research/measured-behaviours.md)', () => {
  it('uses an engine', () => {
    expect(['native', 'temporal-polyfill', 'js-temporal']).toContain(engineName());
  });
  it('month overflow (D-07)', () => {
    expect(CarbonImmutable.parse('2024-01-31').addMonth().toDateString()).toBe('2024-03-02');
    expect(CarbonImmutable.parse('2024-01-31').addMonthNoOverflow().toDateString()).toBe('2024-02-29');
    expect(CarbonImmutable.parse('2024-02-29').addYear().toDateString()).toBe('2025-03-01');
    expect(CarbonImmutable.parse('2024-02-29').addYearNoOverflow().toDateString()).toBe('2025-02-28');
  });
  it('DST (D-08)', () => {
    const d = CarbonImmutable.parse('2026-03-07 12:00', 'America/New_York');
    expect(d.addDay().toIso8601String()).toBe('2026-03-08T12:00:00-04:00');
    expect(d.addHours(24).toIso8601String()).toBe('2026-03-08T13:00:00-04:00');
    expect(CarbonImmutable.create(2026, 3, 8, 2, 30, 0, 'America/New_York')!.toIso8601String()).toBe('2026-03-08T03:30:00-04:00');
    expect(CarbonImmutable.create(2026, 11, 1, 1, 30, 0, 'America/New_York')!.toIso8601String()).toBe('2026-11-01T01:30:00-04:00');
  });
  it('signed float diffs (D-11)', () => {
    expect(CarbonImmutable.parse('2024-01-01').diffInDays('2023-12-25')).toBe(-7);
    expect(CarbonImmutable.parse('2024-01-01').diffInMonths('2024-02-15')).toBeCloseTo(1.4827586206897, 12);
  });
  it('createFromTimestamp tz is +00:00', () => {
    expect(Carbon.createFromTimestamp(0).tzName()).toBe('+00:00');
  });
  it('JSON / toString', () => {
    expect(JSON.stringify(Carbon.parse('2026-01-01 10:00:00.123456', 'UTC'))).toBe('"2026-01-01T10:00:00.123456Z"');
    expect(String(Carbon.parse('2026-01-01 10:00:00', 'UTC'))).toBe('2026-01-01 10:00:00');
  });
  it('week start by locale', () => {
    expect(Carbon.parse('2026-01-07').startOfWeek().toDateString()).toBe('2026-01-05');
  });
  it('createFromFormat overflow / createSafe', () => {
    expect(CarbonImmutable.createFromFormat('Y-m-d', '2021-02-30')!.toDateString()).toBe('2021-03-02');
    expect(() => CarbonImmutable.createSafe(2021, 2, 30)).toThrow(/day : 30 is not a valid value/);
  });
  it('relative parsing with test now', () => {
    CarbonImmutable.setTestNow('2026-01-15 10:00:00');
    try {
      expect(CarbonImmutable.parse('last day of next month').toDateTimeString()).toBe('2026-02-28 10:00:00');
    } finally {
      CarbonImmutable.setTestNow(null);
    }
  });
  it('mutability', () => {
    const m = Carbon.parse('2026-01-01');
    expect(m.addDays(5)).toBe(m);
    expect(m.toDateString()).toBe('2026-01-06');
    const i = CarbonImmutable.parse('2026-01-01');
    const j = i.addDays(5);
    expect(j).not.toBe(i);
    expect(i.toDateString()).toBe('2026-01-01');
  });
  it('addUTCSeconds drops microseconds (measured Carbon quirk)', () => {
    const d = CarbonImmutable.parse('2026-03-07 12:00:00.123456', 'America/New_York');
    expect(d.addUTCSeconds(5).format('Y-m-d H:i:s.u P')).toBe('2026-03-07 12:00:05.000000 -05:00');
  });
});
