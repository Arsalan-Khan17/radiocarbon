/**
 * Process-level runtime defaults that PHP keeps outside Carbon.
 *
 * `date_default_timezone_get()/set()` is a PHP runtime setting, not a Carbon one; Carbon reads it
 * whenever no timezone is given. The TS equivalent is `getDefaultTimezone()/setDefaultTimezone()`.
 * The initial value is the host timezone (Intl), or "UTC" when the host reports none.
 */
import { CarbonTimeZone } from '../timezone/CarbonTimeZone.js';

let defaultTz: string | null = null;
let defaultTzObject: CarbonTimeZone | null = null;

function hostTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** PHP date_default_timezone_get(). */
export function getDefaultTimezone(): string {
  if (defaultTz === null) defaultTz = hostTimezone();
  return defaultTz;
}

/** The default timezone as a CarbonTimeZone (cached). */
export function defaultTimezoneObject(): CarbonTimeZone {
  const name = getDefaultTimezone();
  if (defaultTzObject === null || defaultTzObject.getName() !== name) {
    defaultTzObject = new CarbonTimeZone(name);
  }
  return defaultTzObject;
}

/** PHP date_default_timezone_set(): validates and sets the process default timezone. */
export function setDefaultTimezone(timezone: string): void {
  const tz = new CarbonTimeZone(timezone);
  defaultTz = tz.getName();
  defaultTzObject = tz;
}
