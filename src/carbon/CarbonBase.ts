/**
 * CarbonBase — shared shell of Carbon (mutable) and CarbonImmutable (TECHNICAL-DECISIONS D-02).
 *
 * State: a Temporal.ZonedDateTime (`_z`), the PHP-style timezone identity (`_tz`, because PHP keeps
 * the timezone *name and type* — e.g. "Z", "+00:00", "asia/karachi" — which Temporal would
 * canonicalise), instance ("local") settings and the factory that created the instance.
 *
 * Behaviour lives in pure core modules and in method groups (`./methods/*.ts`) that augment this
 * class. Every state change goes through `_commit()`: Carbon mutates and returns `this`,
 * CarbonImmutable returns a new instance.
 */
import { pinClassName } from '../core/classNames.js';
import { T, type Temporal } from '../engine/index.js';
import { CONSTANTS } from '../core/units/index.js';
import type { LocalSettings, Precision, Settings } from '../context/settings.js';
import { EMPTY_LOCAL } from '../context/settings.js';
import { Factory, FactoryImmutable } from '../factory/Factory.js';
import { CarbonTimeZone, type TimeZoneInput } from '../timezone/CarbonTimeZone.js';
import { defaultTimezoneObject } from '../context/runtime.js';
import type { Zdt } from '../core/wall.js';

/** Inputs accepted wherever Carbon accepts a date. */
export type DateInput =
  | CarbonBase
  | Date
  | Temporal.ZonedDateTime
  | Temporal.Instant
  | Temporal.PlainDateTime
  | Temporal.PlainDate
  | string
  | number
  | null
  | undefined;

/** Constructor-ish type used for polymorphic static methods. */
export interface CarbonClass<R extends CarbonBase = CarbonBase> {
  prototype: R;
  _wrap(z: Zdt, tz: CarbonTimeZone, local?: LocalSettings, factory?: Factory | null): R;
  isMutable(): boolean;
}

const INTERNAL = Symbol('radiocarbon.internal');

export abstract class CarbonBase {
  /** @internal */ _z!: Zdt;
  /** @internal */ _tz!: CarbonTimeZone;
  /** @internal */ _local: LocalSettings = EMPTY_LOCAL;
  /** @internal */ _factory: Factory | null = null;

  // Constants (Carbon CarbonInterface constants) are attached in ./constants.ts

  constructor(time?: unknown, timezone?: TimeZoneInput | null) {
    if (time === INTERNAL) return;
    const built = constructFrom(this.constructor as unknown as CarbonClass, time, timezone);
    this._z = built._z;
    this._tz = built._tz;
    this._local = built._local;
    this._factory = FactoryImmutable.getCurrentClock();
  }

  /** @internal Creates an instance of the calling class from raw state (no parsing). */
  static _wrap<R extends CarbonBase>(this: { prototype: R }, z: Zdt, tz: CarbonTimeZone, local: LocalSettings = EMPTY_LOCAL, factory: Factory | null = null): R {
    const instance = new (this as unknown as new (t: unknown) => R)(INTERNAL);
    instance._z = z;
    instance._tz = tz;
    instance._local = local;
    instance._factory = factory ?? FactoryImmutable.getCurrentClock();
    return instance;
  }

  static isMutable(): boolean {
    return false;
  }

  static isImmutable(): boolean {
    return !this.isMutable();
  }

  /** @internal Applies a state change according to mutability. */
  abstract _commit(z: Zdt, tz?: CarbonTimeZone, local?: LocalSettings): this;

  /** @internal Same class, new state, regardless of mutability (used for internal copies). */
  _with(z: Zdt, tz: CarbonTimeZone = this._tz, local: LocalSettings = this._local): this {
    return (this.constructor as unknown as CarbonClass<this>)._wrap(z, tz, local, this._factory);
  }

  // --- settings resolution (Carbon: $this->localX ?? static::x()) ----------------------------

  /** @internal Factory governing this instance (Carbon transmitFactory). */
  _fac(): Factory {
    return this._factory ?? FactoryImmutable.getInstance();
  }

