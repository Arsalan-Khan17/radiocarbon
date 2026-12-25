/**
 * Serialization (D-14). PHP strings and behaviours were measured on Carbon 3.16.1 with
 * tools/research/probe-serialization.php and probe output in docs/research/measured-behaviours.md §6.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { Carbon, CarbonImmutable, CarbonInterval, CarbonPeriod, CarbonPeriodImmutable, CarbonTimeZone, FactoryImmutable, InvalidArgumentError, InvalidFormatError } from '../../src/index.js';

afterEach(() => FactoryImmutable.getDefaultInstance().serializeUsing(null));

describe('dates', () => {
  it('round-trips class, instant (ns), timezone and local locale', () => {
    const d = CarbonImmutable.parse('2026-06-15 10:20:30.123456', 'Asia/Karachi').setNanosecond?.(123456789) ?? CarbonImmutable.parse('2026-06-15 10:20:30.123456', 'Asia/Karachi');
    const fr = d.locale('fr');
    const env = JSON.parse(fr.serialize());
    expect(env).toMatchObject({ $carbon: 1, type: 'date', class: 'CarbonImmutable', date: '2026-06-15 10:20:30.123456', timezone_type: 3, timezone: 'Asia/Karachi', locale: 'fr' });
    const back = CarbonImmutable.fromSerialized(fr.serialize());
    expect(back).toBeInstanceOf(CarbonImmutable);
    expect(back.eq(fr)).toBe(true);
    expect(back._z.epochNanoseconds).toBe(fr._z.epochNanoseconds);
    expect([back.tzName(), back.locale(), back.dayName()]).toEqual(['Asia/Karachi', 'fr', 'lundi']);
  });
  it('keeps the locale only when the instance has its own translator (as PHP dumpLocale)', () => {
    expect(JSON.parse(CarbonImmutable.parse('2026-01-01').serialize()).locale).toBeUndefined();
  });
  it('restores the exact instant of an ambiguous wall time (PHP shifts it by one hour)', () => {
    // PHP measured: "2026-11-01 01:30:00 EST" (1793514600) comes back as "01:30:00 EDT" (1793511000)
    const amb = CarbonImmutable.parse('2026-11-01 01:30:00', 'America/New_York').addHour();
    expect([amb.format('H:i T'), amb.getTimestamp()]).toEqual(['01:30 EST', 1793514600]);
    const back = CarbonImmutable.fromSerialized(amb.serialize());
    expect([back.format('H:i T'), back.getTimestamp()]).toEqual(['01:30 EST', 1793514600]);
  });
  it('reads PHP serialize() output (measured strings)', () => {
    const php = 'O:22:"Carbon\\CarbonImmutable":4:{s:4:"date";s:26:"2026-06-15 10:20:30.123456";s:13:"timezone_type";i:3;s:8:"timezone";s:12:"Asia/Karachi";s:10:"dumpLocale";s:2:"fr";}';
    const d = CarbonImmutable.fromSerialized(php);
    expect([d.format('Y-m-d H:i:s.u e'), d.locale()]).toEqual(['2026-06-15 10:20:30.123456 Asia/Karachi', 'fr']);
    const offset = 'O:22:"Carbon\\CarbonImmutable":3:{s:4:"date";s:26:"2026-01-01 10:00:00.000000";s:13:"timezone_type";i:1;s:8:"timezone";s:6:"+05:30";}';
    expect(CarbonImmutable.fromSerialized(offset).format('c e')).toBe('2026-01-01T10:00:00+05:30 +05:30');
  });
  it('refuses another class or garbage, like PHP (InvalidFormatError)', () => {
    const mutable = 'O:13:"Carbon\\Carbon":3:{s:4:"date";s:26:"2026-01-01 00:00:00.000000";s:13:"timezone_type";i:3;s:8:"timezone";s:3:"UTC";}';
    expect(() => CarbonImmutable.fromSerialized(mutable)).toThrow(new InvalidFormatError(`Invalid serialized value: ${mutable}`));
    expect(() => Carbon.fromSerialized(CarbonImmutable.parse('2026-01-01').serialize())).toThrow(InvalidFormatError);
    expect(() => CarbonImmutable.fromSerialized('garbage')).toThrow('Invalid serialized value: garbage');
    expect(Carbon.fromSerialized(Carbon.parse('2026-01-01').serialize())).toBeInstanceOf(Carbon);
  });
  it('toJSON honours serializeUsing / toJsonFormat', () => {
    const d = CarbonImmutable.parse('2026-01-01 10:00:00.5', 'UTC');
    expect(JSON.stringify({ d })).toBe('{"d":"2026-01-01T10:00:00.500000Z"}');
    FactoryImmutable.getDefaultInstance().serializeUsing('Y-m-d');
    expect(JSON.stringify(d)).toBe('"2026-01-01"');
    expect(JSON.stringify(d.settings({ toJsonFormat: (x: CarbonImmutable) => x.timestamp() }))).toBe('1767261600');
  });
});

describe('intervals, periods, timezones', () => {
  it('intervals round-trip fields, sign and locale', () => {
    const iv = CarbonInterval.make('P1Y2M3DT4H5M6.5S')!.invert().locale('de');
    const back = CarbonInterval.fromSerialized(iv.serialize());
    expect([back.y, back.m, back.d, back.h, back.i, back.s, back.f, back.inverted]).toEqual([1, 2, 3, 4, 5, 6, 0.5, 1]);
    expect(back.forHumans()).toBe(iv.forHumans());
    expect(back.locale()).toBe('de');
    expect(() => CarbonInterval.fromSerialized('{}')).toThrow(InvalidFormatError);
  });
  it('periods round-trip dates, interval, options, recurrences and string filters', () => {
    const p = CarbonPeriod.create('2026-01-01', '2 days', '2026-01-15').excludeEndDate().filter('isWeekday').setRecurrences(4).locale('fr');
    const back = CarbonPeriod.fromSerialized(p.serialize());
    expect(back).toBeInstanceOf(CarbonPeriod);
    expect(back.toArray().map(String)).toEqual(p.toArray().map(String));
    expect([back.getOptions(), back.getRecurrences(), back.locale()]).toEqual([p.getOptions(), 4, 'fr']);
    const imm = CarbonPeriodImmutable.create('2026-01-01', '2026-01-03');
    expect(CarbonPeriodImmutable.fromSerialized(imm.serialize()).count()).toBe(3);
    expect(() => CarbonPeriod.fromSerialized(imm.serialize())).toThrow(InvalidFormatError);
  });
  it('refuses what cannot be serialized (functions), instead of dropping it', () => {
    expect(() => CarbonPeriod.create('2026-01-01', '2026-01-05').filter((d) => d.day() > 1).serialize()).toThrow(InvalidArgumentError);
  });
  it('timezones', () => {
    expect(CarbonTimeZone.fromSerialized(new CarbonTimeZone('Asia/Karachi').serialize()).getName()).toBe('Asia/Karachi');
  });
});

describe('property-style read forms (D-04) found missing in M5', () => {
  it('timestamp(), age(), weekNumberInMonth() read like the PHP properties (measured: 35, -3, 1)', () => {
    CarbonImmutable.setTestNow('2026-06-15 10:20:30');
    try {
      expect(CarbonImmutable.parse('2026-01-01 10:00', 'UTC').timestamp()).toBe(1767261600);
      expect(CarbonImmutable.parse('1990-06-16').age()).toBe(35);
      expect(CarbonImmutable.parse('2030-01-01').age()).toBe(-3);
      expect(CarbonImmutable.parse('2026-06-01').weekNumberInMonth()).toBe(1);
    } finally {
      CarbonImmutable.setTestNow(null);
    }
  });
});
