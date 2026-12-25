/**
 * Members the generated PHP fixtures cannot call: they take callbacks, translator or factory
 * objects, or change static state. Every expected value was measured on PHP Carbon 3.16.1 with
 * tools/research/probe-untested.php (output in tools/research/probe-untested.out.json; keys are
 * quoted in the test names). Where radiocarbon deliberately differs, the test asserts the TS
 * behaviour and cites the documented reason (API-COMPATIBILITY §5, TECHNICAL-DECISIONS D-24).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  Carbon, CarbonImmutable, CarbonInterval, CarbonPeriod, CarbonPeriodImmutable, CONSTANTS, FactoryImmutable,
  MessageCatalogue, NotACarbonClassError, Translator, type CarbonBase,
} from '../../src/index.js';

const DEFAULT_CASCADE = {
  milliseconds: [1000, 'microseconds'], seconds: [1000, 'milliseconds'], minutes: [60, 'seconds'], hours: [60, 'minutes'],
  dayz: [24, 'hours'], weeks: [7, 'dayz'], months: [4, 'weeks'], years: [12, 'months'],
};

let originalTranslator: Translator;
beforeEach(() => {
  originalTranslator = CarbonImmutable.getTranslator();
  CarbonImmutable.setTestNow(CarbonImmutable.parse('2026-06-15 10:20:30', 'UTC'));
});
afterEach(() => {
  CarbonImmutable.setTranslator(originalTranslator);
  CarbonImmutable.setLocale('en');
  CarbonImmutable.resetToStringFormat();
  CarbonInterval.setCascadeFactors(null);
  CarbonInterval.enableFloatSetters(false);
  FactoryImmutable.setCurrentClock(null);
  CarbonImmutable.setTestNow(null);
});

/** [sign, whole seconds, sub-second ns] of a Temporal.Duration, to compare with PHP Time\Duration. */
const parts = (d: { sign: number; hours: number; minutes: number; seconds: number; milliseconds: number; microseconds: number; nanoseconds: number }) => [
  d.sign === 0 ? 1 : d.sign,
  Math.abs(d.hours * 3600 + d.minutes * 60 + d.seconds),
  Math.abs(d.milliseconds * 1_000_000 + d.microseconds * 1000 + d.nanoseconds),
];

describe('differences', () => {
  const a = CarbonImmutable.parse('2026-01-01 00:00:00.250000', 'UTC');
  const b = CarbonImmutable.parse('2026-01-03 05:07:09.500000', 'UTC');

  it('diffAsDuration returns a Temporal.Duration with PHP\'s seconds/nanoseconds (§5 #6) [diffAsDuration*]', () => {
    // PHP returns Time\Duration {seconds: 191229, nanoseconds: 250000000, negative: …}
    expect(parts(a.diffAsDuration(b))).toEqual([1, 191229, 250_000_000]);
    expect(parts(b.diffAsDuration(a))).toEqual([-1, 191229, 250_000_000]);
    expect(parts(b.diffAsDuration(a, true))).toEqual([1, 191229, 250_000_000]);
    const london = CarbonImmutable.parse('2026-03-29 00:00', 'Europe/London');
    expect(parts(london.diffAsDuration(CarbonImmutable.parse('2026-03-29 12:00', 'Asia/Karachi')))).toEqual([1, 25200, 0]);
    expect(Carbon.parse('2026-01-01 00:00:00.250000').diffAsDuration(Carbon.parse('2026-01-03 05:07:09.500000')).toString()).toBe('PT53H7M9.25S');
  });

  const s = CarbonImmutable.parse('2026-06-01 00:00', 'UTC');
  const e = CarbonImmutable.parse('2026-06-15 00:00', 'UTC');

  it('diffFiltered counts the interval steps that pass the callback [diffFiltered*]', () => {
    const onTheHour = (d: CarbonBase) => d.minute() === 0;
    expect(s.diffFiltered(CarbonInterval.minutes(15), onTheHour, s.addHours(5))).toBe(5);
    expect(s.addHours(5).diffFiltered(CarbonInterval.minutes(15), onTheHour, s)).toBe(-5);
    expect(s.addHours(5).diffFiltered(CarbonInterval.minutes(15), onTheHour, s, true)).toBe(5);
    expect(s.diffFiltered(CarbonInterval.days(2), (d) => d.isWeekend(), e)).toBe(2);
  });

  it('diffInDaysFiltered / diffInHoursFiltered [diffInDaysFiltered*, diffInHoursFiltered*]', () => {
    expect(s.diffInDaysFiltered((d) => d.isWeekend(), e)).toBe(4);
    expect(e.diffInDaysFiltered((d) => d.day() % 5 === 0, s)).toBe(-2);
    expect(e.diffInDaysFiltered((d) => d.day() % 5 === 0, s, true)).toBe(2);
    expect(s.diffInHoursFiltered((d) => d.hour() >= 9 && d.hour() < 17, s.addDays(2))).toBe(16);
    // no date: up to the test now (10:20:30)
    expect(CarbonImmutable.parse('2026-06-15 00:00').diffInHoursFiltered((d) => d.hour() % 2 === 0)).toBe(6);
  });
});

