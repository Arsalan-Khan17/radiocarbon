/**
 * PHP date() formatting (spec §10.1). Every format character documented for PHP 8.5 date():
 * d D j l N S w z W F m M n t L o X x Y y a A B g G h H i s u v e I O P p T Z c r U, plus "\" escape.
 * Unknown characters are copied literally, as PHP does.
 *
 * Known approximation (until the PHP-extracted abbreviation dataset lands, WP18):
 *  - "T" for identifier timezones other than UTC uses Intl short names converted to PHP's
 *    numeric style ("GMT+5" → "+05"); PHP prints the tzdb abbreviation (e.g. "PKT").
 *  - "I" for identifier timezones compares the offset with the lower of the January/July offsets.
 */
import type { Zdt } from '../core/wall.js';
import { microOf } from '../core/wall.js';
import { dayOfWeek, dayOfYear0, daysInMonth, isLeapYear, isoWeek } from '../core/calendar.js';
import { DAY_NAMES, MONTH_NAMES } from '../core/units/index.js';
import type { CarbonTimeZone } from '../timezone/CarbonTimeZone.js';
import { abbreviationAt, zoneStateAt } from '../timezone/tzdata.js';

const pad = (n: number, len: number): string => {
  const s = String(Math.abs(n)).padStart(len, '0');
  return n < 0 ? `-${s}` : s;
};

export function ordinalSuffix(day: number): string {
  if (day % 100 >= 11 && day % 100 <= 13) return 'th';
  switch (day % 10) {
    case 1: return 'st';
    case 2: return 'nd';
    case 3: return 'rd';
    default: return 'th';
  }
}

/** Offset seconds of a ZonedDateTime (rounded; sub-second offsets do not exist in tzdb). */
export function offsetSeconds(z: Zdt): number {
  return Math.round(z.offsetNanoseconds / 1e9);
}

export function formatOffset(seconds: number, colon: boolean): string {
  const sign = seconds < 0 ? '-' : '+';
  const abs = Math.abs(seconds);
  const h = Math.floor(abs / 3600);
  const m = Math.floor((abs % 3600) / 60);
  const s = abs % 60;
  // PHP prints hours and minutes only (sub-minute LMT offsets are truncated: -4:56:02 → -04:56)
  void s;
  return `${sign}${String(h).padStart(2, '0')}${colon ? ':' : ''}${String(m).padStart(2, '0')}`;
}

const intlShortCache = new Map<string, Intl.DateTimeFormat>();

function intlAbbreviation(z: Zdt): string {
  const id = z.timeZoneId;
  let fmt = intlShortCache.get(id);
  if (fmt === undefined) {
    fmt = new Intl.DateTimeFormat('en-US', { timeZone: id, timeZoneName: 'short' });
    intlShortCache.set(id, fmt);
  }
  const name = fmt.formatToParts(new Date(Number(z.epochMilliseconds))).find((p) => p.type === 'timeZoneName')?.value ?? '';
  const m = /^GMT([+-])(\d{1,2})(?::(\d{2}))?$/.exec(name);
  if (m) {
    const hh = (m[2] as string).padStart(2, '0');
    return `${m[1]}${hh}${m[3] ?? ''}`;
  }
  return name === 'GMT' && id !== 'UTC' ? 'GMT' : name;
}

/** PHP "T" token. */
export function timezoneAbbreviation(z: Zdt, tz: CarbonTimeZone): string {
  switch (tz.getType()) {
    case 1:
      return `GMT${formatOffset(offsetSeconds(z), false)}`;
    case 2:
      return tz.getName().toUpperCase();
    default: {
      // PHP's own abbreviation from the extracted dataset (D-12); Intl only when the data is unavailable
      const fromData = abbreviationAt(tz.getName(), Number(floorDiv(z.epochNanoseconds, 1_000_000_000n)), offsetSeconds(z));
      if (fromData !== null) return fromData;
      if (tz.getName().toUpperCase() === 'UTC') return 'UTC';
      return intlAbbreviation(z);
    }
  }
}

/** PHP "I" token: whether DST is in effect. */
export function isDst(z: Zdt, tz: CarbonTimeZone): boolean {
  if (tz.getType() === 2) return tz.abbreviationIsDst;
  if (tz.getType() === 1) return false;
  const fromData = zoneStateAt(tz.getName(), Number(floorDiv(z.epochNanoseconds, 1_000_000_000n)), offsetSeconds(z));
  if (fromData !== null) return fromData[1];
  const jan = z.with({ month: 1, day: 1 }).offsetNanoseconds;
  const jul = z.with({ month: 7, day: 1 }).offsetNanoseconds;
  if (jan === jul) return false;
  return z.offsetNanoseconds > Math.min(jan, jul);
}

