/**
 * Pure proleptic-Gregorian integer calendar math (no engine calls). Used for PHP-style field
 * normalisation (timelib do_range_limit*), day-of-week, ISO weeks and day counts.
 * Algorithms: Howard Hinnant's days_from_civil / civil_from_days (public domain).
 */

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function daysInMonth(year: number, month: number): number {
  return month === 2 && isLeapYear(year) ? 29 : (MONTH_DAYS[month - 1] as number);
}

export function daysInYear(year: number): number {
  return isLeapYear(year) ? 366 : 365;
}

/** Days since 1970-01-01 for a valid or overflowing (y, m, d); month may be any integer. */
export function daysFromCivil(year: number, month: number, day: number): number {
  // normalise month into 1..12 carrying into year
  const m0 = month - 1;
  let y = year + Math.floor(m0 / 12);
  const m = ((m0 % 12) + 12) % 12 + 1;
  y -= m <= 2 ? 1 : 0;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const mp = (m + 9) % 12;
  const doy = Math.floor((153 * mp + 2) / 5);
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468 + (day - 1);
}

export function civilFromDays(days: number): { year: number; month: number; day: number } {
  const z = days + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp < 10 ? mp + 3 : mp - 9;
  return { year: yoe + era * 400 + (month <= 2 ? 1 : 0), month, day };
}

/** 0 = Sunday … 6 = Saturday (PHP "w"). */
export function dayOfWeek(year: number, month: number, day: number): number {
  const d = daysFromCivil(year, month, day);
  return (((d + 4) % 7) + 7) % 7; // 1970-01-01 was a Thursday (4)
}

/** 0-based day of year (PHP "z"). */
export function dayOfYear0(year: number, month: number, day: number): number {
  return daysFromCivil(year, month, day) - daysFromCivil(year, 1, 1);
}

/** ISO-8601 week number and week-year (PHP "W" / "o"). */
export function isoWeek(year: number, month: number, day: number): { week: number; year: number } {
  const dow = dayOfWeek(year, month, day) || 7; // 1..7, Monday = 1
  const thursday = daysFromCivil(year, month, day) + (4 - dow);
  const { year: wy } = civilFromDays(thursday);
  const week = Math.floor((thursday - daysFromCivil(wy, 1, 1)) / 7) + 1;
  return { week, year: wy };
}

/** Number of ISO weeks in an ISO week-year (52 or 53). */
export function isoWeeksInYear(year: number): number {
  return isoWeek(year, 12, 28).week;
}

/**
 * PHP/timelib-style normalisation of possibly out-of-range wall-clock fields.
 * Carries microsecond → second → minute → hour → day, and day/month overflow through the calendar
 * (e.g. 2021-02-30 → 2021-03-02, day 0 → last day of previous month, month 13 → January next year).
 */
export function normalizeFields(
  year: number, month: number, day: number,
  hour: number, minute: number, second: number, microsecond: number, nanosecond = 0,
): { year: number; month: number; day: number; hour: number; minute: number; second: number; microsecond: number; nanosecond: number } {
  let ns = nanosecond;
  let us = microsecond + Math.floor(ns / 1000);
  ns = ((ns % 1000) + 1000) % 1000;
  let s = second + Math.floor(us / 1_000_000);
  us = ((us % 1_000_000) + 1_000_000) % 1_000_000;
  let i = minute + Math.floor(s / 60);
  s = ((s % 60) + 60) % 60;
  let h = hour + Math.floor(i / 60);
  i = ((i % 60) + 60) % 60;
  const carryDays = Math.floor(h / 24);
  h = ((h % 24) + 24) % 24;
  const civil = civilFromDays(daysFromCivil(year, month, day) + carryDays);
  return { ...civil, hour: h, minute: i, second: s, microsecond: us, nanosecond: ns };
}