describe('conversions', () => {
  const k = CarbonImmutable.parse('2026-06-15 10:20:30.123456', 'Asia/Karachi');

  it('toDateTime / toDateTimeImmutable return a Temporal.ZonedDateTime for PHP\'s DateTime (§5 #6) [toDateTime*]', () => {
    // PHP: DateTime / DateTimeImmutable "2026-06-15 10:20:30.123456 Asia/Karachi +05:00"
    for (const z of [k.toDateTime(), k.toDateTimeImmutable(), Carbon.instance(k).toDateTime()]) {
      expect(z.toString()).toBe('2026-06-15T10:20:30.123456+05:00[Asia/Karachi]');
      expect(z.timeZoneId).toBe('Asia/Karachi');
    }
    // Temporal objects are immutable, so both return the same value object
    expect(k.toDateTime()).toBe(k.toDateTimeImmutable());
  });

  it('cleanupDumpProperties is replaced by debugInfo() and the inspect hook (§5 inventory, M5 note)', () => {
    // PHP returns $this after unsetting dump-only properties. radiocarbon has no such properties.
    expect((k as unknown as Record<string, unknown>).cleanupDumpProperties).toBeUndefined();
    expect(() => (k as unknown as { cleanupDumpProperties(): unknown }).cleanupDumpProperties()).toThrow(TypeError);
    expect(k.debugInfo()).toEqual({ date: '2026-06-15 10:20:30.123456', timezone_type: 3, timezone: 'Asia/Karachi' });
  });
});

