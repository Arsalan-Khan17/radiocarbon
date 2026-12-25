/**
 * String conversions (Carbon Traits/Converter.php, ToStringFormat, Serialization::jsonSerialize).
 * Locale-dependent conversions (isoFormat, translatedFormat, calendar) arrive in Milestone 4.
 */
import { CarbonBase } from '../CarbonBase.js';
import { UnitError } from '../../errors/index.js';
import { singularUnit, CONSTANTS } from '../../core/units/index.js';
import type { CarbonTimeZone } from '../../timezone/CarbonTimeZone.js';

declare module '../CarbonBase.js' {
  interface CarbonBase {
    format(format: string): string;
    toDateString(): string;
    toFormattedDateString(): string;
    toFormattedDayDateString(): string;
    toTimeString(unitPrecision?: string): string;
    toDateTimeString(unitPrecision?: string): string;
    toDateTimeLocalString(unitPrecision?: string): string;
    toDayDateTimeString(): string;
    toAtomString(): string;
    toCookieString(): string;
    toIso8601String(): string;
    toIso8601ZuluString(unitPrecision?: string): string;
    toRfc822String(): string;
    toRfc850String(): string;
    toRfc1036String(): string;
    toRfc1123String(): string;
    toRfc2822String(): string;
    toRfc3339String(extended?: boolean): string;
    toRssString(): string;
    toW3cString(): string;
    toRfc7231String(): string;
    toISOString(keepOffset?: boolean): string | null;
    toJSON(): unknown;
    jsonSerialize(): unknown;
    toArray(): CarbonArray;
    toObject(): Readonly<CarbonArray>;
    /** @internal default toString implementation (Carbon __toString). */
    _toString(): string;
  }
}

export interface CarbonArray {
  year: number;
  month: number;
  day: number;
  dayOfWeek: number;
  dayOfYear: number;
  hour: number;
  minute: number;
  second: number;
  micro: number;
  timestamp: number;
  formatted: string;
  timezone: CarbonTimeZone;
}

const P = CarbonBase.prototype;

/** Carbon getTimeFormatByPrecision(). */
export function getTimeFormatByPrecision(unitPrecision: string): string {
  switch (singularUnit(unitPrecision)) {
    case 'minute': return 'H:i';
    case 'second': return 'H:i:s';
    case 'm':
    case 'millisecond': return 'H:i:s.v';
    case 'µ':
    case 'microsecond': return 'H:i:s.u';
    default: throw new UnitError('Precision unit expected among: minute, second, millisecond and microsecond.');
  }
}

P.format = function (format) {
  const fn = this._local.formatFunction ?? this._fac().getSettings().formatFunction;
  if (fn) return (fn as (this: CarbonBase, f: string) => string).call(this, format);
  return this.rawFormat(format);
};

P._toString = function () {
  const format = this._local.toStringFormat ?? this._fac().getSettings().toStringFormat ?? null;
  if (typeof format === 'function') return (format as (d: CarbonBase) => string)(this);
  return this.rawFormat(format || CONSTANTS.DEFAULT_TO_STRING_FORMAT);
};

P.toDateString = function () { return this.rawFormat('Y-m-d'); };
P.toFormattedDateString = function () { return this.rawFormat('M j, Y'); };
P.toFormattedDayDateString = function () { return this.rawFormat('D, M j, Y'); };
P.toTimeString = function (unitPrecision = 'second') { return this.rawFormat(getTimeFormatByPrecision(unitPrecision)); };
P.toDateTimeString = function (unitPrecision = 'second') { return this.rawFormat(`Y-m-d ${getTimeFormatByPrecision(unitPrecision)}`); };
P.toDateTimeLocalString = function (unitPrecision = 'second') { return this.rawFormat(`Y-m-d\\T${getTimeFormatByPrecision(unitPrecision)}`); };
P.toDayDateTimeString = function () { return this.rawFormat('D, M j, Y g:i A'); };
P.toAtomString = function () { return this.rawFormat(CONSTANTS.ATOM); };
P.toCookieString = function () { return this.rawFormat(CONSTANTS.COOKIE); };
P.toIso8601String = function () { return this.toAtomString(); };
P.toRfc822String = function () { return this.rawFormat(CONSTANTS.RFC822); };
P.toIso8601ZuluString = function (unitPrecision = 'second') {
  return this.copy().utc().rawFormat(`Y-m-d\\T${getTimeFormatByPrecision(unitPrecision)}\\Z`);
};
P.toRfc850String = function () { return this.rawFormat(CONSTANTS.RFC850); };
P.toRfc1036String = function () { return this.rawFormat(CONSTANTS.RFC1036); };
P.toRfc1123String = function () { return this.rawFormat(CONSTANTS.RFC1123); };
P.toRfc2822String = function () { return this.rawFormat(CONSTANTS.RFC2822); };
P.toRfc3339String = function (extended = false) { return this.rawFormat(extended ? CONSTANTS.RFC3339_EXTENDED : CONSTANTS.RFC3339); };
P.toRssString = function () { return this.rawFormat(CONSTANTS.RSS); };
P.toW3cString = function () { return this.rawFormat(CONSTANTS.W3C); };
P.toRfc7231String = function () { return this.copy().setTimezone('GMT').rawFormat(CONSTANTS.RFC7231_FORMAT); };

P.toISOString = function (keepOffset = false) {
  const localYear = this._z.year;
  if (localYear === 0) return null;
  const date = keepOffset || this.getOffset() === 0 ? this : this.copy().utc();
  const offset = keepOffset ? date.getOffsetString() : 'Z';
  if (localYear < 0 || localYear > 9999) {
    const y = date._z.year;
    const yearStr = `${y < 0 ? '-' : '+'}${String(Math.abs(y)).padStart(6, '0')}`;
    return `${yearStr}${date.rawFormat('-m-d\\TH:i:s.u')}${offset}`;
  }
  return `${date.rawFormat('Y-m-d\\TH:i:s.u')}${offset}`;
};

P.toJSON = function () {
  const format = this._local.toJsonFormat ?? this._fac().getSettings().toJsonFormat ?? null;
  if (typeof format === 'function') return (format as (d: CarbonBase) => unknown)(this);
  if (typeof format === 'string' && format !== '') return this.rawFormat(format);
  return this.toISOString();
};

P.jsonSerialize = function () {
  return this.toJSON();
};

P.toArray = function () {
  return {
    year: this._z.year,
    month: this._z.month,
    day: this._z.day,
    dayOfWeek: this.dayOfWeek(),
    dayOfYear: this.dayOfYear(),
    hour: this._z.hour,
    minute: this._z.minute,
    second: this._z.second,
    micro: this.getMicrosecond(),
    timestamp: this.getTimestamp(),
    formatted: this.rawFormat(CONSTANTS.DEFAULT_TO_STRING_FORMAT),
    timezone: this._tz,
  };
};

P.toObject = function () {
  return Object.freeze(this.toArray());
};
