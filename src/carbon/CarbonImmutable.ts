/**
 * CarbonImmutable — the immutable date class (spec §3.2). Every modification returns a new
 * instance; the receiver never changes.
 */
import { pinClassName } from '../core/classNames.js';
import { CarbonStatics } from './statics.js';
import { registry } from './registry.js';
import { CarbonTimeZone } from '../timezone/CarbonTimeZone.js';
import type { LocalSettings } from '../context/settings.js';
import { fromEpochNs, type Zdt } from '../core/wall.js';
import { EMPTY_LOCAL } from '../context/settings.js';
import { defaultTimezoneObject } from '../context/runtime.js';

export class CarbonImmutable extends CarbonStatics {
  static override isMutable(): boolean {
    return false;
  }

  _commit(z: Zdt, tz?: CarbonTimeZone, local?: LocalSettings): this {
    return this._with(z, tz ?? this._tz, local ?? this._local);
  }

  /** Create a CarbonImmutable from a Carbon (mutable). */
  static createFromMutable(date: CarbonStatics): CarbonImmutable {
    return CarbonImmutable._wrap(date._z, date._tz, date._local, date._factory);
  }

  /**
   * Carbon startOfTime(): the earliest date. Carbon uses year -1118290769066898816, which Temporal cannot
   * represent; this is the earliest instant Temporal allows (-271821-04-20T00:00:00Z), in the default
   * timezone. Only the returned value itself reports isStartOfTime() (any copy or change clears it).
   */
  static startOfTime(): CarbonImmutable {
    const tz = defaultTimezoneObject();
    const d = CarbonImmutable._wrap(fromEpochNs(-8_640_000_000_000_000_000_000n, tz), tz, EMPTY_LOCAL, null);
    d._timeBound = 'start';
    return d;
  }

  /** Carbon endOfTime(): the latest instant Temporal allows (+275760-09-13T00:00:00Z); see startOfTime(). */
  static endOfTime(): CarbonImmutable {
    const tz = defaultTimezoneObject();
    const d = CarbonImmutable._wrap(fromEpochNs(8_640_000_000_000_000_000_000n, tz), tz, EMPTY_LOCAL, null);
    d._timeBound = 'end';
    return d;
  }

  toString(): string {
    return (this as unknown as { _toString(): string })._toString();
  }
}

registry.CarbonImmutable = CarbonImmutable;

pinClassName(CarbonImmutable, 'CarbonImmutable');
