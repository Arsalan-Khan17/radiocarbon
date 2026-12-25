/**
 * Test-clock helpers and remaining statics. Expected values measured on PHP Carbon 3.16.1
 * (docs/research/measured-behaviours.md §7).
 */
import { afterEach, describe, expect, it } from 'vitest';
import { Carbon, CarbonImmutable, CarbonInterval, CarbonPeriod, FactoryImmutable, getDefaultTimezone, setDefaultTimezone, UnitError, InvalidCastError } from '../../src/index.js';

afterEach(() => {
  CarbonImmutable.setTestNowAndTimezone(null);
  CarbonImmutable.setTestNow(null);
  setDefaultTimezone('UTC');
});

describe('setTestNowAndTimezone (measured)', () => {
  it('string, string + timezone, date object, null, closure', () => {
    setDefaultTimezone('UTC');
    CarbonImmutable.setTestNowAndTimezone('2026-06-15 10:00');
    expect([getDefaultTimezone(), CarbonImmutable.now().toIso8601String()]).toEqual(['UTC', '2026-06-15T10:00:00+00:00']);
    CarbonImmutable.setTestNowAndTimezone('2026-06-15 10:00', 'Asia/Tokyo');
    expect([getDefaultTimezone(), CarbonImmutable.now().toIso8601String()]).toEqual(['Asia/Tokyo', '2026-06-15T19:00:00+09:00']);
    CarbonImmutable.setTestNowAndTimezone(CarbonImmutable.parse('2026-01-01 08:00', 'America/New_York'));
    expect([getDefaultTimezone(), CarbonImmutable.now().toIso8601String()]).toEqual(['America/New_York', '2026-01-01T08:00:00-05:00']);
    CarbonImmutable.setTestNowAndTimezone(null);
    expect([getDefaultTimezone(), CarbonImmutable.hasTestNow()]).toEqual(['UTC', false]);
    CarbonImmutable.setTestNowAndTimezone((now: CarbonImmutable) => now.setDate(2030, 1, 1));
    expect([getDefaultTimezone(), CarbonImmutable.now().format('Y-m-d e')]).toEqual(['UTC', '2030-01-01 UTC']);
    CarbonImmutable.setTestNowAndTimezone(null);
    expect(getDefaultTimezone()).toBe('UTC');
  });
  it('handleTestNowClosure resolves closures with the real time and returns other values as they are', () => {
    const f = new FactoryImmutable();
    const fixed = CarbonImmutable.parse('2026-01-01');
    expect(f.handleTestNowClosure(fixed)).toBe(fixed);
    expect(f.handleTestNowClosure(null)).toBeNull();
    const r = f.handleTestNowClosure((now: CarbonImmutable) => now.setDate(2031, 2, 3)) as CarbonImmutable;
    expect(r.toDateString()).toBe('2031-02-03');
    expect(() => f.handleTestNowClosure((() => 42) as never)).toThrow('expected a date or null');
  });
});

describe('remaining statics and helpers (measured)', () => {
  it('getTimeFormatByPrecision, getWeekStartsAt/EndsAt', () => {
    expect(CarbonImmutable.getTimeFormatByPrecision('ms')).toBe('H:i:s.v');
    expect(() => CarbonImmutable.getTimeFormatByPrecision('hour')).toThrow(UnitError);
    expect([CarbonImmutable.getWeekStartsAt(), CarbonImmutable.getWeekStartsAt('ar_EG'), CarbonImmutable.getWeekEndsAt('fr')]).toEqual([1, 6, 0]);
  });
  it('getPaddedUnit, carbonize, cast', () => {
    const d = CarbonImmutable.parse('2026-06-05 07:00');
    expect([d.getPaddedUnit('day'), d.getPaddedUnit('year', 6), d.getPaddedUnit('hour', 3, 'x', 1)]).toEqual(['05', '002026', '7xx']);
    expect(d.carbonize('2026-01-01 10:00').toDateTimeString()).toBe('2026-01-01 10:00:00');
    expect(d.carbonize(CarbonInterval.days(3)).toDateString()).toBe('2026-06-08');
    expect(d.carbonize(CarbonPeriod.create('2026-02-01', '2026-02-03')).toDateString()).toBe('2026-02-01');
    expect(d.cast(Carbon)).toBeInstanceOf(Carbon);
    expect(d.cast(Date).getTime()).toBe(Number(d._z.epochMilliseconds));
    expect(() => d.cast({} as never)).toThrow(InvalidCastError);
  });
  it('startOfTime / endOfTime: the Temporal limits; only the returned value carries the flag (as PHP __clone)', () => {
    const s = CarbonImmutable.startOfTime();
    const e = CarbonImmutable.endOfTime();
    expect([s.isStartOfTime(), e.isEndOfTime()]).toEqual([true, true]);
    expect([s.copy().isStartOfTime(), s.addDay().isStartOfTime(), s.setTimezone('Asia/Karachi').isStartOfTime(), CarbonImmutable.parse('0001-01-01').isStartOfTime(), e.subDay().isEndOfTime()]).toEqual([false, false, false, false, false]);
    expect([s.lt('0001-01-01'), e.gt('9999-12-31')]).toEqual([true, true]);
    expect([s.toInstant().toString(), e.toInstant().toString()]).toEqual(['-271821-04-20T00:00:00Z', '+275760-09-13T00:00:00Z']);
  });
  it('getClock: the factory a date was created through', () => {
    const f = new FactoryImmutable();
    expect(f.make('2026-01-01').getClock()).toBe(f);
    expect(CarbonImmutable.parse('2026-01-01').getClock()).toBeNull();
  });
});

