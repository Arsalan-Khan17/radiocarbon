/**
 * CarbonTimeZone (spec §3.5, §15; Carbon 3.16.1 CarbonTimeZone.php + PHP DateTimeZone semantics).
 *
 * PHP DateTimeZone has three types (measured with PHP 8.5.13, see docs/research):
 *   1 = UTC offset ("+05:00"; "+0500" is normalised to "+05:00")
 *   2 = abbreviation ("EST", "Z", lowercase "utc") — a FIXED offset plus a DST flag
 *   3 = identifier ("Asia/Karachi", exact "UTC"); matched case-insensitively, name kept as given
 * Resolution order reproduced from observed behaviour: exact "UTC" → identifier; offset forms;
 * abbreviation table (generated from PHP, src/data/tz-abbr.json); identifier via the engine.
 */
import { T, type Temporal } from '../engine/index.js';
import { InvalidCastError, InvalidTimeZoneError, UnsupportedOperationError } from '../errors/index.js';
import abbrData from '../data/tz-abbr.json' with { type: 'json' };

export type TimeZoneType = 1 | 2 | 3;

const ABBREVIATIONS = (abbrData as unknown as { abbreviations: Record<string, [string, number, number]> }).abbreviations;

/** Carbon CarbonTimeZone::MAXIMUM_TIMEZONE_OFFSET */
const MAXIMUM_TIMEZONE_OFFSET = 99;

/** Values accepted wherever Carbon accepts a timezone. */
export type TimeZoneInput = CarbonTimeZone | string | number;

const identifierCache = new Map<string, boolean>();

function isValidIdentifier(id: string): boolean {
  const key = id.toLowerCase();
  let ok = identifierCache.get(key);
  if (ok === undefined) {
    try {
      T().Instant.fromEpochNanoseconds(0n).toZonedDateTimeISO(id);
      ok = !/^[+-]/.test(id);
    } catch {
      ok = false;
    }
    identifierCache.set(key, ok);
  }
  return ok;
}