describe('localization statics', () => {
  it('executeWithLocale switches the locale for the callback and restores it [executeWithLocale*]', () => {
    const r = CarbonImmutable.executeWithLocale('fr', (loc, tr) => [loc, tr.trans('year', { '%count%': 2, ':count': 2 }), CarbonImmutable.getLocale(), CarbonImmutable.parse('2026-06-15').dayName()]);
    expect(r).toEqual(['fr', '2 ans', 'fr', 'lundi']);
    expect(CarbonImmutable.getLocale()).toBe('en');
    expect(CarbonImmutable.executeWithLocale('xx_NOPE', (loc) => loc)).toBe(false);
    expect(CarbonImmutable.executeWithLocale('en_GB', (loc) => loc)).toBe('en_GB');
    expect(CarbonInterval.executeWithLocale('de', (loc) => [loc, CarbonInterval.hours(3).forHumans()])).toEqual(['de', '3 Stunden']);
    expect(CarbonPeriod.executeWithLocale('es', (loc) => loc)).toBe('es');
    expect(CarbonImmutable.getLocale()).toBe('en');
  });

  it('getTranslationMessageWith reads a message from a given translator [getTranslationMessageWith*]', () => {
    const fr = Translator.get('fr');
    expect([
      CarbonImmutable.getTranslationMessageWith(fr, 'months.1'),
      CarbonImmutable.getTranslationMessageWith(fr, 'months.1', 'de'),
      CarbonImmutable.getTranslationMessageWith(fr, 'nope'),
      CarbonImmutable.getTranslationMessageWith(fr, 'nope', null, 'dflt'),
      CarbonImmutable.getTranslationMessageWith(fr, 'year'),
    ]).toEqual(['février', null, null, 'dflt', ':count an|:count ans']);
    expect(CarbonInterval.getTranslationMessageWith(Translator.get('de'), 'hour')).toBe(':count Stunde|:count Stunden');
  });

  it('translateWith translates with a given translator [translateWith*]', () => {
    const fr = Translator.get('fr');
    expect([
      CarbonImmutable.translateWith(fr, 'year', { ':count': 3 }, 3),
      CarbonImmutable.translateWith(fr, 'year', { ':count': 1 }, 1),
      CarbonImmutable.translateWith(fr, 'ago', { ':time': '2 jours' }),
      CarbonImmutable.translateWith(fr, 'nope'),
      CarbonImmutable.translateWith(Translator.get('ar'), 'day', { ':count': 3 }, 3),
    ]).toEqual(['3 ans', '1 an', 'il y a 2 jours', 'nope', '3 أيام']);
    expect(CarbonInterval.translateWith(Translator.get('de'), 'hour', { ':count': 2 }, 2)).toBe('2 Stunden');
    expect(CarbonPeriod.translateWith(Translator.get('de'), 'period_recurrences', { ':count': 2 }, 2)).toBe('2 mal');
  });

  it('resetToStringFormat restores the default string form, from any class [resetToStringFormat*]', () => {
    const d = CarbonImmutable.parse('2026-06-15 10:20:30');
    FactoryImmutable.getDefaultInstance().setToStringFormat('d/m/Y');
    expect(String(d)).toBe('15/06/2026');
    CarbonImmutable.resetToStringFormat();
    expect(String(d)).toBe('2026-06-15 10:20:30');
    // (PHP's deprecated static setToStringFormat() writes this same default-factory setting)
    // the interval/period statics reset the same setting
    FactoryImmutable.getDefaultInstance().setToStringFormat('d/m/Y');
    CarbonInterval.resetToStringFormat();
    expect(String(d)).toBe('2026-06-15 10:20:30');
    FactoryImmutable.getDefaultInstance().setToStringFormat('d/m/Y');
    CarbonPeriod.resetToStringFormat();
    expect(String(d)).toBe('2026-06-15 10:20:30');
  });

  it('setFallbackLocale copies the fallback messages missing from the current locale [setFallbackLocaleFresh]', () => {
    const tr = new Translator('de');
    CarbonImmutable.setTranslator(tr);
    expect([CarbonImmutable.getFallbackLocale(), CarbonImmutable.translateWith(tr, 'millennium', {}, 2), 'millennium' in tr.getMessages('de')]).toEqual([null, 'millennium', false]);
    CarbonImmutable.setFallbackLocale('fr');
    expect(CarbonImmutable.getFallbackLocale()).toBe('fr');
    expect(tr.getFallbackLocales()).toEqual(['fr']);
    expect(CarbonImmutable.translateWith(tr, 'millennium', {}, 2)).toBe('2 millénaires');
    expect(tr.getMessages('de').millennium).toBe(':count millénaire|:count millénaires');
    // the locale's own messages win
    expect(tr.getMessages('de').year).toBe(':count Jahr|:count Jahre');
    // the fallback locale itself is not loaded into this translator
    expect('fr' in tr.getMessages()).toBe(false);
    expect(CarbonImmutable.parse('2026-06-15').subCenturies(20).diffForHumans(CarbonImmutable.parse('2026-06-15'), { parts: 1 })).toBe('2000 Jahre zuvor');
    // same static on the other classes: setting the same fallback again is a no-op
    CarbonInterval.setFallbackLocale('fr');
    CarbonPeriod.setFallbackLocale('fr');
    expect(tr.getFallbackLocales()).toEqual(['fr']);
  });

  it('setTranslator replaces the default factory translator for every class [setTranslator*]', () => {
    const tr = new Translator('de');
    Carbon.setTranslator(tr);
    expect([CarbonImmutable.getTranslator() === tr, Carbon.getTranslator() === tr, CarbonImmutable.parse('2026-06-15').dayName(), Carbon.parse('2026-06-15').dayName(), CarbonInterval.getTranslator() === tr, CarbonImmutable.getLocale()])
      .toEqual([true, true, 'Montag', 'Montag', true, 'de']);
    const fr = new Translator('fr');
    CarbonInterval.setTranslator(fr);
    expect([CarbonImmutable.getTranslator() === fr, CarbonInterval.days(2).forHumans()]).toEqual([true, '2 jours']);
    CarbonPeriod.setTranslator(fr);
    expect(String(CarbonPeriod.create('2026-01-01', '2026-01-03'))).toBe('Tous les 1 jour de 2026-01-01 à 2026-01-03');
    CarbonPeriodImmutable.setTranslator(tr);
    expect(CarbonImmutable.getTranslator()).toBe(tr);
  });
});

