/**
 * CarbonImmutable — the immutable date class (spec §3.2). Every modification returns a new
 * instance; the receiver never changes.
 */
import { CarbonStatics } from './statics.js';
import { registry } from './registry.js';
import { CarbonTimeZone } from '../timezone/CarbonTimeZone.js';
import type { LocalSettings } from '../context/settings.js';
import type { Zdt } from '../core/wall.js';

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

  toString(): string {
    return (this as unknown as { _toString(): string })._toString();
  }
}

registry.CarbonImmutable = CarbonImmutable;
