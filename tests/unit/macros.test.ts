/**
 * Macro behaviour. Expected values were measured on PHP Carbon 3.16.1 with
 * tools/research/probe-macros.php (docs/research/measured-behaviours.md §5).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Carbon, CarbonImmutable, CarbonInterval, CarbonPeriod, CarbonPeriodImmutable, FactoryImmutable, InvalidArgumentError, UnknownMethodError, BadFluentSetterError, BadFluentConstructorError, BadMethodCallError, type CarbonBase } from '../../src/index.js';

declare module '../../src/index.js' {
  interface CarbonMacros {
    nextPayday(day?: number): string;
    ctx(): [boolean, string | null];
  }
  interface CarbonIntervalMacros {
    twice(): string;
  }
  interface CarbonPeriodMacros {
    size(): number;
  }
}

beforeEach(() => CarbonImmutable.setTestNow(CarbonImmutable.parse('2026-06-15 10:20:30', 'UTC')));
afterEach(() => {
  CarbonImmutable.resetMacros();
  CarbonInterval.resetMacros();
  CarbonPeriod.resetMacros();
  CarbonImmutable.setTestNow(null);
});

const nextPayday = function (this: unknown, day = 25) {
  const d = CarbonImmutable.this();
  return d.day() > day ? d.addMonthNoOverflow().day(day).toDateString() : d.day(day).toDateString();
};

describe('date macros', () => {
  it('instance and static calls, shared by Carbon and CarbonImmutable', () => {
    CarbonImmutable.macro('nextPayday', nextPayday);
    expect(CarbonImmutable.parse('2026-06-28').nextPayday()).toBe('2026-07-25');
    expect(CarbonImmutable.parse('2026-06-10').nextPayday(15)).toBe('2026-06-15');
    expect((CarbonImmutable as unknown as { nextPayday(): string }).nextPayday()).toBe('2026-06-25');
    expect(Carbon.parse('2026-06-01').nextPayday()).toBe('2026-06-25');
    expect([CarbonImmutable.hasMacro('nextPayday'), Carbon.hasMacro('nextPayday'), CarbonImmutable.hasMacro('nope')]).toEqual([true, true, false]);
  });
  it('context(): the instance, or null in a static call', () => {
    CarbonImmutable.macro('ctx', function (this: unknown) {
      return [CarbonImmutable.context() === null, this instanceof CarbonImmutable ? 'CarbonImmutable' : null];
    });
    expect(CarbonImmutable.parse('2026-01-01').ctx()).toEqual([false, 'CarbonImmutable']);
    // PHP leaves $this unset in a static call; here `this` is the class (closest equivalent of static scope)
    expect(CarbonImmutable.callMacro('ctx')).toEqual([true, null]);
  });
  it('unknown macros: UnknownMethodError when strict, null otherwise', () => {
    expect(() => CarbonImmutable.parse('2026-01-01').callMacro('noSuchMacro')).toThrow(new UnknownMethodError('Method noSuchMacro does not exist.'));
    expect(() => CarbonImmutable.callMacro('noSuchMacro')).toThrow('Method Carbon\\CarbonImmutable::noSuchMacro does not exist.');
    expect(CarbonImmutable.parse('2026-01-01').settings({ strictMode: false }).callMacro('noSuchMacro')).toBeNull();
  });
  it('generic macros: priority order, BadMethodCallError skips to the next one', () => {
    CarbonImmutable.genericMacro((method: string) => {
      if (!method.startsWith('gen')) throw new BadMethodCallError('no');
      return `low:${method}`;
    }, -1);
    CarbonImmutable.genericMacro((method: string, ...args: unknown[]) => {
      if (method !== 'genHigh') throw new BadMethodCallError('no');
      return `high:${args.join(',')}`;
    }, 5);
    const d = CarbonImmutable.parse('2026-01-01');
    expect(d.callMacro('genHigh', 1, 2)).toBe('high:1,2');
    expect(d.callMacro('genOther')).toBe('low:genOther');
    expect(CarbonImmutable.callMacro('genOther')).toBe('low:genOther');
    expect(() => d.callMacro('zzz')).toThrow('Method zzz does not exist.');
  });
  it('local macros (settings) override registered ones and get shims', () => {
    CarbonImmutable.macro('nextPayday', nextPayday);
    const d = CarbonImmutable.parse('2026-01-01').settings({ macros: { loc: () => 'local!' } });
    expect((d as unknown as { loc(): string }).loc()).toBe('local!');
    expect(CarbonImmutable.parse('2026-06-28').settings({ macros: { nextPayday: () => 'mine' } }).nextPayday()).toBe('mine');
    expect(CarbonImmutable.parse('2026-01-01').settings({ genericMacros: [(m: string) => `lg:${m}`] }).callMacro('anything')).toBe('lg:anything');
    expect([d.hasLocalMacro('loc'), CarbonImmutable.parse('2026-01-01').hasLocalMacro('nextPayday'), d.hasLocalMacro('nope')]).toEqual([true, true, false]);
  });
  it('factory-scoped macros (no fallback to the default factory, as in Carbon)', () => {
    CarbonImmutable.macro('nextPayday', nextPayday);
    const f = new FactoryImmutable();
    f.macro('fmac', () => 'factory macro');
    expect((f.make('2026-01-01') as CarbonBase).callMacro('fmac')).toBe('factory macro');
    expect([f.hasMacro('fmac'), CarbonImmutable.hasMacro('fmac'), f.hasMacro('nextPayday')]).toEqual([true, false, false]);
    expect(() => CarbonImmutable.parse('2026-01-01').callMacro('fmac')).toThrow('Method fmac does not exist.');
    expect(() => (f.make('2026-06-28') as CarbonBase).nextPayday()).toThrow('Method nextPayday does not exist.');
  });
  it('mixin(): registers the callables returned by each method', () => {
    class MixinSample {
      triple() {
        return function (this: CarbonBase) { return this.day() * 3; };
      }
      notCallable() {
        return 42;
      }
    }
    CarbonImmutable.mixin(new MixinSample());
    expect((CarbonImmutable.parse('2026-01-07') as unknown as { triple(): number }).triple()).toBe(21);
    expect(CarbonImmutable.hasMacro('notCallable')).toBe(false);
  });
  it('built-in names are rejected (Carbon registers them but can never call them)', () => {
    expect(() => CarbonImmutable.macro('addDay', () => 'x')).toThrow(InvalidArgumentError);
    expect(() => CarbonImmutable.macro('now', () => 'x')).toThrow(InvalidArgumentError);
    expect(CarbonImmutable.parse('2026-01-01').addDay().toDateString()).toBe('2026-01-02');
  });
  it('macro(name, null) unregisters; resetMacros() clears macros and generic macros', () => {
    CarbonImmutable.macro('nextPayday', nextPayday);
    CarbonImmutable.macro('nextPayday', null);
    expect(CarbonImmutable.hasMacro('nextPayday')).toBe(false);
    CarbonImmutable.genericMacro(() => 'g');
    CarbonImmutable.resetMacros();
    expect(() => CarbonImmutable.parse('2026-01-01').callMacro('genOther')).toThrow('Method genOther does not exist.');
  });
});

describe('interval and period macros', () => {
  it('intervals: instance, static (zero interval), unknown names', () => {
    CarbonInterval.macro('twice', function (this: CarbonInterval) { return this.copy().times(2).forHumans(); });
    expect(CarbonInterval.hours(3).twice()).toBe('6 hours');
    expect(CarbonInterval.callMacro('twice')).toBe('0 seconds');
    expect(() => CarbonInterval.hours(1).callMacro('zzzUnknown')).toThrow(new BadFluentSetterError("Unknown fluent setter 'zzzUnknown'"));
    expect(() => CarbonInterval.callMacro('zzzUnknown')).toThrow(new BadFluentConstructorError("Unknown fluent constructor 'zzzUnknown'."));
  });
  it('periods: registry shared with CarbonPeriodImmutable', () => {
    CarbonPeriod.macro('size', function (this: CarbonPeriod) { return this.count(); });
    expect(CarbonPeriod.create('2026-01-01', '2026-01-05').size()).toBe(5);
    expect(CarbonPeriodImmutable.create('2026-01-01', '2026-01-03').size()).toBe(3);
    expect(() => CarbonPeriod.create('2026-01-01', '2026-01-05').callMacro('zzzUnknown')).toThrow('Method zzzUnknown does not exist.');
  });
});