describe('local translators [setLocalTranslator*]', () => {
  it('Carbon changes in place; CarbonImmutable returns a copy (immutability, as D-24 #7 for locale())', () => {
    const m = Carbon.parse('2026-06-15');
    const m2 = m.setLocalTranslator(Translator.get('de'));
    expect([m2.dayName(), m2 === m, m.locale()]).toEqual(['Montag', true, 'de']);
    // PHP: ['lundi', 'fr', true, true, true] - it assigns the translator on the immutable receiver
    const d = CarbonImmutable.parse('2026-06-15');
    const f = d.setLocalTranslator(Translator.get('fr'));
    expect([f.dayName(), f.locale(), f.hasLocalTranslator(), d.hasLocalTranslator(), f === d]).toEqual(['lundi', 'fr', true, false, false]);
  });
  it('CarbonInterval changes in place', () => {
    const i = CarbonInterval.hours(2);
    const j = i.setLocalTranslator(Translator.get('fr'));
    expect([j.forHumans(), j === i, i.hasLocalTranslator()]).toEqual(['2 heures', true, true]);
  });
  it('periods keep the global translator for toString(), as PHP does', () => {
    const p = CarbonPeriod.create('2026-01-01', '2026-01-03');
    const q = p.setLocalTranslator(Translator.get('fr'));
    expect([String(q), q === p, q.hasLocalTranslator()]).toEqual(['Every 1 day from 2026-01-01 to 2026-01-03', true, true]);
    // PHP returns the same CarbonPeriodImmutable; radiocarbon a copy (D-24 #7)
    const pi = CarbonPeriodImmutable.create('2026-01-01', '2026-01-03');
    const qi = pi.setLocalTranslator(Translator.get('fr'));
    expect([String(qi), qi === pi, String(pi), pi.hasLocalTranslator(), qi.translate('day', { ':count': 2 }, 2)])
      .toEqual(['Every 1 day from 2026-01-01 to 2026-01-03', false, 'Every 1 day from 2026-01-01 to 2026-01-03', false, '2 jours']);
  });
});

