/** TS-specific behaviour of CarbonInterval / CarbonPeriod (fixtures cover Carbon parity). */
import { describe, expect, it } from 'vitest';
import { Carbon, CarbonImmutable, CarbonInterval, CarbonPeriod, CarbonPeriodImmutable, EndlessPeriodError, END_ITERATION, Unit, WeekDay, Month, UnsupportedOperationError } from '../../src/index.js';

describe('CarbonPeriod iteration (spec §14)', () => {
  it('is iterable with for…of and spread', () => {
    const period = CarbonPeriod.create('2026-01-01', '2026-01-10').every('3 days');
    expect([...period].map((d) => d.toDateString())).toEqual(['2026-01-01', '2026-01-04', '2026-01-07', '2026-01-10']);
  });
  it('nested iteration does not share the cursor', () => {
    const p = CarbonPeriodImmutable.create('2026-01-01', '2026-01-03');
    const pairs: string[] = [];
    for (const a of p) for (const b of p) pairs.push(`${a.day()}${b.day()}`);
    expect(pairs).toHaveLength(9);
  });
  it('endless periods iterate lazily but refuse eager operations', () => {
    const p = CarbonPeriod.create('2026-01-01').setRecurrences(Infinity);
    const firstThree: string[] = [];
    for (const d of p) {
      firstThree.push(d.toDateString());
      if (firstThree.length === 3) break;
    }
    expect(firstThree).toEqual(['2026-01-01', '2026-01-02', '2026-01-03']);
    expect(() => p.toArray()).toThrow(EndlessPeriodError);
    expect(() => p.count()).toThrow(EndlessPeriodError);
  });
  it('maxIterations guards very long finite periods', () => {
    const saved = CarbonPeriod.maxIterations;
    CarbonPeriod.maxIterations = 5;
    try {
      expect(() => CarbonPeriod.create('2026-01-01', '2026-12-31').toArray()).toThrow(EndlessPeriodError);
    } finally {
      CarbonPeriod.maxIterations = saved;
    }
  });
  it('filters can stop the iteration with END_ITERATION', () => {
    const p = CarbonPeriod.create('2026-01-01', '2026-01-31').filter((d) => (d.day() > 3 ? END_ITERATION : true));
    expect(p.count()).toBe(3);
  });
  it('mutable vs immutable periods', () => {
    const m = CarbonPeriod.create('2026-01-01', '2026-01-05');
    expect(m.excludeEndDate()).toBe(m);
    const i = CarbonPeriodImmutable.create('2026-01-01', '2026-01-05');
    const j = i.excludeEndDate();
    expect(j).not.toBe(i);
    expect(i.count()).toBe(5);
    expect(j.count()).toBe(4);
    expect(m.first()).toBeInstanceOf(Carbon);
    expect(i.first()).toBeInstanceOf(CarbonImmutable);
  });
  it('from()/to() are aliases of since()/until() (spec §14)', () => {
    expect(CarbonPeriod.create().from('2026-01-01').to('2026-01-03').count()).toBe(3);
  });
});

describe('CarbonInterval (spec §13)', () => {
  it('fluent creation and totals (spec example)', () => {
    expect(CarbonInterval.days(3).addHours(5).addMinutes(30).totalHours()).toBe(77.5);
  });
  it('is mutable like Carbon', () => {
    const i = CarbonInterval.days(2);
    expect(i.add('3 hours')).toBe(i);
    expect(i.copy()).not.toBe(i);
  });
  it('converts to/from Temporal.Duration', () => {
    const d = CarbonInterval.make('P1DT2H')!.toDuration();
    expect(d.toString()).toBe('P1DT2H');
    expect(CarbonInterval.fromDuration(d.negated()).spec(false, true)).toBe('-PT26H');
  });
  it('mixed-sign intervals cannot become a Temporal.Duration', () => {
    const i = CarbonInterval.create(0, 0, 0, 1, -3);
    expect(() => i.toDuration()).toThrow(UnsupportedOperationError);
  });
  it('diff() keeps start/end and %a', () => {
    const i = CarbonImmutable.parse('2026-01-01').diff('2026-03-15');
    expect(i.format('%m months %d days (%a total)')).toBe('2 months 14 days (73 total)');
    expect(i.start()!.toDateString()).toBe('2026-01-01');
  });
  it('stepped intervals apply through date arithmetic', () => {
    expect(CarbonImmutable.parse('2024-01-31').add(CarbonInterval.monthNoOverflow()).toDateString()).toBe('2024-02-29');
  });
});

describe('enum helpers', () => {
  it('WeekDay / Month / Unit', () => {
    const now = CarbonImmutable.parse('2026-06-17');
    expect(WeekDay.Friday.next(now).toDateString()).toBe('2026-06-19');
    expect(Month.March.ofTheYear(2027).toDateString()).toBe('2027-03-01');
    expect(WeekDay.fromName('tuesday')).toBe(WeekDay.Tuesday);
    expect(Month.fromName('Dec')).toBe(Month.December);
    expect(Unit.Day.interval(3).dayz()).toBe(3);
    expect(Unit.Century.plural()).toBe('centuries');
    expect(Unit.fromName('Hours')).toBe(Unit.Hour);
  });
});
