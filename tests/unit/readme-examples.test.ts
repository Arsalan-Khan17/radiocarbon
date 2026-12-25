/**
 * Every example in README.md. Asserted values are the README's commented outputs; the uncommented calls
 * must at least run. Outputs were cross-checked against PHP Carbon 3.16.1 when the README was written.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Carbon, CarbonImmutable, CarbonInterval, CarbonPeriod, CarbonTimeZone, FactoryImmutable, Unit, WeekDay, engineName, setDefaultTimezone, getDefaultTimezone } from '../../src/index.js';

declare module '../../src/index.js' {
  interface CarbonMacros {
    isPayday(): boolean;
  }
}

beforeEach(() => CarbonImmutable.setTestNow('2026-06-15 10:20:30'));
afterEach(() => {
  CarbonImmutable.setTestNow(null);
  Carbon.setLocale('en');
  CarbonImmutable.resetMacros();
});

describe('README examples', () => {
  it('intro and quick start', () => {
    expect(CarbonImmutable.parse('2026-01-31').addMonthNoOverflow().toDateString()).toBe('2026-02-28');
    expect(CarbonImmutable.parse('2026-06-14 10:20:30').diffForHumans()).toBe('1 day ago');
    expect(CarbonImmutable.parse('2026-06-15 14:05').locale('fr').isoFormat('LLLL')).toBe('lundi 15 juin 2026 14:05');
    expect(CarbonImmutable.now('Asia/Karachi').toDateTimeString()).toBe('2026-06-15 15:20:30');
    const d = CarbonImmutable.parse('2026-06-15 14:05:09');
    expect(d.addDays(10).toDateString()).toBe('2026-06-25');
    expect(d.format('l jS \\of F Y h:i:s A')).toBe('Monday 15th of June 2026 02:05:09 PM');
    expect(d.diffForHumans('2026-06-01')).toBe('2 weeks after');
    expect(d.locale('de').translatedFormat('l, j. F Y')).toBe('Montag, 15. Juni 2026');
  });

  it('mutable and immutable', () => {
    const mutable = Carbon.parse('2026-01-31');
    mutable.addMonth();
    expect(mutable.toDateString()).toBe('2026-03-03');
    const date = CarbonImmutable.parse('2026-01-31');
    const next = date.addMonthNoOverflow();
    expect([date.toDateString(), next.toDateString()]).toEqual(['2026-01-31', '2026-02-28']);
    expect([date.year(), date.year(2020).year(), date.dayName(), CarbonImmutable.parse('1990-06-16').age()]).toEqual([2026, 2020, 'Saturday', 35]);
  });

  it('creating dates', () => {
    expect(CarbonImmutable.parse('2026-03-14 15:09:26', 'UTC').toIso8601String()).toBe('2026-03-14T15:09:26+00:00');
    expect(CarbonImmutable.parse('next friday 9am').toDateTimeString()).toBe('2026-06-19 09:00:00');
    expect(CarbonImmutable.create(2026, 2, 28, 18, 30, 0, 'Europe/London')?.toRfc2822String()).toBe('Sat, 28 Feb 2026 18:30:00 +0000');
    expect(CarbonImmutable.createFromFormat('d/m/Y H:i', '31/12/2026 23:59', 'UTC')?.toDateTimeString()).toBe('2026-12-31 23:59:00');
    CarbonImmutable.now(); CarbonImmutable.today(); CarbonImmutable.tomorrow(); CarbonImmutable.yesterday();
    CarbonImmutable.createFromTimestamp(1781500830, 'Asia/Karachi');
    CarbonImmutable.instance(new Date());
    for (const s of ['first monday of next month', '+2 weeks', 'last day of february']) expect(CarbonImmutable.parse(s)).toBeInstanceOf(CarbonImmutable);
  });

  it('formatting', () => {
    const d = CarbonImmutable.parse('2026-06-15 14:05:09');
    expect(d.format('Y-m-d H:i:s')).toBe('2026-06-15 14:05:09');
    expect(d.isoFormat('dddd, MMMM Do YYYY, h:mm a')).toBe('Monday, June 15th 2026, 2:05 pm');
    expect(d.toFormattedDateString()).toBe('Jun 15, 2026');
    expect(d.toDayDateTimeString()).toBe('Mon, Jun 15, 2026 2:05 PM');
    expect(String(d)).toBe('2026-06-15 14:05:09');
    d.toIso8601String(); d.toAtomString(); d.toRfc2822String(); d.toCookieString();
  });

  it('arithmetic and boundaries', () => {
    const d = CarbonImmutable.parse('2026-06-15 14:05:09');
    expect(d.addDays(10).toDateString()).toBe('2026-06-25');
    expect(d.subWeeks(2).toDateString()).toBe('2026-06-01');
    expect(d.addYears(1).startOfMonth().toDateTimeString()).toBe('2027-06-01 00:00:00');
    expect(d.endOfWeek().toDateTimeString()).toBe('2026-06-21 23:59:59');
    expect(d.next(Carbon.FRIDAY).toDateString()).toBe('2026-06-19');
    expect(d.addWeekdays(5).toDateString()).toBe('2026-06-22');
    d.addMonthsNoOverflow(1); d.addUnit('hour', 3); d.add(2, 'days'); d.add('P1DT2H');
    d.startOfDay(); d.endOfQuarter(); d.firstOfMonth(Carbon.MONDAY); d.roundHour();
  });

  it('comparison', () => {
    const d = CarbonImmutable.parse('2026-06-15 14:05:09');
    expect([d.isWeekend(), d.isMonday(), d.gt('2026-01-01'), d.between('2026-06-01', '2026-06-30'), d.isSameMonth('2026-06-30'), d.isBirthday(CarbonImmutable.parse('1990-06-15'))]).toEqual([false, true, true, true, true, true]);
    d.eq('2026-06-15 14:05:09'); d.lte('2026-07-01'); d.isToday(); d.isFuture(); d.isLeapYear();
    d.min('2026-01-01'); d.closest('2026-01-01', '2026-07-01');
    expect(d > CarbonImmutable.parse('2026-01-01')).toBe(true);
  });

  it('differences', () => {
    const d = CarbonImmutable.parse('2026-06-15 14:05:09');
    expect(d.diffInDays('2026-07-01')).toBe(15.413090277777778);
    expect(d.diffInMonths('2026-08-01')).toBe(1.5294545250896057);
    expect(d.diffInHours('2026-06-14 14:05:09')).toBe(-24);
    expect(Math.floor(d.diffInDays('2026-07-01'))).toBe(15);
    const iv = d.diff('2027-08-20 16:00');
    expect([iv.y, iv.m, iv.d]).toEqual([1, 2, 5]);
    expect(iv.forHumans()).toBe('1 year 2 months 5 days 1 hour 54 minutes 51 seconds');
    expect(CarbonImmutable.parse('2026-06-15 13:00').diffForHumans()).toBe('2 hours from now');
    expect(CarbonImmutable.parse('2024-02-10').diffForHumans({ parts: 3 })).toBe('2 years 4 months 5 days ago');
    expect(CarbonImmutable.parse('2026-06-15 10:15:00').diffForHumans({ short: true })).toBe('5m ago');
    d.ago(); d.fromNow(); d.toNow(); d.timespan('2025-01-01');
    expect([typeof Carbon.JUST_NOW, typeof Carbon.ONE_DAY_WORDS, typeof Carbon.ROUND]).toEqual(['number', 'number', 'number']);
  });

  it('time zones', () => {
    expect(CarbonImmutable.parse('2026-06-15 12:00', 'UTC').setTimezone('Asia/Karachi').toDateTimeString()).toBe('2026-06-15 17:00:00');
    expect(CarbonImmutable.parse('2026-06-15 12:00', 'UTC').shiftTimezone('Asia/Karachi').toIso8601String()).toBe('2026-06-15T12:00:00+05:00');
    expect(CarbonImmutable.parse('2026-03-29 00:30', 'Europe/London').addHours(1).toIso8601String()).toBe('2026-03-29T02:30:00+01:00');
    expect(new CarbonTimeZone('America/New_York').toOffsetName(CarbonImmutable.parse('2026-01-01'))).toBe('-05:00');
    const previous = getDefaultTimezone();
    setDefaultTimezone('Asia/Karachi');
    setDefaultTimezone(previous);
  });

  it('localization', () => {
    const d = CarbonImmutable.parse('2026-06-15 14:05:09');
    expect(d.locale('fr').isoFormat('LLLL')).toBe('lundi 15 juin 2026 14:05');
    expect(d.locale('fr').diffForHumans('2026-06-20')).toBe('4 jours avant');
    expect(d.locale('ar').isoFormat('dddd D MMMM')).toBe('الاثنين 15 يونيو');
    expect(d.locale('ur').diffForHumans('2026-06-15 16:05:09')).toBe('2 گھنٹے پہلے');
    expect(d.locale('ja').calendar('2026-06-14 09:00')).toBe('明日 14:05');
    Carbon.setLocale('es');
    expect(Carbon.parse('2026-06-15').isoFormat('dddd D [de] MMMM')).toBe('lunes 15 de junio');
    Carbon.setLocale('en');
    expect(CarbonImmutable.parseFromLocale('3 juin 2026', 'fr', 'UTC').toDateString()).toBe('2026-06-03');
    expect(Unit.Hour.plural('fr')).toBe('heures');
    expect(WeekDay.fromName('mercredi', 'fr')).toBe(WeekDay.Wednesday);
    expect([d.locale('fr-ca').locale(), d.locale('zh-hant').locale()]).toEqual(['fr_CA', 'zh_Hant']);
  });

  it('intervals and periods', () => {
    const iv = CarbonInterval.create('P1Y2M10DT2H30M');
    expect(iv.forHumans()).toBe('1 year 2 months 1 week 3 days 2 hours 30 minutes');
    expect(iv.locale('es').forHumans({ parts: 2, join: true })).toBe('1 año y 2 meses');
    expect(CarbonInterval.hours(36).cascade().forHumans()).toBe('1 day 12 hours');
    expect(CarbonInterval.minutes(90).totalHours()).toBe(1.5);
    expect(CarbonInterval.fromString('2 weeks 3 days').forHumans({ short: true })).toBe('2w 3d');
    CarbonImmutable.parse('2026-06-15').add(CarbonInterval.days(3));
    const period = CarbonPeriod.create('2026-06-01', '1 week', '2026-06-30');
    expect(period.toArray().map((x) => x.toDateString())).toEqual(['2026-06-01', '2026-06-08', '2026-06-15', '2026-06-22', '2026-06-29']);
    expect(period.count()).toBe(5);
    expect(String(period)).toBe('Every 1 week from 2026-06-01 to 2026-06-30');
    const days: string[] = [];
    for (const day of CarbonPeriod.create('2026-06-01', '2026-06-07')) days.push(day.toDateString());
    expect(days.length).toBe(7);
    expect(CarbonPeriod.create('2026-06-01', '2026-06-14').filter('isWeekday').count()).toBe(10);
    expect(CarbonImmutable.parse('2026-06-01').daysUntil('2026-06-05')).toBeInstanceOf(CarbonPeriod);
  });

  it('macros', () => {
    CarbonImmutable.macro('isPayday', function (this: CarbonImmutable) {
      return this.day() === 25;
    });
    expect(CarbonImmutable.parse('2026-06-25').isPayday()).toBe(true);
  });

  it('test clock, factories, serialization, engine', () => {
    CarbonImmutable.setTestNow(null);
    expect(CarbonImmutable.withTestNow('2000-01-01 00:00:00', () => CarbonImmutable.now().toDateTimeString())).toBe('2000-01-01 00:00:00');
    const paris = new FactoryImmutable({ locale: 'fr', timezone: 'Europe/Paris' });
    expect(paris.make('2026-06-15 12:00').isoFormat('LLLL')).toBe('lundi 15 juin 2026 12:00');
    paris.setTestNow('2026-01-01');
    expect(paris.now().toDateString()).toBe('2026-01-01');
    CarbonImmutable.parse('2026-01-31').settings({ monthOverflow: false }).addMonth();
    expect(JSON.stringify({ at: CarbonImmutable.parse('2026-06-15 10:20:30', 'UTC') })).toBe('{"at":"2026-06-15T10:20:30.000000Z"}');
    const s = CarbonImmutable.parse('2026-06-15 10:20:30.123456', 'Asia/Karachi').serialize();
    expect(s).toBe('{"$carbon":1,"type":"date","class":"CarbonImmutable","date":"2026-06-15 10:20:30.123456","timezone_type":3,"timezone":"Asia/Karachi","epochNs":"1781500830123456000"}');
    expect(CarbonImmutable.fromSerialized(s).toIso8601String()).toBe('2026-06-15T10:20:30+05:00');
    expect(typeof engineName()).toBe('string');
  });
});