describe('CarbonInterval static options and steps', () => {
  it('setCascadeFactors changes cascade(), getFactor() and totals [setCascadeFactors, cascadeDefaults]', () => {
    CarbonInterval.setCascadeFactors({ minute: [60, 'seconds'], hour: [60, 'minutes'], day: [8, 'hours'], week: [5, 'days'] });
    expect([
      CarbonInterval.fromString('1d 9h').cascade().forHumans(),
      CarbonInterval.hours(20).cascade().forHumans(),
      CarbonInterval.getFactor('days', 'week'),
      CarbonInterval.days(12).cascade().totalWeeks(),
    ]).toEqual(['2 days 1 hour', '2 days 4 hours', 5, 2.4]);
    // TS: null restores Carbon's defaults (PHP needs the default array passed back)
    CarbonInterval.setCascadeFactors(null);
    expect(CarbonInterval.getCascadeFactors()).toEqual(DEFAULT_CASCADE);
    expect(CarbonInterval.fromString('1d 9h').cascade().forHumans()).toBe('1 day 9 hours');
  });

  it('enableFloatSetters spreads the fraction onto smaller units [enableFloatSetters]', () => {
    const off = CarbonInterval.hours(0).set('hours', 2.5);
    expect([off.h, off.i]).toEqual([2, 0]);
    CarbonInterval.enableFloatSetters();
    const on = CarbonInterval.hours(0).set('hours', 2.5);
    const on2 = CarbonInterval.days(0).set('days', 1.25);
    const on3 = CarbonInterval.years(0).set('years', 1.5);
    expect([[on.h, on.i, on.s], [on2.d, on2.h, on2.i], [on3.y, on3.m, on3.d]]).toEqual([[2, 30, 0], [1, 6, 0], [1, 0, 0]]);
    CarbonInterval.enableFloatSetters(false);
    const back = CarbonInterval.hours(0).set('hours', 2.5);
    expect([back.h, back.i]).toEqual([2, 0]);
  });

  it('setStep makes add()/sub() and periods call the step function [setStep, setStepPeriod]', () => {
    const ci = CarbonInterval.day();
    ci.setStep((date, negated) => (negated ? (date as CarbonImmutable).subWeekdays(1) : (date as CarbonImmutable).addWeekdays(1)));
    const fri = CarbonImmutable.parse('2026-06-19 08:00');
    expect([ci.getStep() !== null, fri.add(ci).format('D Y-m-d H:i'), fri.sub(ci).format('D Y-m-d H:i'), CarbonImmutable.parse('2026-06-22').sub(ci).format('D Y-m-d')])
      .toEqual([true, 'Mon 2026-06-22 08:00', 'Thu 2026-06-18 08:00', 'Fri 2026-06-19']);
    ci.setStep(null);
    expect([fri.add(ci).format('D Y-m-d'), ci.getStep()]).toEqual(['Sat 2026-06-20', null]);

    const weekdays = CarbonInterval.day();
    weekdays.setStep((date, negated) => (date as CarbonImmutable).addWeekdays(negated ? -1 : 1));
    expect(CarbonPeriod.create('2026-06-18', weekdays, '2026-06-24').toArray().map((d) => d.format('D d'))).toEqual(['Thu 18', 'Fri 19', 'Mon 22', 'Tue 23', 'Wed 24']);
  });
});

