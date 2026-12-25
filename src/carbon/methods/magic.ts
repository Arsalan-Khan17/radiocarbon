/**
 * Installs the generated magic-method families (src/generated/magic.ts) on CarbonBase.
 * Each implementation reproduces the matching resolver of Carbon's Traits/Date.php __call():
 * callModifierMethod (add/sub…), callRoundMethod, callComparatorMethod / callIsMethod,
 * callDiffAlias, callGetOrSetMethod (xOfY / xInY).
 *
 * Deviation (documented in API-COMPATIBILITY §5): Carbon 3.16.1 advertises but cannot resolve
 * decade/century/millennium xOfY/xInY getters and diffInUTCMicros/Millis/Centuries/…; radiocarbon
 * implements them with the documented meaning instead of throwing.
 */
import { CarbonBase } from '../CarbonBase.js';
import { InvalidArgumentError, UnitError } from '../../errors/index.js';
import { OverflowMode } from '../../enums/index.js';
import { phpRound } from './rounding.js';
import { ARITH, ROUND, COMPARE, WEEKDAY_IS, DIFF_UTC, OF_IN } from '../../generated/magic.js';
import { SIMPLE_GET } from './units.js';

type Fn = (this: CarbonBase, ...args: unknown[]) => unknown;
const proto = CarbonBase.prototype as unknown as Record<string, Fn>;

function install(name: string, fn: Fn): void {
  if (Object.prototype.hasOwnProperty.call(proto, name)) return; // hand-written implementation wins
  Object.defineProperty(proto, name, { value: fn, writable: true, configurable: true, enumerable: false });
}

// --- add/sub families (callModifierMethod) ----------------------------------------------------
for (const [name, op, utc, unit, overflow] of ARITH) {
  if (utc) {
    install(name, function (value = 1) {
      return op === 'add' ? this.addUTCUnit(unit, value as number) : this.subUTCUnit(unit, value as number);
    });
    continue;
  }
  install(name, function (value = 1, anchorDay: unknown = null) {
    if (anchorDay !== null && anchorDay !== undefined && overflow === true) {
      throw new InvalidArgumentError('$anchorDay is not compatible with overflow');
    }
    const mode = anchorDay === null || anchorDay === undefined ? overflow : OverflowMode.AnchorDay;
    const a = anchorDay as number | null;
    return op === 'add' ? this.addUnit(unit, value as number, mode, a) : this.subUnit(unit, value as number, mode, a);
  });
}

// --- rounding (callRoundMethod) ---------------------------------------------------------------
for (const [name, action, unit] of ROUND) {
  install(name, function (...params) {
    return (this as unknown as Record<string, Fn>)[`${action}Unit`]!.call(this, unit, ...params);
  });
}

// --- isSame/isCurrent/isNext/isLast (callComparatorMethod) ----------------------------------
for (const [name, kind, unit] of COMPARE) {
  if (kind === 'Same') {
    install(name, function (...params) {
      return this.isSameUnit(unit, params[0]);
    });
  } else if (kind === 'Current') {
    install(name, function () {
      return this.isSameUnit(unit, 'now');
    });
  } else {
    const factor = kind === 'Next' ? -1 : 1;
    install(name, function (...params) {
      return this.copy().addUnit(unit, factor, false).isSameUnit(unit, params.length ? params[0] : 'now');
    });
  }
}

for (const [name, day] of WEEKDAY_IS) {
  install(name, function () {
    return this.isDayOfWeek(day);
  });
}

// --- diffInUTC* (callDiffAlias, mode UTC) -------------------------------------------------------
const DIFF_TARGET: Record<string, string> = {
  micros: 'Microseconds', microseconds: 'Microseconds', millis: 'Milliseconds', milliseconds: 'Milliseconds',
  seconds: 'Seconds', minutes: 'Minutes', hours: 'Hours', days: 'Days', weeks: 'Weeks', months: 'Months',
  quarters: 'Quarters', years: 'Years', decades: 'Decades', centuries: 'Centuries', millennia: 'Millennia',
};
const DIFF_WITH_UTC = new Set(['Days', 'Weeks', 'Months', 'Quarters', 'Years', 'Decades', 'Centuries', 'Millennia']);
for (const [name, unit] of DIFF_UTC) {
  const target = DIFF_TARGET[unit] ?? DIFF_TARGET[`${unit}s`];
  if (!target) continue;
  install(name, function (date: unknown = null, absolute: unknown = false) {
    const fn = (this as unknown as Record<string, Fn>)[`diffIn${target}`] as Fn;
    // sub-day units are timestamp based, so UTC conversion does not change them
    return DIFF_WITH_UTC.has(target) ? fn.call(this, date, absolute, true) : fn.call(this, date, absolute);
  });
}

// --- xOfY / xInY (callGetOrSetMethod → get()/set()) -------------------------------------------
const ONE_BASED = new Set(['day', 'week', 'month', 'quarter']);
function ofValue(self: CarbonBase, first: string, second: string): number {
  const start = self.copy().startOf(second);
  return (ONE_BASED.has(first) ? 1 : 0) + Math.floor(start.diffInUnit(first, self));
}
for (const [name, first, op, second] of OF_IN) {
  if (op === 'Of') {
    install(name, function (value?: unknown) {
      // Carbon callGetOrSet(): no value → get(name), where a real property (weekOfYear = ISO week,
      // weekOfMonth…) wins over the generic unit-of-unit computation
      const property = SIMPLE_GET[name];
      if ((value === undefined || value === null) && property) return property(this);
      const current = ofValue(this, first, second);
      if (value === undefined || value === null) return current;
      if (!Number.isInteger(value)) throw new UnitError(`->${name} expects integer value`);
      return this.addUnit(first, (value as number) - current);
    });
  } else {
    install(name, function () {
      const property = SIMPLE_GET[name];
      if (property) return property(this);
      const start = this.copy().startOf(second);
      return phpRound(start.diffInUnit(first, start.copy().add(second, 1)));
    });
  }
}
