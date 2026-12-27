/**
 * radiocarbon/lite rests on each browser's own Intl, so its timezone and difference results are checked
 * in each of them against PHP Carbon 3.16.1 (tests/fixtures/expected).
 */
import { describe, expect, it } from 'vitest';
import { CarbonImmutable, setDefaultTimezone } from '../../src/lite/index.js';
import difference from '../fixtures/expected/difference.json' with { type: 'json' };
import timezone from '../fixtures/expected/timezone.json' with { type: 'json' };

type Case = { date?: [string, string | null]; call?: [string, ...unknown[]]; expected?: unknown };
type Methods = Record<string, (...args: unknown[]) => number>;
const ZONES = ['UTC', 'Asia/Karachi', 'Asia/Dubai', 'Asia/Kathmandu', 'Europe/London', 'Europe/Paris', 'America/New_York', 'America/St_Johns', 'America/Sao_Paulo', 'Australia/Sydney', 'Australia/Lord_Howe', 'Pacific/Chatham', 'Pacific/Apia'];

describe('radiocarbon/lite in the browser', () => {
  setDefaultTimezone('UTC');

  it('diffIn…() as PHP', () => {
    let ran = 0;
    for (const { date, call, expected } of difference.cases as unknown as Case[]) {
      const [method = '', other, ...rest] = call ?? [];
      const to = other as { $date?: string; tz?: string } | undefined;
      if (!date || !to?.$date || typeof expected !== 'number' || /\.\d/.test(date[0] + to.$date) || !(method in CarbonImmutable.prototype)) continue;
      const actual = (CarbonImmutable.parse(...date) as unknown as Methods)[method]!(CarbonImmutable.parse(to.$date, to.tz), ...rest);
      expect(Math.abs(actual - expected), `${date} ${JSON.stringify(call)}`).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(expected)));
      ran++;
    }
    expect(ran).toBeGreaterThan(300);
  });

  it('offsets as PHP', () => {
    let ran = 0;
    for (const { date, call, expected } of timezone.cases as unknown as Case[]) {
      if (!date || call?.[1] !== 'T I e P' || !ZONES.includes(date[1]!) || !/^20[024]/.test(date[0])) continue;
      expect(CarbonImmutable.parse(...date).format('e P')).toBe(String(expected).split(' ').slice(2).join(' '));
      ran++;
    }
    expect(ran).toBeGreaterThan(50);
  });

  it('text and clock changes', () => {
    const date = CarbonImmutable.parse('2026-03-29 00:30', 'Europe/London');
    expect(date.addHours(1).toIso8601String()).toBe('2026-03-29T02:30:00+01:00');
    expect(date.isoFormat('LLLL')).toBe('Sunday, March 29, 2026 12:30 AM');
    expect(date.diffForHumans('2008-05-09 08:52:36', { parts: 3 })).toBe('17 years 10 months 2 weeks after');
    expect(() => CarbonImmutable.parse('next friday')).toThrow('radiocarbon/lite does not support');
  });
});
