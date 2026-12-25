/**
 * Settings shapes (TECHNICAL-DECISIONS D-09).
 *
 * Keys are exactly Carbon 3.16.1 `Options::settings()` keys plus the TS-only `precision`.
 * Instance-level settings ("local" in Carbon) override factory settings key by key; an
 * unset/null key falls back to the factory, as Carbon's `$this->localX ?? static::x()` does.
 */
import type { TimeZoneInput } from '../timezone/CarbonTimeZone.js';

/** Function form of the toStringFormat setting. */
export type ToStringFormatter = (date: never) => string;
/** Function form of the toJsonFormat setting. */
export type ToJsonFormatter = (date: never) => unknown;
/** A macro implementation; `this` is bound to the date (or class for static calls). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type MacroFunction = (this: any, ...args: any[]) => unknown;

export type Precision = 'microsecond' | 'nanosecond';

export interface Settings {
  strictMode?: boolean | null;
  monthOverflow?: boolean | null;
  yearOverflow?: boolean | null;
  humanDiffOptions?: number | null;
  toStringFormat?: string | ToStringFormatter | null;
  toJsonFormat?: string | ToJsonFormatter | null;
  locale?: string | string[] | null;
  timezone?: TimeZoneInput | null;
  innerTimezone?: TimeZoneInput | null;
  macros?: Record<string, MacroFunction | null> | null;
  genericMacros?: MacroFunction[] | Record<number, MacroFunction[]> | null;
  formatFunction?: ((this: never, format: string) => string) | null;
  translator?: unknown;
  /** TS extension (D-03): sub-microsecond behaviour. Default "microsecond" (PHP parity). */
  precision?: Precision | null;
}

/** The instance-level subset Carbon stores in its `local*` properties. */
export interface LocalSettings {
  readonly strictMode?: boolean | null;
  readonly monthOverflow?: boolean | null;
  readonly yearOverflow?: boolean | null;
  readonly humanDiffOptions?: number | null;
  readonly toStringFormat?: string | ToStringFormatter | null;
  readonly toJsonFormat?: string | ToJsonFormatter | null;
  readonly macros?: Record<string, MacroFunction | null> | null;
  /** Per instance: a flat list (Carbon localGenericMacros); a priority map is also accepted. */
  readonly genericMacros?: MacroFunction[] | Record<number, MacroFunction[]> | null;
  readonly formatFunction?: ((this: never, format: string) => string) | null;
  readonly locale?: string | null;
  readonly translator?: unknown;
  readonly precision?: Precision | null;
}

export const EMPTY_LOCAL: LocalSettings = Object.freeze({});
