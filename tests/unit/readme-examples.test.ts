/**
 * Every example in README.md, in README order. Asserted values are the README's commented outputs;
 * uncommented calls must at least run. The README mainly uses the mutable `Carbon`, so these tests run
 * the lines in the same order as the README to catch mutation mistakes in the examples.
 * Library behaviour itself is verified against PHP Carbon by the fixture suite.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  Carbon, CarbonImmutable, CarbonInterval, CarbonPeriod, CarbonTimeZone, FactoryImmutable, Unit, WeekDay, Month,
  engineName, setDefaultTimezone, getDefaultTimezone, InvalidFormatError, registerLocale, Translator,
} from '../../src/index.js';

declare module '../../src/index.js' {
  interface CarbonMacros {
    isPayday(): boolean;
  }
}

beforeEach(() => {
  setDefaultTimezone('UTC');
  Carbon.setTestNow('2026-06-15 10:20:30');
});
afterEach(() => {
  Carbon.setTestNow(null);
  Carbon.setLocale('en');
  Carbon.resetMacros();
  FactoryImmutable.getDefaultInstance().resetToStringFormat();
  FactoryImmutable.getDefaultInstance().serializeUsing(null);
  setDefaultTimezone('UTC');
});

describe('README', () => {
  it('intro', () => {
    expect(Carbon.parse('2026-01-31').addMonthNoOverflow().toDateString()).toBe('2026-02-28');
    expect(Carbon.parse('2026-06-14 10:20:30').diffForHumans()).toBe('1 day ago');
    expect(Carbon.parse('2026-06-15 14:05').locale('fr').isoFormat('LLLL')).toBe('lundi 15 juin 2026 14:05');
  });

  it('quick start', () => {
    const now = Carbon.now('Asia/Karachi');
    expect(now.toDateTimeString()).toBe('2026-06-15 15:20:30');
    const date = Carbon.parse('2026-06-15 14:05:09');
    expect(date.format('l jS \\of F Y h:i:s A')).toBe('Monday 15th of June 2026 02:05:09 PM');
    expect(date.diffForHumans('2026-06-01')).toBe('2 weeks after');
    date.addDays(10);
    expect(date.toDateString()).toBe('2026-06-25');
    expect(date.locale('de').translatedFormat('l, j. F Y')).toBe('Donnerstag, 25. Juni 2026');
  });

  it('mutable and immutable', () => {
    const a = Carbon.parse('2026-01-31');
    const b = a.addMonth();
    expect([b === a, a.toDateString()]).toEqual([true, '2026-03-03']);
    const c = Carbon.parse('2026-01-31');
    const d = c.copy().addMonthNoOverflow();
    expect([c.toDateString(), d.toDateString()]).toEqual(['2026-01-31', '2026-02-28']);
    const e = CarbonImmutable.parse('2026-01-31');
    const f = e.addMonthNoOverflow();
    expect([e.toDateString(), f.toDateString()]).toEqual(['2026-01-31', '2026-02-28']);
    expect(Carbon.parse('2026-06-15').toImmutable()).toBeInstanceOf(CarbonImmutable);
    expect(CarbonImmutable.parse('2026-06-15').toMutable()).toBeInstanceOf(Carbon);
  });

  it('creating', () => {
    expect(Carbon.parse('2026-03-14 15:09:26', 'UTC').toIso8601String()).toBe('2026-03-14T15:09:26+00:00');
    expect(Carbon.parse('next friday 9am').toDateTimeString()).toBe('2026-06-19 09:00:00');
    expect(Carbon.parse('first monday of next month').toDateString()).toBe('2026-07-06');
    expect(Carbon.parse('last day of february 2024').toDateString()).toBe('2024-02-29');
    expect(Carbon.create(2026, 2, 28, 18, 30, 0, 'Europe/London')?.toRfc2822String()).toBe('Sat, 28 Feb 2026 18:30:00 +0000');
    expect(Carbon.createFromDate(2026, 12, 25)?.toDateString()).toBe('2026-12-25');
    expect(Carbon.createFromTime(9, 30)?.toDateTimeString()).toBe('2026-06-15 09:30:00');
    expect(Carbon.createFromFormat('d/m/Y H:i', '31/12/2026 23:59', 'UTC')?.toDateTimeString()).toBe('2026-12-31 23:59:00');
    expect(Carbon.createFromTimestamp(1781500830, 'Asia/Karachi').toDateTimeString()).toBe('2026-06-15 10:20:30');
    expect(Carbon.createFromTimestampMs(1781500830123).format('Y-m-d H:i:s.v')).toBe('2026-06-15 05:20:30.123');
    expect(Carbon.instance(new Date('2026-06-15T05:20:30Z')).toIso8601String()).toBe('2026-06-15T05:20:30+00:00');
    expect([Carbon.today().toDateTimeString(), Carbon.tomorrow().toDateString(), Carbon.yesterday().toDateString()]).toEqual(['2026-06-15 00:00:00', '2026-06-16', '2026-06-14']);
    expect(Carbon.create(2026, 2, 30)?.toDateString()).toBe('2026-03-02');
    expect(() => Carbon.createSafe(2026, 2, 30)).toThrow();
    expect(() => Carbon.parse('not a date')).toThrow(InvalidFormatError);
    expect(Carbon.make('2026-06-15')?.toDateString()).toBe('2026-06-15');
    expect(Carbon.make(null)).toBeNull();
    expect(new Carbon('2026-06-15 10:00', 'Asia/Tokyo').toIso8601String()).toBe('2026-06-15T10:00:00+09:00');
  });

  it('getters and setters', () => {
    const d = Carbon.parse('2026-06-15 14:05:09.123456');
    expect([d.year(), d.month(), d.day(), d.hour(), d.minute(), d.second(), d.micro()]).toEqual([2026, 6, 15, 14, 5, 9, 123456]);
    expect([d.dayOfWeek(), d.dayOfYear(), d.weekOfYear(), d.daysInMonth(), d.quarter()]).toEqual([1, 166, 25, 30, 2]);
    expect([d.dayName(), d.monthName(), d.timestamp(), d.tzName()]).toEqual(['Monday', 'June', 1781532309, 'UTC']);
    expect(d.get('dayOfYear')).toBe(166);
    d.year(2027).month(1).day(10);
    expect(d.toDateString()).toBe('2027-01-10');
    d.setTime(8, 0);
    expect(d.toDateTimeString()).toBe('2027-01-10 08:00:00');
    d.set({ hour: 20, minute: 30 });
    expect(d.format('H:i')).toBe('20:30');
    expect([Carbon.parse('2026-06-15').isWeekday(), Carbon.parse('2024-01-01').isLeapYear()]).toEqual([true, true]);
  });

  it('formatting', () => {
    const d = Carbon.parse('2026-06-15 14:05:09');
    expect(d.format('Y-m-d H:i:s')).toBe('2026-06-15 14:05:09');
    expect(d.format('D, d M Y')).toBe('Mon, 15 Jun 2026');
    expect(d.isoFormat('dddd, MMMM Do YYYY, h:mm a')).toBe('Monday, June 15th 2026, 2:05 pm');
    expect(d.isoFormat('LL')).toBe('June 15, 2026');
    expect(d.toDateString()).toBe('2026-06-15');
    expect(d.toTimeString()).toBe('14:05:09');
    expect(d.toDateTimeString()).toBe('2026-06-15 14:05:09');
    expect(d.toFormattedDateString()).toBe('Jun 15, 2026');
    expect(d.toDayDateTimeString()).toBe('Mon, Jun 15, 2026 2:05 PM');
    expect(d.toIso8601String()).toBe('2026-06-15T14:05:09+00:00');
    expect(d.toISOString()).toBe('2026-06-15T14:05:09.000000Z');
    expect(d.toRfc2822String()).toBe('Mon, 15 Jun 2026 14:05:09 +0000');
    expect(d.toCookieString()).toBe('Monday, 15-Jun-2026 14:05:09 UTC');
    expect(String(d)).toBe('2026-06-15 14:05:09');
    FactoryImmutable.getDefaultInstance().setToStringFormat('jS F Y');
    expect(String(d)).toBe('15th June 2026');
    Carbon.resetToStringFormat();
    expect(d.toArray()).toMatchObject({ year: 2026, month: 6, day: 15, dayOfWeek: 1, hour: 14 });
  });

  it('arithmetic', () => {
    const d = Carbon.parse('2026-06-15 14:05:09');
    d.addDays(10);
    expect(d.toDateTimeString()).toBe('2026-06-25 14:05:09');
    d.subWeeks(2);
    expect(d.toDateTimeString()).toBe('2026-06-11 14:05:09');
    d.addHours(3).addMinutes(30);
    expect(d.toDateTimeString()).toBe('2026-06-11 17:35:09');
    d.add(1, 'year').sub('2 months');
    expect(d.toDateString()).toBe('2027-04-11');
    d.add(CarbonInterval.days(3));
    expect(d.toDateString()).toBe('2027-04-14');
    expect(Carbon.parse('2026-01-31').addMonth().toDateString()).toBe('2026-03-03');
    expect(Carbon.parse('2026-01-31').addMonthNoOverflow().toDateString()).toBe('2026-02-28');
    expect(Carbon.parse('2024-02-29').addYear().toDateString()).toBe('2025-03-01');
    expect(Carbon.parse('2024-02-29').addYearNoOverflow().toDateString()).toBe('2025-02-28');
    expect(Carbon.parse('2026-06-19').addWeekdays(1).toDateString()).toBe('2026-06-22');
    expect(Carbon.parse('2026-06-15').addDays(-1).toDateString()).toBe('2026-06-14');
    expect(Carbon.parse('2026-06-15 10:00').addHours(1.5).toDateTimeString()).toBe('2026-06-15 11:30:00');
  });

  it('boundaries', () => {
    const d = Carbon.parse('2026-06-17 14:05:09');
    expect(d.copy().startOfDay().toDateTimeString()).toBe('2026-06-17 00:00:00');
    expect(d.copy().endOfMonth().toDateTimeString()).toBe('2026-06-30 23:59:59');
    expect(d.copy().startOfWeek().toDateString()).toBe('2026-06-15');
    expect(d.copy().startOfQuarter().toDateString()).toBe('2026-04-01');
    expect(d.copy().next(Carbon.FRIDAY).toDateString()).toBe('2026-06-19');
    expect(d.copy().previous('monday').toDateString()).toBe('2026-06-15');
    expect(d.copy().firstOfMonth(Carbon.MONDAY).toDateString()).toBe('2026-06-01');
    expect(d.copy().lastOfMonth(Carbon.FRIDAY).toDateString()).toBe('2026-06-26');
    const second = d.copy().nthOfMonth(2, Carbon.TUESDAY);
    expect(second !== false && second.toDateString()).toBe('2026-06-09');
    expect(d.copy().nthOfMonth(5, Carbon.FRIDAY)).toBe(false);
    expect(d.copy().roundHour().toDateTimeString()).toBe('2026-06-17 14:00:00');
    expect(d.copy().ceilMinutes(15).toDateTimeString()).toBe('2026-06-17 14:15:00');
    expect(d.copy().floorDay().toDateTimeString()).toBe('2026-06-17 00:00:00');
  });

  it('comparison', () => {
    const d = Carbon.parse('2026-06-15 14:05:09');
    expect([d.eq('2026-06-15 14:05:09'), d.gt('2026-01-01'), d.lte('2026-06-15'), d.between('2026-06-01', '2026-06-30')]).toEqual([true, true, false, true]);
    expect([d.isSameDay('2026-06-15 23:00'), d.isSameMonth('2026-06-30'), d.isMonday(), d.isWeekend()]).toEqual([true, true, true, false]);
    expect([d.isToday(), d.isFuture(), d.isPast(), d.isCurrentMonth()]).toEqual([true, true, false, true]);
    expect(d.isBirthday(Carbon.parse('1990-06-15'))).toBe(true);
    expect(d.closest(Carbon.parse('2026-01-01'), Carbon.parse('2026-07-01')).toDateString()).toBe('2026-07-01');
    expect(d.min(Carbon.parse('2026-01-01')).toDateString()).toBe('2026-01-01');
    expect(Carbon.parse('2026-06-15 12:00', 'UTC').eq(Carbon.parse('2026-06-15 17:00', 'Asia/Karachi'))).toBe(true);
    expect(d > Carbon.parse('2026-01-01')).toBe(true);
  });

  it('differences', () => {
    const d = Carbon.parse('2026-06-15 14:05:09');
    expect(d.diffInDays('2026-07-01')).toBe(15.413090277777778);
    expect(d.diffInDays('2026-06-01')).toBe(-14.586909722222222);
    expect(d.diffInDays('2026-06-01', true)).toBe(14.586909722222222);
    expect(Math.floor(d.diffInDays('2026-07-01'))).toBe(15);
    expect(d.diffInMonths('2026-08-01')).toBe(1.5294545250896057);
    expect(d.diffInHours('2026-06-14 14:05:09')).toBe(-24);
    const iv = d.diff('2027-08-20 16:00');
    expect([iv.y, iv.m, iv.d, iv.h]).toEqual([1, 2, 5, 1]);
    expect(iv.forHumans()).toBe('1 year 2 months 5 days 1 hour 54 minutes 51 seconds');
    expect(Carbon.parse('2026-06-14 10:20:30').diffForHumans()).toBe('1 day ago');
    expect(Carbon.parse('2026-06-15 13:00').diffForHumans()).toBe('2 hours from now');
    expect(d.diffForHumans('2026-06-01')).toBe('2 weeks after');
    expect(Carbon.parse('2024-02-10').diffForHumans({ parts: 3 })).toBe('2 years 4 months 5 days ago');
    expect(Carbon.parse('2024-02-10').diffForHumans({ parts: 3, join: true })).toBe('2 years, 4 months and 5 days ago');
    expect(Carbon.parse('2026-06-15 10:15:00').diffForHumans({ short: true })).toBe('5m ago');
    expect(Carbon.parse('2026-06-14').diffForHumans({ options: Carbon.ONE_DAY_WORDS })).toBe('yesterday');
    expect(Carbon.parse('2026-06-12 08:30').ago()).toBe('3 days ago');
    expect(Carbon.parse('2026-06-14 09:00').calendar()).toBe('Yesterday at 9:00 AM');
    expect(Carbon.parse('2025-03-01').timespan('2026-06-15')).toBe('1 year, 3 months, 2 weeks');
  });

  it('time zones', () => {
    const d = Carbon.parse('2026-06-15 12:00', 'UTC');
    d.setTimezone('Asia/Karachi');
    expect(d.toDateTimeString()).toBe('2026-06-15 17:00:00');
    const e = Carbon.parse('2026-06-15 12:00', 'UTC');
    e.shiftTimezone('Asia/Karachi');
    expect(e.toIso8601String()).toBe('2026-06-15T12:00:00+05:00');
    expect(Carbon.parse('2026-03-29 00:30', 'Europe/London').addHours(1).toIso8601String()).toBe('2026-03-29T02:30:00+01:00');
    expect(Carbon.parse('2026-07-15', 'Europe/Paris').format('T P e')).toBe('CEST +02:00 Europe/Paris');
    expect(Carbon.parse('2026-06-15', 'Asia/Karachi').utc().tzName()).toBe('UTC');
    expect(new CarbonTimeZone('America/New_York').toOffsetName(Carbon.parse('2026-01-01'))).toBe('-05:00');
    expect(new CarbonTimeZone('Asia/Karachi').getLocation()).toMatchObject({ country_code: 'PK' });
    expect(Carbon.parse('2026-06-15 12:00', '+05:30').tzName()).toBe('+05:30');
    const previous = getDefaultTimezone();
    setDefaultTimezone('Asia/Karachi');
    expect(Carbon.parse('2026-06-15 12:00').tzName()).toBe('Asia/Karachi');
    setDefaultTimezone(previous);
  });

  it('localization', () => {
    const d = Carbon.parse('2026-06-15 14:05:09');
    expect(d.copy().locale('fr').isoFormat('LLLL')).toBe('lundi 15 juin 2026 14:05');
    expect(d.copy().locale('fr').diffForHumans('2026-06-20')).toBe('4 jours avant');
    expect(d.copy().locale('de').translatedFormat('l, j. F Y')).toBe('Montag, 15. Juni 2026');
    expect(d.copy().locale('ar').isoFormat('dddd D MMMM')).toBe('الاثنين 15 يونيو');
    expect(d.copy().locale('ur').diffForHumans('2026-06-15 16:05:09')).toBe('2 گھنٹے پہلے');
    expect(d.copy().locale('ja').calendar('2026-06-14 09:00')).toBe('明日 14:05');
    expect(d.copy().locale('es').dayName()).toBe('lunes');
    Carbon.setLocale('es');
    expect(Carbon.parse('2026-06-15').isoFormat('dddd D [de] MMMM')).toBe('lunes 15 de junio');
    Carbon.setLocale('en');
    expect(Carbon.parseFromLocale('3 juin 2026', 'fr', 'UTC').toDateString()).toBe('2026-06-03');
    expect(Carbon.createFromLocaleIsoFormat('D MMMM YYYY', 'fr', '3 juin 2026', 'UTC')?.toDateString()).toBe('2026-06-03');
    expect(Unit.Hour.plural('fr')).toBe('heures');
    expect(WeekDay.fromName('mercredi', 'fr')).toBe(WeekDay.Wednesday);
    expect([d.copy().locale('fr-ca').locale(), d.copy().locale('zh-hant').locale()]).toEqual(['fr_CA', 'zh_Hant']);
    registerLocale({ locale: 'en_Pirate', messages: { ago: ':time back, arr' } });
    expect(Carbon.parse('2026-06-12 10:20:30').locale('en_Pirate').diffForHumans()).toBe('3 days back, arr');
    Translator.get('fr').setMessages('fr', { ago: 'il y a :time (!)' });
    expect(Carbon.parse('2026-06-12 10:20:30').locale('fr').diffForHumans()).toBe('il y a 3 jours (!)');
    Translator.get('fr').resetMessages('fr');
  });

  it('intervals', () => {
    const iv = CarbonInterval.create('P1Y2M10DT2H30M');
    expect(iv.forHumans()).toBe('1 year 2 months 1 week 3 days 2 hours 30 minutes');
    expect(iv.copy().locale('es').forHumans({ parts: 2, join: true })).toBe('1 año y 2 meses');
    expect(CarbonInterval.hours(36).cascade().forHumans()).toBe('1 day 12 hours');
    expect(CarbonInterval.minutes(90).totalHours()).toBe(1.5);
    expect(CarbonInterval.fromString('2 weeks 3 days').forHumans({ short: true })).toBe('2w 3d');
    expect(CarbonInterval.days(3).addHours(5).spec()).toBe('P3DT5H');
    expect(CarbonInterval.make('PT90M')!.format('%h:%I')).toBe('0:90');
    expect(CarbonInterval.days(2).gt(CarbonInterval.hours(47))).toBe(true);
    expect(Carbon.parse('2026-06-15').add(CarbonInterval.weeks(2)).toDateString()).toBe('2026-06-29');
  });

  it('periods', () => {
    const period = CarbonPeriod.create('2026-06-01', '1 week', '2026-06-30');
    expect(period.toArray().map((d) => d.toDateString())).toEqual(['2026-06-01', '2026-06-08', '2026-06-15', '2026-06-22', '2026-06-29']);
    expect(period.count()).toBe(5);
    expect(String(period)).toBe('Every 1 week from 2026-06-01 to 2026-06-30');
    const days: string[] = [];
    for (const day of CarbonPeriod.create('2026-06-01', '2026-06-07')) days.push(day.format('D d'));
    expect(days).toEqual(['Mon 01', 'Tue 02', 'Wed 03', 'Thu 04', 'Fri 05', 'Sat 06', 'Sun 07']);
    expect(CarbonPeriod.create('2026-06-01', '2026-06-14').filter('isWeekday').count()).toBe(10);
    expect(CarbonPeriod.create('2026-06-01', '2026-06-30').excludeEndDate().count()).toBe(29);
    expect(CarbonPeriod.create('R3/2026-06-01T00:00:00Z/P1M').toArray().map((d) => d.toDateString())).toEqual(['2026-06-01', '2026-07-01', '2026-08-01']);
    expect(Carbon.parse('2026-06-01').daysUntil('2026-06-05').count()).toBe(5);
    expect(CarbonPeriod.create('2026-06-01', '2026-06-10').overlaps('2026-06-05', '2026-06-20')).toBe(true);
  });

  it('enums', () => {
    expect(Carbon.parse('2026-06-15').dayOfWeek()).toBe(WeekDay.Monday.value);
    expect(Month.February.ofTheYear(2026).toDateString()).toBe('2026-02-01');
    expect(Unit.Day.interval(3).forHumans()).toBe('3 days');
    expect(WeekDay.Friday.next(Carbon.parse('2026-06-15')).toDateString()).toBe('2026-06-19');
  });

  it('macros', () => {
    Carbon.macro('isPayday', function (this: Carbon) {
      return this.day() === 25;
    });
    expect(Carbon.parse('2026-06-25').isPayday()).toBe(true);
    expect(CarbonImmutable.parse('2026-06-24').isPayday()).toBe(false);
    expect(Carbon.hasMacro('isPayday')).toBe(true);
  });

  it('testing', () => {
    Carbon.setTestNow(null);
    Carbon.setTestNow('2026-02-28 23:00:00');
    expect([Carbon.now().toDateTimeString(), Carbon.parse('tomorrow').toDateString()]).toEqual(['2026-02-28 23:00:00', '2026-03-01']);
    Carbon.setTestNow(null);
    expect(Carbon.hasTestNow()).toBe(false);
    expect(Carbon.withTestNow('2000-01-01 00:00:00', () => Carbon.now().toDateTimeString())).toBe('2000-01-01 00:00:00');
  });

  it('factories and settings', () => {
    const paris = new FactoryImmutable({ locale: 'fr', timezone: 'Europe/Paris' });
    expect(paris.make('2026-06-15 12:00').isoFormat('LLLL')).toBe('lundi 15 juin 2026 12:00');
    paris.setTestNow('2026-01-01');
    expect(paris.now().toDateString()).toBe('2026-01-01');
    expect(Carbon.parse('2026-01-31').settings({ monthOverflow: false }).addMonth().toDateString()).toBe('2026-02-28');
    expect(String(Carbon.parse('2026-06-15').settings({ toStringFormat: 'd/m/Y' }))).toBe('15/06/2026');
  });

  it('serialization', () => {
    expect(JSON.stringify({ at: Carbon.parse('2026-06-15 10:20:30', 'UTC') })).toBe('{"at":"2026-06-15T10:20:30.000000Z"}');
    const s = Carbon.parse('2026-06-15 10:20:30.123456', 'Asia/Karachi').serialize();
    expect(s).toBe('{"$carbon":1,"type":"date","class":"Carbon","date":"2026-06-15 10:20:30.123456","timezone_type":3,"timezone":"Asia/Karachi","epochNs":"1781500830123456000"}');
    expect(Carbon.fromSerialized(s).toIso8601String()).toBe('2026-06-15T10:20:30+05:00');
    const php = 'O:13:"Carbon\\Carbon":3:{s:4:"date";s:26:"2026-06-15 10:20:30.000000";s:13:"timezone_type";i:3;s:8:"timezone";s:3:"UTC";}';
    expect(Carbon.fromSerialized(php).toDateTimeString()).toBe('2026-06-15 10:20:30');
    FactoryImmutable.getDefaultInstance().serializeUsing('Y-m-d');
    expect(JSON.stringify(Carbon.parse('2026-06-15'))).toBe('"2026-06-15"');
  });

  it('errors and engine', () => {
    let caught: unknown;
    try {
      Carbon.parse('2026-13-45');
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(InvalidFormatError);
    expect((caught as InvalidFormatError).code).toBe('INVALID_FORMAT');
    expect(typeof engineName()).toBe('string');
  });
});
