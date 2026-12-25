/**
 * Unit vocabulary and constants, ported from Carbon 3.16.1
 * (Constants/UnitValue.php, Constants/Format.php, Constants/DiffOptions.php,
 * Constants/TranslationOptions.php, Traits/Date.php `$units` / `$days`, singularUnit/pluralUnit).
 */

export const CONSTANTS = Object.freeze({
  // Formats
  ATOM: 'Y-m-d\\TH:i:sP',
  COOKIE: 'l, d-M-Y H:i:s T',
  ISO8601: 'Y-m-d\\TH:i:sO',
  ISO8601_EXPANDED: 'X-m-d\\TH:i:sP',
  RFC822: 'D, d M y H:i:s O',
  RFC850: 'l, d-M-y H:i:s T',
  RFC1036: 'D, d M y H:i:s O',
  RFC1123: 'D, d M Y H:i:s O',
  RFC7231: 'D, d M Y H:i:s \\G\\M\\T',
  RFC2822: 'D, d M Y H:i:s O',
  RFC3339: 'Y-m-d\\TH:i:sP',
  RFC3339_EXTENDED: 'Y-m-d\\TH:i:s.vP',
  RSS: 'D, d M Y H:i:s O',
  W3C: 'Y-m-d\\TH:i:sP',
  RFC7231_FORMAT: 'D, d M Y H:i:s \\G\\M\\T',
  DEFAULT_TO_STRING_FORMAT: 'Y-m-d H:i:s',
  MOCK_DATETIME_FORMAT: 'Y-m-d H:i:s.u',
  ISO_FORMAT_REGEXP:
    '(O[YMDHhms]|[Hh]mm(ss)?|Mo|MM?M?M?|Do|DDDo|DD?D?D?|ddd?d?|do?|w[o|w]?|W[o|W]?|Qo?|YYYYYY|YYYYY|YYYY|YY?|N{1,5}|yo|y{1,4}|g{1,5}|G{1,5}|e|E|a|A|hh?|HH?|kk?|mm?|ss?|S{1,9}|x|X|zz?|ZZ?)',
  // Diff options
  NO_ZERO_DIFF: 1,
  JUST_NOW: 2,
  ONE_DAY_WORDS: 4,
  TWO_DAY_WORDS: 8,
  SEQUENTIAL_PARTS_ONLY: 16,
  ROUND: 32,
  FLOOR: 64,
  CEIL: 128,
  DIFF_ABSOLUTE: 1,
  DIFF_RELATIVE_AUTO: 0,
  DIFF_RELATIVE_TO_NOW: 2,
  DIFF_RELATIVE_TO_OTHER: 3,
  // Translation options
  TRANSLATE_MONTHS: 1,
  TRANSLATE_DAYS: 2,
  TRANSLATE_UNITS: 4,
  TRANSLATE_MERIDIEM: 8,
  TRANSLATE_DIFF: 16,
  TRANSLATE_ALL: 31,
  WEEK_DAY_AUTO: 'auto',
  DEFAULT_LOCALE: 'en',
  // Days / months
  SUNDAY: 0,
  MONDAY: 1,
  TUESDAY: 2,
  WEDNESDAY: 3,
  THURSDAY: 4,
  FRIDAY: 5,
  SATURDAY: 6,
  JANUARY: 1,
  FEBRUARY: 2,
  MARCH: 3,
  APRIL: 4,
  MAY: 5,
  JUNE: 6,
  JULY: 7,
  AUGUST: 8,
  SEPTEMBER: 9,
  OCTOBER: 10,
  NOVEMBER: 11,
  DECEMBER: 12,
  // Unit values
  YEARS_PER_MILLENNIUM: 1000,
  YEARS_PER_CENTURY: 100,
  YEARS_PER_DECADE: 10,
  MONTHS_PER_YEAR: 12,
  MONTHS_PER_QUARTER: 3,
  QUARTERS_PER_YEAR: 4,
  WEEKS_PER_YEAR: 52,
  WEEKS_PER_MONTH: 4,
  DAYS_PER_YEAR: 365,
  DAYS_PER_WEEK: 7,
  HOURS_PER_DAY: 24,
  MINUTES_PER_HOUR: 60,
  SECONDS_PER_MINUTE: 60,
  MILLISECONDS_PER_SECOND: 1000,
  MICROSECONDS_PER_MILLISECOND: 1000,
  MICROSECONDS_PER_SECOND: 1_000_000,
} as const);

export type CarbonConstants = typeof CONSTANTS;

/** Carbon `$days` (English names, index = dayOfWeek). */
export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

/** Carbon `$units`: units settable via setUnit()/magic setters. */
export const SETTABLE_UNITS = ['year', 'month', 'day', 'hour', 'minute', 'second', 'milli', 'millisecond', 'micro', 'microsecond'] as const;

/** Carbon `isModifiableUnit()` extra units. */
const EXTRA_MODIFIABLE = ['millennium', 'century', 'decade', 'quarter', 'week', 'weekday'];

/**
 * Carbon `singularUnit()`: `rtrim(mb_strtolower($unit), 's')`, then centurie→century,
 * millennia→millennium.
 */
export function singularUnit(unit: string): string {
  const u = unit.toLowerCase().replace(/s+$/, '');
  if (u === 'centurie') return 'century';
  if (u === 'millennia') return 'millennium';
  return u;
}

/** Carbon `pluralUnit()`. */
export function pluralUnit(unit: string): string {
  const u = unit.toLowerCase().replace(/s+$/, '');
  if (u === 'century') return 'centuries';
  if (u === 'millennium' || u === 'millennia') return 'millennia';
  return `${u}s`;
}

/** Carbon `isModifiableUnit()` (expects an already-singular unit, like Carbon). */
export function isModifiableUnit(unit: string): boolean {
  return EXTRA_MODIFIABLE.includes(unit) || (SETTABLE_UNITS as readonly string[]).includes(unit);
}

export const NS_PER_US = 1000n;
export const NS_PER_MS = 1_000_000n;
export const NS_PER_SECOND = 1_000_000_000n;
