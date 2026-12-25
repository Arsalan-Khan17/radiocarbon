/**
 * Remaining Carbon helpers (Traits/Date.php carbonize/getPaddedUnit, Traits/Cast.php cast,
 * Traits/LocalFactory.php getClock, Traits/Comparison.php isStartOfTime/isEndOfTime).
 */
import { CarbonBase } from '../CarbonBase.js';
import type { Factory } from '../../factory/Factory.js';
import { CarbonInterval } from '../../interval/CarbonInterval.js';
import { CarbonPeriod } from '../../period/CarbonPeriod.js';
import { InvalidCastError } from '../../errors/index.js';
import { T } from '../../engine/index.js';

declare module '../CarbonBase.js' {
  interface CarbonBase {
    /** @internal 'start' / 'end' on the exact values returned by startOfTime() / endOfTime(). */
    _timeBound?: 'start' | 'end';
    /** Carbon carbonize(): an interval is added to a copy, a period gives its start, anything else is resolved. */
    carbonize(date?: unknown): CarbonBase;
    /** Converts to another date class through its static instance() (or to a JS Date). */
    cast(ctor: DateConstructor): Date;
    cast<C>(ctor: { instance(date: CarbonBase): C }): C;
    /** PHP str_pad of a unit value, keeping the sign in front. */
    getPaddedUnit(unit: string, length?: number, padString?: string, padType?: number): string;
    /** The factory this date was created through (Carbon: its WrapperClock), or null. */
    getClock(): Factory | null;
    /** Plain object for debugging (replaces Carbon's dump/var_dump support): what serialize() keeps. */
    debugInfo(): { date: string; timezone_type: number; timezone: string; locale?: string };
  }
}

const P = CarbonBase.prototype;

P.isStartOfTime = function () {
  return this._timeBound === 'start';
};
P.isEndOfTime = function () {
  return this._timeBound === 'end';
};

P.carbonize = function (date: unknown = null) {
  if (date instanceof CarbonInterval || (typeof date === 'object' && date !== null && date instanceof T().Duration)) {
    return this.copy().add(date as never);
  }
  if (date instanceof CarbonPeriod) return this._resolveCarbon(date.getStartDate());
  return this._resolveCarbon(date);
};

P.cast = function <C>(this: CarbonBase, ctor: { instance(date: CarbonBase): C } | DateConstructor): C {
  if (ctor === Date) return new Date(Number(this._z.epochMilliseconds)) as C;
  if (typeof (ctor as { instance?: unknown })?.instance !== 'function') {
    throw new InvalidCastError(`${(ctor as { name?: string })?.name ?? String(ctor)} has not the instance() method needed to cast the date.`);
  }
  return (ctor as { instance(date: CarbonBase): C }).instance(this);
} as CarbonBase['cast'];

/** PHP STR_PAD_LEFT = 0, STR_PAD_RIGHT = 1, STR_PAD_BOTH = 2 (measured: getPaddedUnit('day', 4, '0', 1) → "1500"). */
function strPad(input: string, length: number, pad: string, type: number): string {
  const missing = length - input.length;
  if (missing <= 0 || pad === '') return input;
  const fill = (n: number) => pad.repeat(Math.ceil(n / pad.length)).slice(0, n);
  if (type === 1) return input + fill(missing);
  if (type === 2) {
    const left = Math.floor(missing / 2);
    return fill(left) + input + fill(missing - left);
  }
  return fill(missing) + input;
}

P.getPaddedUnit = function (unit, length = 2, padString = '0', padType = 0) {
  const value = Number(this.get(unit));
  return (value < 0 ? '-' : '') + strPad(String(Math.abs(value)), length, padString, padType);
};

P.getClock = function () {
  return this._factory;
};

P.debugInfo = function () {
  const info: { date: string; timezone_type: number; timezone: string; locale?: string } = {
    date: this.rawFormat('Y-m-d H:i:s.u'),
    timezone_type: this._tz.getType(),
    timezone: this._tz.getName(),
  };
  if (this.hasLocalTranslator()) info.locale = this.locale();
  return info;
};

// Node's util.inspect / console.log shows the debug info instead of the internal fields
Object.defineProperty(P, Symbol.for('nodejs.util.inspect.custom'), {
  value(this: CarbonBase) {
    return `${this.constructor.name} ${JSON.stringify(this.debugInfo())}`;
  },
  configurable: true,
  writable: true,
});