describe('CarbonPeriod', () => {
  it('forEach calls the callback with each date [forEach, forEachImmutable]', () => {
    const seen: string[] = [];
    CarbonPeriod.create('2026-01-30', '2026-02-02').forEach((d) => seen.push(`${d.format('Y-m-d')}:${d.constructor.name}`));
    expect(seen).toEqual(['2026-01-30:Carbon', '2026-01-31:Carbon', '2026-02-01:Carbon', '2026-02-02:Carbon']);
    const seenI: string[] = [];
    CarbonPeriodImmutable.create('2026-01-30', '2 days', 3).forEach((d) => seenI.push(`${d.format('Y-m-d')}:${d.constructor.name}`));
    expect(seenI).toEqual(['2026-01-30:CarbonImmutable', '2026-02-01:CarbonImmutable', '2026-02-03:CarbonImmutable']);
  });

  const firstN = (p: Iterable<CarbonBase>, n: number) => {
    const out: string[] = [];
    for (const d of p) {
      out.push(d.format('m-d'));
      if (out.length === n) break;
    }
    return out;
  };

  it('getFilters / setFilters: setFilters replaces every filter, end-date filter included [filters]', () => {
    const weekday = (d: CarbonBase) => d.isWeekday();
    const p = CarbonPeriod.create('2026-06-12', '2026-06-22');
    expect(p.getFilters()).toEqual([[CarbonPeriod.END_DATE_FILTER, null]]);
    const p2 = p.setFilters([[weekday, 'wd']]);
    expect(p2).toBe(p);
    expect(p.getFilters().map(([f, name]) => [f === weekday, name])).toEqual([[true, 'wd']]);
    // the end-date filter is gone, so iteration no longer stops at 06-22
    expect(firstN(p, 6)).toEqual(['06-12', '06-15', '06-16', '06-17', '06-18', '06-19']);
    expect([p.hasFilter('wd'), p.isUnfilteredAndEndLess()]).toEqual([true, false]);
  });

  it('setFilters on CarbonPeriodImmutable returns a copy [filtersImmutable]', () => {
    const p = CarbonPeriodImmutable.create('2026-06-12', '2026-06-16');
    const q = p.setFilters([[(d: CarbonBase) => d.day() % 2 === 0, null]]);
    expect([p.getFilters().length, q.getFilters().length, firstN(q, 4), q.isUnfilteredAndEndLess(), p.toArray().map((d) => d.format('m-d'))])
      .toEqual([1, 1, ['06-12', '06-14', '06-16', '06-18'], false, ['06-12', '06-13', '06-14', '06-15', '06-16']]);
  });

  it('getIterator returns a JS generator of the dates (PHP: a keyed Generator) [getIterator]', () => {
    const it = CarbonPeriod.create('2026-01-01', '2026-01-03').getIterator();
    expect(typeof it.next).toBe('function');
    expect([...it].map((d, k) => `${k}=${d.format('m-d')}`)).toEqual(['0=01-01', '1=01-02', '2=01-03']);
  });

  it('setDateClass changes the class of the dates and the IMMUTABLE option [setDateClass*]', () => {
    const p = CarbonPeriod.create('2026-01-01', '2026-01-02');
    expect([p.getDateClass(), p.current()?.constructor, Boolean(p.getOptions() & CarbonPeriod.IMMUTABLE)]).toEqual([Carbon, Carbon, false]);
    const q = p.setDateClass(CarbonImmutable);
    expect([q === p, p.getDateClass(), p.toArray()[0]?.constructor, Boolean(p.getOptions() & CarbonPeriod.IMMUTABLE)]).toEqual([true, CarbonImmutable, CarbonImmutable, true]);

    const pi = CarbonPeriodImmutable.create('2026-01-01', '2026-01-02');
    const qi = pi.setDateClass(Carbon);
    expect([qi === pi, pi.getDateClass(), qi.getDateClass(), qi.toArray()[0]?.constructor, Boolean(qi.getOptions() & CarbonPeriod.IMMUTABLE), pi.toArray()[0]?.constructor])
      .toEqual([false, CarbonImmutable, Carbon, Carbon, false, CarbonImmutable]);

    // PHP: NotACarbonClassException for DateTime
    expect(() => CarbonPeriod.create('2026-01-01', '2026-01-02').setDateClass(Date as never)).toThrow(NotACarbonClassError);
  });

  it('toDatePeriod returns a period copy (PHP: a native DatePeriod; §5 #6) [toDatePeriod]', () => {
    const p = CarbonPeriod.create('2026-01-01 10:00', '1 day', '2026-01-03 10:00');
    const dp = p.toDatePeriod();
    expect(dp).toBeInstanceOf(CarbonPeriod);
    expect(dp).not.toBe(p);
    // PHP: DateTime 2026-01-01 10:00, 2026-01-02 10:00, 2026-01-03 10:00; interval %d = 1
    expect(dp.toArray().map((d) => d.format('Y-m-d H:i'))).toEqual(['2026-01-01 10:00', '2026-01-02 10:00', '2026-01-03 10:00']);
    expect(dp.getDateInterval().format('%d')).toBe('1');
  });
});

