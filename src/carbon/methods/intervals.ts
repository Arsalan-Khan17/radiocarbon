/**
 * Date ↔ interval integration (Carbon Traits/Difference.php diff*, Traits/Units.php add/sub with
 * CarbonConverterInterface): diff(), diffAsCarbonInterval(), diffAsDateInterval(), diffAsDuration().
 */
import { CarbonBase } from '../CarbonBase.js';
import { CarbonInterval } from '../../interval/CarbonInterval.js';
import { T, type Temporal } from '../../engine/index.js';

type D = unknown;

declare module '../CarbonBase.js' {
  interface CarbonBase {
    diff(date?: D, absolute?: boolean, skip?: string[]): CarbonInterval;
    diffAsCarbonInterval(date?: D, absolute?: boolean, skip?: string[]): CarbonInterval;
    /** No native DateInterval in JS: returns a CarbonInterval with PHP DateTime::diff values. */
    diffAsDateInterval(date?: D, absolute?: boolean): CarbonInterval;
    /** PHP returns a Duration helper; radiocarbon returns a balanced Temporal.Duration (seconds-based). */
    diffAsDuration(date?: D, absolute?: boolean): Temporal.Duration;
  }
}

const P = CarbonBase.prototype;

P.diffAsCarbonInterval = function (date = null, absolute = false, skip = []) {
  const interval = CarbonInterval.diff(this, this._resolveCarbon(date), absolute, skip);
  // Carbon: ->setLocalTranslator($this->getLocalTranslator())
  return (interval as unknown as { setLocalTranslator(t: unknown): CarbonInterval }).setLocalTranslator(
    (this as unknown as { _translator(): unknown })._translator(),
  );
};

P.diff = function (date = null, absolute = false, skip = []) {
  return this.diffAsCarbonInterval(date, absolute, skip);
};

P.diffAsDateInterval = function (date = null, absolute = false) {
  const other = this._resolveCarbon(date);
  const interval = CarbonInterval.diff(this, other, absolute);
  interval._start = null;
  interval._end = null;
  return interval;
};

P.diffAsDuration = function (date = null, absolute = false) {
  const other = this._resolveCarbon(date);
  const seconds = other.getTimestamp() - this.getTimestamp();
  const micro = other.getMicrosecond() - this.getMicrosecond();
  let totalMicro = seconds * 1_000_000 + micro;
  if (absolute) totalMicro = Math.abs(totalMicro);
  const sign = totalMicro < 0 ? -1 : 1;
  const abs = Math.abs(totalMicro);
  return T().Duration.from({
    hours: sign * Math.floor(abs / 3_600_000_000),
    minutes: sign * Math.floor((abs % 3_600_000_000) / 60_000_000),
    seconds: sign * Math.floor((abs % 60_000_000) / 1_000_000),
    microseconds: sign * (abs % 1_000_000),
  });
};
