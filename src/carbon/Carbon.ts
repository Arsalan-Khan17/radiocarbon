/**
 * Carbon — the mutable date class (spec §3.1). Mutating operations modify the instance and
 * return it for chaining.
 */
import { pinClassName } from '../core/classNames.js';
import { CarbonStatics } from './statics.js';
import { registry } from './registry.js';
import { CarbonTimeZone } from '../timezone/CarbonTimeZone.js';
import type { LocalSettings } from '../context/settings.js';
import type { Zdt } from '../core/wall.js';

export class Carbon extends CarbonStatics {
  static override isMutable(): boolean {
    return true;
  }

  _commit(z: Zdt, tz?: CarbonTimeZone, local?: LocalSettings): this {
    this._z = z;
    if (tz !== undefined) this._tz = tz;
    if (local !== undefined) this._local = local;
    return this;
  }

  /** Create a Carbon (mutable) from a CarbonImmutable. */
  static createFromImmutable(date: CarbonStatics): Carbon {
    return Carbon._wrap(date._z, date._tz, date._local, date._factory);
  }

  toString(): string {
    return (this as unknown as { _toString(): string })._toString();
  }
}

registry.Carbon = Carbon;

pinClassName(Carbon, 'Carbon');