describe('FactoryImmutable', () => {
  it('setHumanDiffOptions / enableHumanDiffOption / disableHumanDiffOption [humanDiffOptions]', () => {
    const f = new FactoryImmutable();
    const same = () => f.make('2026-06-15 10:20:30').diffForHumans(f.make('2026-06-15 10:20:30'));
    expect(f.getHumanDiffOptions()).toBe(0);
    f.setHumanDiffOptions(CONSTANTS.NO_ZERO_DIFF);
    expect([f.getHumanDiffOptions(), same()]).toEqual([1, '1 second before']);
    f.enableHumanDiffOption(CONSTANTS.JUST_NOW);
    expect([f.getHumanDiffOptions(), same()]).toEqual([3, '1 second before']);
    f.disableHumanDiffOption(CONSTANTS.NO_ZERO_DIFF);
    expect(f.getHumanDiffOptions()).toBe(2);
    f.disableHumanDiffOption(CONSTANTS.JUST_NOW);
    expect([f.getHumanDiffOptions(), same()]).toEqual([0, '0 seconds before']);
    expect(CarbonImmutable.getHumanDiffOptions()).toBe(0);
  });

  it('mergeSettings / setSettings [settings]', () => {
    const f = new FactoryImmutable({ locale: 'fr' });
    expect(f.getSettings()).toEqual({ locale: 'fr' });
    expect(f.mergeSettings({ timezone: 'Asia/Karachi', locale: 'de' })).toBe(f);
    expect(f.getSettings()).toEqual({ locale: 'de', timezone: 'Asia/Karachi' });
    const d = f.make('2026-06-15 10:00') as CarbonImmutable;
    expect([d.tzName(), d.locale(), d.dayName()]).toEqual(['Asia/Karachi', 'de', 'Montag']);
    expect(f.setSettings({ strictMode: false })).toBe(f);
    expect(f.getSettings()).toEqual({ strictMode: false });
    const d2 = f.make('2026-06-15 10:00') as CarbonImmutable;
    expect([d2.tzName(), d2.locale()]).toEqual(['UTC', 'en']);
    f.mergeSettings({ monthOverflow: false });
    expect(f.getSettings()).toEqual({ strictMode: false, monthOverflow: false });
    expect((f.make('2026-01-31') as CarbonImmutable).addMonth().toDateString()).toBe('2026-02-28');
  });

  it('setClassName changes the class the factory creates [setClassName]', () => {
    const f = new FactoryImmutable();
    expect(f.getClassName()).toBe(CarbonImmutable);
    expect(f.setClassName(Carbon)).toBe(f);
    expect(f.getClassName()).toBe(Carbon);
    expect([f.make('2026-01-01'), f.parse('2026-01-01'), f.create('2026-01-01')].map((d) => d?.constructor)).toEqual([Carbon, Carbon, Carbon]);
    // PHP: now() throws TypeError (FactoryImmutable::now() is declared to return CarbonImmutable), a PHP type-system artefact as D-24 #6
    expect(f.now()).toBeInstanceOf(Carbon);
  });

  it('setCurrentClock makes a factory the active one for the static methods [setCurrentClock]', () => {
    const f = new FactoryImmutable();
    f.setTestNow(CarbonImmutable.parse('2000-01-02 03:04:05'));
    expect([FactoryImmutable.getCurrentClock() === null, FactoryImmutable.getInstance() === FactoryImmutable.getDefaultInstance()]).toEqual([true, true]);
    FactoryImmutable.setCurrentClock(f);
    expect(FactoryImmutable.getInstance()).toBe(f);
    expect(CarbonImmutable.now().toDateTimeString()).toBe('2000-01-02 03:04:05');
    FactoryImmutable.setCurrentClock(null);
    expect(FactoryImmutable.getInstance()).toBe(FactoryImmutable.getDefaultInstance());
    expect(CarbonImmutable.now().toDateTimeString()).toBe('2026-06-15 10:20:30');
  });

  it('setTranslator and the localization statics read the factory translator [factorySetTranslator]', () => {
    const f = new FactoryImmutable();
    const tr = new Translator('fr');
    f.setTranslator(tr);
    expect([
      f.getTranslator() === tr,
      (f.make('2026-06-15') as CarbonImmutable).dayName(),
      CarbonImmutable.parse('2026-06-15').dayName(),
      f.getLocale(),
      f.translateWith(tr, 'year', { ':count': 2 }, 2),
      f.getTranslationMessageWith(tr, 'months.0'),
      f.executeWithLocale('de', (l) => [l, (f.make('2026-06-15') as CarbonImmutable).dayName()]),
      f.getLocale(),
      CarbonImmutable.getLocale(),
    ]).toEqual([true, 'lundi', 'Monday', 'fr', '2 ans', 'janvier', ['de', 'Montag'], 'fr', 'en']);
  });

  it('setWeekendDays applies to the dates of that factory only [setWeekendDays]', () => {
    const f = new FactoryImmutable();
    f.setWeekendDays([CONSTANTS.FRIDAY, CONSTANTS.SATURDAY]);
    expect([
      f.getWeekendDays(),
      (f.make('2026-06-19') as CarbonImmutable).isWeekend(),
      (f.make('2026-06-21') as CarbonImmutable).isWeekend(),
      CarbonImmutable.parse('2026-06-19').isWeekend(),
      CarbonImmutable.getWeekendDays(),
      (f.make('2026-06-18') as CarbonImmutable).addWeekdays(1).toDateString(),
    ]).toEqual([[5, 6], true, false, false, [6, 0], '2026-06-21']);
  });
});