describe('translator directories, getClock, debugInfo', () => {
  it('JSON locale folders are searched after the built-in data (Carbon directories)', async () => {
    const { Translator } = await import('../../src/index.js');
    const t = new Translator('en');
    expect(t.getDirectories()).toEqual(['radiocarbon:builtin']);
    t.addDirectory('tests/fixtures/custom-locales');
    expect(t.getLocalesFiles('en_Z')).toEqual(['radiocarbon:builtin/en_ZA', 'radiocarbon:builtin/en_ZM', 'radiocarbon:builtin/en_ZW', 'tests/fixtures/custom-locales/en_ZZ.json']);
    // en_ZZ is not shipped: its macro language (en) is loaded, then en_ZZ comes from the folder
    t.setLocale('en_ZZ');
    expect([t.getLocale(), t.trans('year', { '%count%': 2, ':count': 2 }), t.trans('day', { '%count%': 2, ':count': 2 })]).toEqual(['en_ZZ', '2 yys', '2 days']);
    // a file may also hold a plain (nested) messages object
    t.setLocale('zz_zp');
    expect([t.getLocale(), t.trans('months.0')]).toEqual(['zz_ZP', 'Firstmonth']);
    expect(t.getAvailableLocales('zz')).toEqual(['zz_ZP']);
    t.removeDirectory('tests/fixtures/custom-locales');
    expect(t.getDirectories()).toEqual(['radiocarbon:builtin']);
    expect(() => t.addDirectory('no/such/dir')).toThrow('Locale directory not found');
    t.addResource('en', { custom_key: 'hello' });
    expect(t.trans('custom_key', {}, null, 'en')).toBe('hello');
  });
  it('getClock() on intervals, periods, timezones: the factory active at creation', () => {
    const f = new FactoryImmutable();
    const d = f.make('2026-01-01');
    expect(d.diff('2026-02-01').getClock()).toBeNull(); // created by CarbonInterval.diff outside a factory call
    expect(CarbonInterval.days(1).getClock()).toBeNull();
    expect(CarbonPeriod.create('2026-01-01', '2026-01-02').getClock()).toBeNull();
  });
  it('factory pass-throughs', () => {
    const f = new FactoryImmutable({ locale: 'fr' });
    expect(f.getTimeFormatByPrecision('minute')).toBe('H:i');
    expect([f.getWeekStartsAt('ar_EG'), f.getWeekEndsAt('ar_EG')]).toEqual([6, 5]);
    const s = CarbonImmutable.parse('2026-01-01', 'UTC').serialize();
    expect((f.fromSerialized(s) as CarbonImmutable).toDateString()).toBe('2026-01-01');
  });
  it('debugInfo() and util.inspect', async () => {
    const { inspect } = await import('node:util');
    const d = CarbonImmutable.parse('2026-06-15 10:20:30.5', 'Asia/Karachi').locale('fr');
    expect(d.debugInfo()).toEqual({ date: '2026-06-15 10:20:30.500000', timezone_type: 3, timezone: 'Asia/Karachi', locale: 'fr' });
    expect(inspect(d)).toBe('CarbonImmutable {"date":"2026-06-15 10:20:30.500000","timezone_type":3,"timezone":"Asia/Karachi","locale":"fr"}');
  });
});