function swatch(z: Zdt): number {
  const utcSeconds = Math.floor(z.epochMilliseconds / 1000) % 86400;
  const beat = Math.floor((((utcSeconds + 3600) % 86400) + 86400) % 86400 / 86.4);
  return beat % 1000;
}

export function formatYear(year: number): string {
  return year < 0 ? `-${String(-year).padStart(4, '0')}` : String(year).padStart(4, '0');
}

/** Formats a ZonedDateTime with PHP date() semantics. */
export function phpFormat(z: Zdt, tz: CarbonTimeZone, format: string): string {
  let out = '';
  const y = z.year;
  const mo = z.month;
  const d = z.day;
  const h = z.hour;
  for (let k = 0; k < format.length; k++) {
    const c = format[k] as string;
    switch (c) {
      case 'd': out += pad(d, 2); break;
      case 'D': out += (DAY_NAMES[dayOfWeek(y, mo, d)] as string).slice(0, 3); break;
      case 'j': out += String(d); break;
      case 'l': out += DAY_NAMES[dayOfWeek(y, mo, d)]; break;
      case 'N': out += String(dayOfWeek(y, mo, d) || 7); break;
      case 'S': out += ordinalSuffix(d); break;
      case 'w': out += String(dayOfWeek(y, mo, d)); break;
      case 'z': out += String(dayOfYear0(y, mo, d)); break;
      case 'W': out += pad(isoWeek(y, mo, d).week, 2); break;
      case 'F': out += MONTH_NAMES[mo - 1]; break;
      case 'm': out += pad(mo, 2); break;
      case 'M': out += (MONTH_NAMES[mo - 1] as string).slice(0, 3); break;
      case 'n': out += String(mo); break;
      case 't': out += String(daysInMonth(y, mo)); break;
      case 'L': out += isLeapYear(y) ? '1' : '0'; break;
      case 'o': out += String(isoWeek(y, mo, d).year); break;
      case 'X': out += (y < 0 ? '-' : '+') + String(Math.abs(y)).padStart(4, '0'); break;
      case 'x': out += y >= 10000 ? `+${y}` : formatYear(y); break;
      case 'Y': out += formatYear(y); break;
      case 'y': out += pad(Math.abs(y) % 100, 2); break;
      case 'a': out += h < 12 ? 'am' : 'pm'; break;
      case 'A': out += h < 12 ? 'AM' : 'PM'; break;
      case 'B': out += pad(swatch(z), 3); break;
      case 'g': out += String(h % 12 || 12); break;
      case 'G': out += String(h); break;
      case 'h': out += pad(h % 12 || 12, 2); break;
      case 'H': out += pad(h, 2); break;
      case 'i': out += pad(z.minute, 2); break;
      case 's': out += pad(z.second, 2); break;
      case 'u': out += pad(microOf(z), 6); break;
      case 'v': out += pad(z.millisecond, 3); break;
      case 'e': out += tz.getName(); break;
      case 'I': out += isDst(z, tz) ? '1' : '0'; break;
      case 'O': out += formatOffset(offsetSeconds(z), false); break;
      case 'P': out += formatOffset(offsetSeconds(z), true); break;
      case 'p': {
        // PHP: "Z" when the abbreviation is UTC, Z or GMT+0000; otherwise like "P"
        const abbr = timezoneAbbreviation(z, tz);
        out += abbr === 'UTC' || abbr === 'Z' || abbr === 'GMT+0000' ? 'Z' : formatOffset(offsetSeconds(z), true);
        break;
      }
      case 'T': out += timezoneAbbreviation(z, tz); break;
      case 'Z': out += String(offsetSeconds(z)); break;
      case 'c': out += phpFormat(z, tz, 'Y-m-d\\TH:i:sP'); break;
      case 'r': out += phpFormat(z, tz, 'D, d M Y H:i:s O'); break;
      case 'U': out += String(floorDiv(z.epochNanoseconds, 1_000_000_000n)); break;
      case '\\':
        k++;
        if (k < format.length) out += format[k];
        break;
      default:
        out += c;
    }
  }
  return out;
}

export function floorDiv(a: bigint, b: bigint): bigint {
  const q = a / b;
  return (a % b !== 0n && (a < 0n) !== (b < 0n)) ? q - 1n : q;
}