describe('Translator', () => {
  it('getFromCatalogue reads a catalogue and its fallback catalogues, else returns the id [getFromCatalogue]', () => {
    const tr = new Translator('fr_CA');
    const c = tr.getCatalogue('fr_CA');
    expect(c).toBeInstanceOf(MessageCatalogue);
    expect([tr.getFromCatalogue(c, 'months.0'), tr.getFromCatalogue(c, 'year'), tr.getFromCatalogue(c, 'nope'), tr.getFromCatalogue(c, 'nope', 'messages')])
      .toEqual(['janvier', ':count an|:count ans', 'nope', 'nope']);
    // TS extension: a locale instead of a catalogue
    expect(tr.getFromCatalogue('fr_CA', 'months.0')).toBe('janvier');
  });

  it('setFallbackLocales records the locales without loading them [setFallbackLocales]', () => {
    const tr = new Translator('xx');
    tr.setMessages('xx', { hello: 'Hi' });
    expect([tr.getFallbackLocales(), tr.trans('year', { '%count%': 1, ':count': 1 })]).toEqual([[], 'year']);
    tr.setFallbackLocales(['de']);
    // PHP: still "year" - the "de" messages are not in this translator
    expect([tr.getFallbackLocales(), tr.trans('year', { '%count%': 1, ':count': 1 }), tr.trans('hello')]).toEqual([['de'], 'year', 'Hi']);
    // once loaded, the fallback is used
    tr.setMessages('de', {});
    expect(tr.trans('year', { '%count%': 1, ':count': 1 })).toBe('1 Jahr');
  });

  it('setTranslations merges messages into the current locale [setTranslations]', () => {
    const tr = new Translator('en');
    expect(tr.setTranslations({ custom: 'Custom :x', year: ':count yr|:count yrs' })).toBe(tr);
    expect([
      tr.trans('custom', { ':x': '!' }),
      tr.trans('year', { '%count%': 3, ':count': 3 }),
      tr.trans('month', { '%count%': 3, ':count': 3 }),
      CarbonImmutable.parse('2026-06-15').setLocalTranslator(tr).diffForHumans(CarbonImmutable.parse('2029-06-15'), CONSTANTS.DIFF_ABSOLUTE),
    ]).toEqual(['Custom !', '3 yrs', '3 months', '3 yrs']);
  });

  it('setDirectories replaces the locale sources [setDirectories]', () => {
    const tr = new Translator('en');
    expect(tr.getDirectories().length).toBe(1);
    expect(tr.setDirectories([])).toBe(tr);
    expect(tr.getDirectories()).toEqual([]);
    // no source left: "fr" cannot be loaded and the locale stays "en" (PHP: same)
    tr.setLocale('fr');
    expect(tr.getLocale()).toBe('en');
    // TS: the built-in data is the "radiocarbon:builtin" source (D-13)
    tr.setDirectories(['radiocarbon:builtin']);
    tr.setLocale('fr');
    expect(tr.getLocale()).toBe('fr');
  });
});
