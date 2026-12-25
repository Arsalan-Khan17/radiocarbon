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
import { pinClassName } from '../core/classNames.js';
import { T, type Temporal } from '../engine/index.js';
import { InvalidArgumentError, InvalidCastError, InvalidTimeZoneError, UnsupportedOperationError } from '../errors/index.js';
import { canonicalZoneId, requireTzData, zoneStateAt } from './tzdata.js';
import { registry } from '../carbon/registry.js';
import { currentClock } from '../context/clock.js';

/** PHP sorts identifiers case-insensitively (Australia/North before Australia/NSW). */
const strcasecmp = (a: string, b: string): number => (a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : 0);
/** Carbon resolveCarbon(null): now from the active clock (test clock included), as an instant. */
const nowInstant = (): Temporal.Instant => ((registry.CarbonImmutable as { now(): { toInstant(): Temporal.Instant } } | null)?.now().toInstant() ?? T().Now.instant());
const strictModeEnabled = (): boolean => (registry.Carbon as { isStrictModeEnabled?(): boolean } | null)?.isStrictModeEnabled?.() ?? true;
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

  /** @internal Carbon LocalFactory: the factory active when this timezone was created. */
  _clock: unknown = currentClock();

  /** The factory this timezone was created through (Carbon getClock()), or null. */
  getClock(): unknown {
    return this._clock;
  }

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
    // PHP (timelib) reads "GMT+0" / "GMT-0" as a +00:00 offset, not as the Etc identifiers (measured)
    if (/^GMT[+-]0$/i.test(input)) return ['+00:00', 1, '+00:00', false];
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
    const instant = date == null ? nowInstant() : 'toInstant' in date ? date.toInstant() : date;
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
   * PHP DateTimeZone::getTransitions(). Instants and offsets come from the Temporal engine's tz database;
   * `abbr` and `isdst` from PHP's dataset (D-12). Without the dataset this throws instead of guessing.
   */
  getTransitions(timestampBegin = Number.MIN_SAFE_INTEGER, timestampEnd = Number.MAX_SAFE_INTEGER): Array<{ ts: number; time: string; offset: number; isdst: boolean; abbr: string }> {
    if (this.#type !== 3) return [];
    const Tp = T();
    const clampSeconds = (s: number) => Math.max(Math.min(s, 8.64e12), -8.64e12);
    let zdt = Tp.Instant.fromEpochMilliseconds(clampSeconds(timestampBegin) * 1000).toZonedDateTimeISO(this.#temporalId);
    const end = clampSeconds(timestampEnd);
    const out: Array<{ ts: number; time: string; offset: number; isdst: boolean; abbr: string }> = [];
    requireTzData('CarbonTimeZone.getTransitions()');
    const push = (z: Temporal.ZonedDateTime) => {
      const ts = Math.floor(Number(z.epochMilliseconds) / 1000);
      const offset = Math.round(z.offsetNanoseconds / 1e9);
      const [abbr, isdst] = zoneStateAt(this.#name, ts, offset) ?? ['', false];
      out.push({ ts, time: z.toInstant().toString({ smallestUnit: 'second' }).replace('Z', '+00:00'), offset, isdst, abbr });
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

  /**
   * Carbon toRegionName(): identifiers are returned as they are; for an offset zone, PHP's
   * timezone_name_from_abbr('', offset, isDST) table, else the first identifier with that offset at `date`.
   */
  toRegionName(date: { toInstant(): Temporal.Instant } | Temporal.Instant | null = null, isDST = 1): string | null {
    const first = this.#name[0];
    if (first !== '+' && first !== '-') return this.#name;
    const d = requireTzData('CarbonTimeZone.toRegionName() for offset timezones');
    const instant = date === null ? nowInstant() : 'toInstant' in date ? date.toInstant() : date;
    const offset = this.getOffset(instant);
    const fromTable = d.fallback[`${offset}:${isDST ? 1 : 0}`];
    if (fromTable) return fromTable;
    for (const id of CarbonTimeZone.listIdentifiers()) {
      if (Math.round(instant.toZonedDateTimeISO(id).offsetNanoseconds / 1e9) === offset) return id;
    }
    return null;
  }

  /** Carbon toRegionTimeZone(). */
  toRegionTimeZone(date: { toInstant(): Temporal.Instant } | Temporal.Instant | null = null): CarbonTimeZone | null {
    const name = this.toRegionName(date);
    if (name !== null) return new CarbonTimeZone(name);
    if (strictModeEnabled()) {
      const instant = date === null ? nowInstant() : 'toInstant' in date ? date.toInstant() : date;
      throw new InvalidTimeZoneError(`Unknown timezone for offset ${this.getOffset(instant)} seconds.`);
    }
    return null;
  }

  /** Carbon getAbbreviatedName(): the zone's January (or July, with dst) abbreviation, checked against PHP's list. */
  getAbbreviatedName(dst = false): string {
    const name = this.#name;
    const instant = T().Now.plainDateISO(this.#temporalId).with({ month: dst ? 7 : 1, day: 1 }).toZonedDateTime(this.#temporalId);
    const abbr = zoneStateAt(name, Math.floor(Number(instant.epochMilliseconds) / 1000), Math.round(instant.offsetNanoseconds / 1e9))?.[0]
      ?? (this.#type === 2 ? name.toUpperCase() : null);
    const list = CarbonTimeZone.listAbbreviations();
    if (abbr !== null) {
      const matching = [...(list[abbr] ?? []), ...(list[abbr.toLowerCase()] ?? [])];
      if (matching.some((z) => z.timezone_id === name && z.dst === dst)) return abbr;
    }
    for (const [key, zones] of Object.entries(list)) {
      if (zones.some((z) => z.timezone_id === name && z.dst === dst)) return key.toUpperCase();
    }
    return 'unknown';
  }

  /** Alias of getAbbreviatedName() (Carbon). */
  getAbbr(dst = false): string {
    return this.getAbbreviatedName(dst);
  }

  /** PHP DateTimeZone::getLocation(): location of an identifier zone, false otherwise. */
  getLocation(): { country_code: string; latitude: number; longitude: number; comments: string } | false {
    const d = requireTzData('CarbonTimeZone.getLocation()');
    const id = this.#type === 3 ? canonicalZoneId(this.#name) : null;
    const loc = id === null ? undefined : d.loc[String(d.ids.indexOf(id))];
    return loc ? { country_code: loc[0], latitude: loc[1], longitude: loc[2], comments: loc[3] } : false;
  }

  /** PHP timezone_abbreviations_list(). */
  static listAbbreviations(): Record<string, Array<{ dst: boolean; offset: number; timezone_id: string | null }>> {
    const d = requireTzData('CarbonTimeZone.listAbbreviations()');
    const out: Record<string, Array<{ dst: boolean; offset: number; timezone_id: string | null }>> = {};
    for (const [abbr, list] of Object.entries(d.abbreviations)) {
      out[abbr] = list.map(([dst, offset, zone]) => ({ dst: dst === 1, offset, timezone_id: zone === -1 ? null : typeof zone === 'number' ? (d.ids[zone] as string) : zone }));
    }
    return out;
  }

  /** PHP DateTimeZone::listIdentifiers(group, country). */
  static listIdentifiers(timezoneGroup: number = CarbonTimeZone.ALL, countryCode: string | null = null): string[] {
    const d = requireTzData('CarbonTimeZone.listIdentifiers()');
    if (timezoneGroup === CarbonTimeZone.PER_COUNTRY) {
      if (countryCode === null || countryCode.length !== 2) {
        throw new InvalidArgumentError('A two-letter ISO 3166-1 compatible country code is expected');
      }
      // zones without a location entry (CET, EST, … legacy zones) are listed under "??", as in PHP
      return d.ids.filter((id, i) => (d.loc[String(i)]?.[0] ?? '??') === countryCode).sort(strcasecmp);
    }
    const exact = Object.values(d.groups).find(([value]) => value === timezoneGroup);
    if (exact) return exact[1].map((z) => (typeof z === 'number' ? (d.ids[z] as string) : z));
    // a combination of group flags (e.g. ASIA | UTC): union of the single groups, in PHP's order
    const bc = new Set(d.bc);
    const wanted = new Set<string>();
    for (const [, [value, list]] of Object.entries(d.groups)) {
      if (value !== CarbonTimeZone.ALL && (timezoneGroup & value) === value) for (const z of list) wanted.add(typeof z === 'number' ? (d.ids[z] as string) : z);
    }
    if ((timezoneGroup & CarbonTimeZone.ALL_WITH_BC) === CarbonTimeZone.ALL_WITH_BC) d.bc.forEach((i) => wanted.add(d.ids[i] as string));
    return d.ids.filter((id, i) => wanted.has(id) && (!bc.has(i) || (timezoneGroup & 2048) !== 0)).sort(strcasecmp);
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

pinClassName(CarbonTimeZone, 'CarbonTimeZone');
