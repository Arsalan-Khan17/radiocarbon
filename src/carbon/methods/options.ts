/**
 * Instance settings (Carbon Traits/Options.php settings()/getSettings()) and the
 * set/add/subUnitNoOverflow family (Traits/Date.php).
 *
 * settings() replaces ALL local settings (absent keys become null), exactly like Carbon.
 * Difference: on CarbonImmutable Carbon writes the local settings onto the receiver itself;
 * radiocarbon returns a new instance instead (immutability guarantee, spec §3.2).
 */
import { CarbonBase } from '../CarbonBase.js';
import type { LocalSettings, Settings } from '../../context/settings.js';
import type { TimeZoneInput } from '../../timezone/CarbonTimeZone.js';
import { Unit } from '../../enums/index.js';
import { BadMethodCallError, UnitError } from '../../errors/index.js';

declare module '../CarbonBase.js' {
  interface CarbonBase {
    settings(settings: Settings): this;
    getSettings(): Settings;
    setUnitNoOverflow(valueUnit: Unit | string, value: number, overflowUnit: Unit | string, anchorDay?: number | null): this;
    addUnitNoOverflow(valueUnit: Unit | string, value: number, overflowUnit: Unit | string, anchorDay?: number | null): this;
    subUnitNoOverflow(valueUnit: Unit | string, value: number, overflowUnit: Unit | string, anchorDay?: number | null): this;
  }
}

import { macroHooks } from '../../macros/core.js';

const P = CarbonBase.prototype;

P.settings = function (settings) {
  // local macros get the same validation and shims as registered ones
  for (const [name, fn] of Object.entries(settings.macros ?? {})) if (fn) macroHooks.installDateMacro?.(name);
  const locale = settings.locale == null ? null : Array.isArray(settings.locale) ? (settings.locale[0] ?? null) : settings.locale;
  const local: LocalSettings = Object.freeze({
    strictMode: settings.strictMode ?? null,
    monthOverflow: settings.monthOverflow ?? null,
    yearOverflow: settings.yearOverflow ?? null,
    humanDiffOptions: settings.humanDiffOptions ?? null,
    toStringFormat: settings.toStringFormat ?? null,
    toJsonFormat: settings.toJsonFormat ?? null,
    macros: settings.macros ?? null,
    genericMacros: settings.genericMacros ?? null,
    formatFunction: settings.formatFunction ?? null,
    locale: locale ?? this._local.locale ?? null,
    translator: settings.translator ?? this._local.translator ?? null,
    precision: settings.precision ?? null,
  });
  let result = this._commit(this._z, this._tz, local);
  // Carbon Options::settings(): "locale" goes through locale() (normalised, fallbacks), else "translator"
  if (settings.locale != null) {
    const locales = (Array.isArray(settings.locale) ? settings.locale : [settings.locale]) as string[];
    result = (result as unknown as { locale(l: string, ...f: string[]): CarbonBase }).locale(locales[0] as string, ...locales.slice(1)) as typeof result;
  }
  if (settings.innerTimezone != null) return result.setTimezone(settings.innerTimezone as TimeZoneInput);
  if (settings.timezone != null) return result.shiftTimezone(settings.timezone as TimeZoneInput);
  return result;
};

P.getSettings = function () {
  const l = this._local;
  const out: Settings = {};
  if (l.strictMode != null) out.strictMode = l.strictMode;
  if (l.monthOverflow != null) out.monthOverflow = l.monthOverflow;
  if (l.yearOverflow != null) out.yearOverflow = l.yearOverflow;
  if (l.humanDiffOptions != null) out.humanDiffOptions = l.humanDiffOptions;
  if (l.toStringFormat != null) out.toStringFormat = l.toStringFormat;
  if (l.toJsonFormat != null) out.toJsonFormat = l.toJsonFormat;
  if (l.macros != null) out.macros = l.macros;
  if (l.genericMacros != null) out.genericMacros = l.genericMacros;
  const locale = this._locale();
  if (locale !== 'en' || l.translator != null) out.locale = locale;
  out.timezone = this._tz.getName();
  if (l.formatFunction != null) out.formatFunction = l.formatFunction;
  if (l.precision != null) out.precision = l.precision;
  return out;
};

/** Carbon mutateIfMutable(): immutable → the given date; mutable → receiver set to that instant/tz. */
function mutateIfMutable(self: CarbonBase, date: CarbonBase): CarbonBase {
  if (!self.isMutable()) return date;
  return self._commit(date._z, date._tz);
}

P.setUnitNoOverflow = function (valueUnitInput, value, overflowUnitInput, anchorDay = null) {
  const valueUnit = Unit.toName(valueUnitInput);
  const overflowUnit = Unit.toName(overflowUnitInput);
  const start = this.copy().startOf(overflowUnit);
  const end = this.copy().endOf(overflowUnit);
  const setter = (this as unknown as Record<string, unknown>)[valueUnit];
  if (typeof setter !== 'function') throw new UnitError(`Unknown unit '${valueUnit}'`);
  let date = (setter as (v: number) => CarbonBase).call(this, value);
  const withAnchor = (d: CarbonBase) => (anchorDay === null || anchorDay === undefined ? d : d.setAnchorDay(anchorDay));
  if (date._z.epochNanoseconds < start._z.epochNanoseconds) {
    date = withAnchor(mutateIfMutable(date, start));
  } else if (date._z.epochNanoseconds > end._z.epochNanoseconds) {
    date = withAnchor(mutateIfMutable(date, end));
  }
  return date as never;
};

function currentValue(self: CarbonBase, unit: string): number {
  const v = self.get(unit);
  if (typeof v !== 'number') throw new BadMethodCallError(`Unit '${unit}' has no numeric value`);
  return v;
}

P.addUnitNoOverflow = function (valueUnit, value, overflowUnit, anchorDay = null) {
  const unit = Unit.toName(valueUnit);
  return this.setUnitNoOverflow(unit, currentValue(this, unit) + value, overflowUnit, anchorDay);
};

P.subUnitNoOverflow = function (valueUnit, value, overflowUnit, anchorDay = null) {
  const unit = Unit.toName(valueUnit);
  return this.setUnitNoOverflow(unit, currentValue(this, unit) - value, overflowUnit, anchorDay);
};