  /** @internal */
  _strict(): boolean {
    return this._local.strictMode ?? this._fac().isStrictModeEnabled();
  }

  /** @internal */
  _overflow(unit: 'month' | 'year'): boolean {
    const local = unit === 'month' ? this._local.monthOverflow : this._local.yearOverflow;
    return local ?? (unit === 'month' ? this._fac().shouldOverflowMonths() : this._fac().shouldOverflowYears());
  }

  /** @internal */
  _precision(): Precision {
    return this._local.precision ?? (this._fac().getSettings().precision as Precision | null | undefined) ?? 'microsecond';
  }

  /** @internal Locale of this instance (full translator in Milestone 4). */
  _locale(): string {
    const fs = this._fac().getSettings().locale;
    return this._local.locale ?? (Array.isArray(fs) ? fs[0] : fs) ?? CONSTANTS.DEFAULT_LOCALE;
  }

  isMutable(): boolean {
    return (this.constructor as unknown as CarbonClass).isMutable();
  }

  isImmutable(): boolean {
    return !this.isMutable();
  }

  // --- copies -----------------------------------------------------------------------------

  /** Returns an independent copy of the instance. */
  copy(): this {
    return this._with(this._z);
  }

  /** Alias of copy(). */
  clone(): this {
    return this.copy();
  }

  /** Carbon avoidMutation(): copy for mutable, self for immutable. */
  avoidMutation(): this {
    return this.isMutable() ? this.copy() : this;
  }

  /** Returns a Carbon (mutable) copy. */
  toMutable(): CarbonBase {
    return (registryRef().Carbon as CarbonClass)._wrap(this._z, this._tz, this._local, this._factory);
  }

  /** Returns a CarbonImmutable copy. */
  toImmutable(): CarbonBase {
    return (registryRef().CarbonImmutable as CarbonClass)._wrap(this._z, this._tz, this._local, this._factory);
  }

  // --- low-level accessors -----------------------------------------------------------------

  /** The underlying Temporal.ZonedDateTime (lossless). */
  toDateTime(): Temporal.ZonedDateTime {
    return this._z;
  }

  /** Alias of toDateTime(): Temporal objects are immutable. */
  toDateTimeImmutable(): Temporal.ZonedDateTime {
    return this._z;
  }

  /** TS extension: the underlying Temporal.ZonedDateTime. */
  toTemporal(): Temporal.ZonedDateTime {
    return this._z;
  }

  /** TS extension: Temporal.Instant of this date. */
  toInstant(): Temporal.Instant {
    return this._z.toInstant();
  }

  /** JS Date (lossy: millisecond precision, no timezone). */
  toDate(): Date {
    return new Date(Number(this._z.epochMilliseconds));
  }

  /** Carbon valueOf(): getPreciseTimestamp(3) — epoch milliseconds, rounded. Enables `<`/`>`. */
  valueOf(): number {
    return (this as unknown as { getPreciseTimestamp(p: number): number }).getPreciseTimestamp(3);
  }

  [Symbol.toPrimitive](hint: string): string | number {
    return hint === 'number' ? this.valueOf() : this.toString();
  }

  abstract toString(): string;

  /** @internal Engine accessor for method groups. */
  static _T(): ReturnType<typeof T> {
    return T();
  }

  static readonly _defaultTz = defaultTimezoneObject;
}

// late import to avoid cycle
import { registry } from './registry.js';
function registryRef() {
  return registry;
}

/** @internal Implemented in ../parsing/construct.ts and injected at startup. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let constructFrom: (cls: CarbonClass, time: unknown, timezone: TimeZoneInput | null | undefined) => { _z: Zdt; _tz: CarbonTimeZone; _local: LocalSettings } = () => {
  throw new Error('constructFrom not installed');
};

/** @internal */
export function _installConstructFrom(fn: typeof constructFrom): void {
  constructFrom = fn;
}

export type { Settings, LocalSettings, Precision };

pinClassName(CarbonBase, 'CarbonBase');
