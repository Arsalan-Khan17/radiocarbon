/** Types of the methods that src/lite/index.ts generates in loops. */
import type { DateInput } from './index.js';

export interface GeneratedMethods {
  addMillisecond(value?: number): this;
  subMillisecond(value?: number): this;
  addMilliseconds(value?: number): this;
  subMilliseconds(value?: number): this;
  addSecond(value?: number): this;
  subSecond(value?: number): this;
  addSeconds(value?: number): this;
  subSeconds(value?: number): this;
  addMinute(value?: number): this;
  subMinute(value?: number): this;
  addMinutes(value?: number): this;
  subMinutes(value?: number): this;
  addHour(value?: number): this;
  subHour(value?: number): this;
  addHours(value?: number): this;
  subHours(value?: number): this;
  addDay(value?: number): this;
  subDay(value?: number): this;
  addDays(value?: number): this;
  subDays(value?: number): this;
  addWeek(value?: number): this;
  subWeek(value?: number): this;
  addWeeks(value?: number): this;
  subWeeks(value?: number): this;
  addWeekday(value?: number): this;
  subWeekday(value?: number): this;
  addWeekdays(value?: number): this;
  subWeekdays(value?: number): this;
  addMonth(value?: number): this;
  subMonth(value?: number): this;
  addMonthNoOverflow(value?: number): this;
  subMonthNoOverflow(value?: number): this;
  addMonths(value?: number): this;
  subMonths(value?: number): this;
  addMonthsNoOverflow(value?: number): this;
  subMonthsNoOverflow(value?: number): this;
  addQuarter(value?: number): this;
  subQuarter(value?: number): this;
  addQuarterNoOverflow(value?: number): this;
  subQuarterNoOverflow(value?: number): this;
  addQuarters(value?: number): this;
  subQuarters(value?: number): this;
  addQuartersNoOverflow(value?: number): this;
  subQuartersNoOverflow(value?: number): this;
  addYear(value?: number): this;
  subYear(value?: number): this;
  addYearNoOverflow(value?: number): this;
  subYearNoOverflow(value?: number): this;
  addYears(value?: number): this;
  subYears(value?: number): this;
  addYearsNoOverflow(value?: number): this;
  subYearsNoOverflow(value?: number): this;
  addDecade(value?: number): this;
  subDecade(value?: number): this;
  addDecadeNoOverflow(value?: number): this;
  subDecadeNoOverflow(value?: number): this;
  addDecades(value?: number): this;
  subDecades(value?: number): this;
  addDecadesNoOverflow(value?: number): this;
  subDecadesNoOverflow(value?: number): this;
  addCentury(value?: number): this;
  subCentury(value?: number): this;
  addCenturyNoOverflow(value?: number): this;
  subCenturyNoOverflow(value?: number): this;
  addCenturies(value?: number): this;
  subCenturies(value?: number): this;
  addCenturiesNoOverflow(value?: number): this;
  subCenturiesNoOverflow(value?: number): this;
  addMillennium(value?: number): this;
  subMillennium(value?: number): this;
  addMillenniumNoOverflow(value?: number): this;
  subMillenniumNoOverflow(value?: number): this;
  addMillennia(value?: number): this;
  subMillennia(value?: number): this;
  addMillenniaNoOverflow(value?: number): this;
  subMillenniaNoOverflow(value?: number): this;
  startOfSecond(): this;
  endOfSecond(): this;
  isSameSecond(date?: DateInput): boolean;
  startOfMinute(): this;
  endOfMinute(): this;
  isSameMinute(date?: DateInput): boolean;
  startOfHour(): this;
  endOfHour(): this;
  isSameHour(date?: DateInput): boolean;
  startOfDay(): this;
  endOfDay(): this;
  isSameDay(date?: DateInput): boolean;
  startOfWeek(weekStartsAt?: number): this;
  endOfWeek(weekEndsAt?: number): this;
  isSameWeek(date?: DateInput): boolean;
  startOfMonth(): this;
  endOfMonth(): this;
  isSameMonth(date?: DateInput): boolean;
  startOfQuarter(): this;
  endOfQuarter(): this;
  isSameQuarter(date?: DateInput): boolean;
  startOfYear(): this;
  endOfYear(): this;
  isSameYear(date?: DateInput): boolean;
  /** Signed: positive when `date` is later. */
  diffInMilliseconds(date?: DateInput, absolute?: boolean): number;
  /** Signed: positive when `date` is later. */
  diffInSeconds(date?: DateInput, absolute?: boolean): number;
  /** Signed: positive when `date` is later. */
  diffInMinutes(date?: DateInput, absolute?: boolean): number;
  /** Signed: positive when `date` is later. */
  diffInHours(date?: DateInput, absolute?: boolean): number;
  /** Signed: positive when `date` is later. */
  diffInDays(date?: DateInput, absolute?: boolean): number;
  /** Signed: positive when `date` is later. */
  diffInWeeks(date?: DateInput, absolute?: boolean): number;
  /** Signed: positive when `date` is later. */
  diffInMonths(date?: DateInput, absolute?: boolean): number;
  /** Signed: positive when `date` is later. */
  diffInQuarters(date?: DateInput, absolute?: boolean): number;
  /** Signed: positive when `date` is later. */
  diffInYears(date?: DateInput, absolute?: boolean): number;
  /** Signed: positive when `date` is later. */
  diffInDecades(date?: DateInput, absolute?: boolean): number;
  /** Signed: positive when `date` is later. */
  diffInCenturies(date?: DateInput, absolute?: boolean): number;
  /** Signed: positive when `date` is later. */
  diffInMillennia(date?: DateInput, absolute?: boolean): number;
  isSunday(): boolean;
  isMonday(): boolean;
  isTuesday(): boolean;
  isWednesday(): boolean;
  isThursday(): boolean;
  isFriday(): boolean;
  isSaturday(): boolean;
  year(): number;
  year(value: number): this;
  month(): number;
  month(value: number): this;
  day(): number;
  day(value: number): this;
  hour(): number;
  hour(value: number): this;
  minute(): number;
  minute(value: number): this;
  second(): number;
  second(value: number): this;
  equalTo(date: DateInput): boolean;
  eq(date: DateInput): boolean;
  notEqualTo(date: DateInput): boolean;
  ne(date: DateInput): boolean;
  greaterThan(date: DateInput): boolean;
  gt(date: DateInput): boolean;
  isAfter(date: DateInput): boolean;
  greaterThanOrEqualTo(date: DateInput): boolean;
  gte(date: DateInput): boolean;
  lessThan(date: DateInput): boolean;
  lt(date: DateInput): boolean;
  isBefore(date: DateInput): boolean;
  lessThanOrEqualTo(date: DateInput): boolean;
  lte(date: DateInput): boolean;
}