/** Carbon getOffsetNameFromMinuteOffset(). */
export function offsetNameFromMinutes(minutes: number): string {
  const m = Math.round(minutes);
  const abs = Math.abs(m);
  return `${m < 0 ? '-' : '+'}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
}

/** Formats seconds as ±HH:MM for Temporal offset time zones (minute precision required). */
function offsetIdFromSeconds(seconds: number, label: string): string {
  if (seconds % 60 !== 0) {
    throw new UnsupportedOperationError(
      `Timezone "${label}" has a sub-minute UTC offset (${seconds}s), which Temporal offset time zones cannot represent.`,
    );
  }
  return offsetNameFromMinutes(seconds / 60);
}

/** Parses PHP-style offset names: +5, +05, +0530, +05:30, -5:30, ±HH:MM:SS is rejected. */
function parseOffsetName(input: string): string | null {
  const m = /^([+-])(\d{1,2})(?::?(\d{2}))?$/.exec(input.trim());
  if (!m) return null;
  const hours = Number(m[2]);
  const minutes = m[3] === undefined ? 0 : Number(m[3]);
  if (minutes > 59) return null;
  const total = (hours * 60 + minutes) * (m[1] === '-' ? -1 : 1);
  return offsetNameFromMinutes(total);
}

export class CarbonTimeZone {
  readonly #name: string;
  readonly #type: TimeZoneType;
  readonly #temporalId: string;
  readonly #abbrDst: boolean;

  static readonly MAXIMUM_TIMEZONE_OFFSET = MAXIMUM_TIMEZONE_OFFSET;
  static readonly AFRICA = 1;
  static readonly AMERICA = 2;
  static readonly ANTARCTICA = 4;
  static readonly ARCTIC = 8;
  static readonly ASIA = 16;
  static readonly ATLANTIC = 32;
  static readonly AUSTRALIA = 64;
  static readonly EUROPE = 128;
  static readonly INDIAN = 256;
  static readonly PACIFIC = 512;
  static readonly UTC = 1024;
  static readonly ALL = 2047;
  static readonly ALL_WITH_BC = 4095;
  static readonly PER_COUNTRY = 4096;

  constructor(timezone: string | number) {
    let input: string;
    if (typeof timezone === 'number') {
      input = CarbonTimeZone.#parseNumeric(timezone);
    } else {
      input = timezone.replace(/^\s*([+-]\d+)(\d{2})\s*$/, '$1:$2');
      // PHP is_numeric(): "5", "+5", "-5.5" are hour offsets (Carbon parseNumericTimezone)
      if (/^\s*[+-]?\d+(\.\d+)?\s*$/.test(input)) {
        input = CarbonTimeZone.#parseNumeric(Number(input));
      }
    }
    const resolved = CarbonTimeZone.#resolve(input);
    if (resolved === null) {
      throw new InvalidTimeZoneError(`DateTimeZone::__construct(): Unknown or bad timezone (${String(timezone)})`);
    }
    [this.#name, this.#type, this.#temporalId, this.#abbrDst] = resolved;
    Object.freeze(this);
  }

  static #parseNumeric(value: number): string {
    if (Math.abs(value) > MAXIMUM_TIMEZONE_OFFSET) {
      throw new InvalidTimeZoneError(`Absolute timezone offset cannot be greater than ${MAXIMUM_TIMEZONE_OFFSET}.`);
    }
    return offsetNameFromMinutes(value * 60);
  }

  static #resolve(input: string): [string, TimeZoneType, string, boolean] | null {
    if (input === 'UTC') return ['UTC', 3, 'UTC', false];
    if (/^[+-]/.test(input.trim())) {
      const name = parseOffsetName(input);
      return name === null ? null : [name, 1, name, false];
    }
    const abbr = ABBREVIATIONS[input.toLowerCase()];
    if (abbr !== undefined) {
      const [name, offset, dst] = abbr;
      return [name, 2, offsetIdFromSeconds(offset, name), dst === 1];
    }
    if (input !== '' && isValidIdentifier(input)) {
      return [input, 3, input, false];
    }
    return null;
  }

  /**
   * Carbon `CarbonTimeZone::instance()`: CarbonTimeZone passthrough, null → null,
   * other inputs constructed; failures re-thrown as InvalidTimeZoneError "Unknown or bad timezone (…)".
   */
  static instance(object: TimeZoneInput | null | undefined | false, objectDump?: unknown): CarbonTimeZone | null {
    if (object instanceof CarbonTimeZone) return object;
    if (object === null || object === undefined || object === false) return null;
    try {
      return new CarbonTimeZone(object);
    } catch (e) {
      throw new InvalidTimeZoneError(`Unknown or bad timezone (${String(objectDump ?? object)})`, { cause: e });
    }
  }

  static create(object?: TimeZoneInput | null): CarbonTimeZone | null {
    return CarbonTimeZone.instance(object);
  }

  static createFromHourOffset(hourOffset: number): CarbonTimeZone | null {
    return CarbonTimeZone.createFromMinuteOffset(hourOffset * 60);
  }

  static createFromMinuteOffset(minuteOffset: number): CarbonTimeZone | null {
    return CarbonTimeZone.instance(offsetNameFromMinutes(minuteOffset));
  }

  static getOffsetNameFromMinuteOffset(minutes: number): string {
    return offsetNameFromMinutes(minutes);
  }

  /** PHP DateTimeZone::getName(): the name as PHP reports it (case kept for identifiers). */
  getName(): string {
    return this.#name;
  }

  /** 1 = offset, 2 = abbreviation, 3 = identifier. */
  getType(): TimeZoneType {
    return this.#type;
  }

  /** The id handed to Temporal (offset string for types 1/2, identifier for 3). Internal use. */
  get temporalId(): string {
    return this.#temporalId;
  }

  /** For abbreviation timezones: the DST flag PHP associates with the abbreviation. */
  get abbreviationIsDst(): boolean {
    return this.#abbrDst;
  }

  /** PHP DateTimeZone::getOffset(): seconds east of UTC at the given instant (default now). */
  getOffset(date?: { toInstant(): Temporal.Instant } | Temporal.Instant | null): number {
    const instant = date == null ? T().Now.instant() : 'toInstant' in date ? date.toInstant() : date;
    return Math.round(instant.toZonedDateTimeISO(this.#temporalId).offsetNanoseconds / 1e9);
  }

  /** Carbon toOffsetName(): "+HH:MM" at the given instant (default now). */
  toOffsetName(date?: { toInstant(): Temporal.Instant } | Temporal.Instant | null): string {
    return offsetNameFromMinutes(this.getOffset(date) / 60);
  }

  toOffsetTimeZone(date?: { toInstant(): Temporal.Instant } | Temporal.Instant | null): CarbonTimeZone {
    return new CarbonTimeZone(this.toOffsetName(date));
  }

  /**
   * PHP DateTimeZone::getTransitions(). Enumerated with Temporal transitions; `abbr` is not yet
   * available (needs the abbreviation dataset, WP18) and is reported as an empty string.
   */
  getTransitions(timestampBegin = Number.MIN_SAFE_INTEGER, timestampEnd = Number.MAX_SAFE_INTEGER): Array<{ ts: number; time: string; offset: number; isdst: boolean; abbr: string }> {
    if (this.#type !== 3) return [];
    const Tp = T();
    const clampSeconds = (s: number) => Math.max(Math.min(s, 8.64e12), -8.64e12);
    let zdt = Tp.Instant.fromEpochMilliseconds(clampSeconds(timestampBegin) * 1000).toZonedDateTimeISO(this.#temporalId);
    const end = clampSeconds(timestampEnd);
    const out: Array<{ ts: number; time: string; offset: number; isdst: boolean; abbr: string }> = [];
    const push = (z: Temporal.ZonedDateTime) => {
      const ts = Math.floor(Number(z.epochMilliseconds) / 1000);
      out.push({ ts, time: z.toInstant().toString({ smallestUnit: 'second' }).replace('Z', '+0000'), offset: Math.round(z.offsetNanoseconds / 1e9), isdst: false, abbr: '' });
    };
    push(zdt);
    for (let guard = 0; guard < 100000; guard++) {
      const next = zdt.getTimeZoneTransition('next');
      if (next === null || Number(next.epochMilliseconds) / 1000 > end) break;
      push(next);
      zdt = next;
    }
    return out;
  }

  /** Carbon toRegionName(): identifiers are returned as-is; offset zones need the dataset. */
  toRegionName(): string | null {
    const first = this.#name[0];
    if (first !== '+' && first !== '-') return this.#name;
    throw new UnsupportedOperationError('toRegionName() for offset timezones requires the tz abbreviation dataset (not yet available).');
  }

  cast<C>(ctor: { instance(tz: CarbonTimeZone): C }): C {
    if (typeof ctor?.instance !== 'function') {
      throw new InvalidCastError('The given class has not the instance() method needed to cast the date.');
    }
    return ctor.instance(this);
  }

  toString(): string {
    return this.#name;
  }

  toJSON(): string {
    return this.#name;
  }
}
