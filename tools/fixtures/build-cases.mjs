#!/usr/bin/env node
/**
 * Builds fixture *inputs* (tests/fixtures/cases/*.json). Expected values are never written here:
 * they are produced by running these inputs through PHP Carbon (tools/fixtures/generate.php).
 *
 * Usage: node tools/fixtures/build-cases.mjs && npm run fixtures
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'tests/fixtures/cases');
mkdirSync(OUT, { recursive: true });

const TEST_NOW = '2026-06-15 10:20:30.123456';
const ZONES = ['UTC', 'Asia/Karachi', 'Europe/London', 'America/New_York', 'Australia/Sydney'];
const files = {};
function area(name, defaults = {}) {
  files[name] = { defaults: { class: 'CarbonImmutable', defaultTz: 'UTC', testNow: TEST_NOW, ...defaults }, cases: [] };
  let n = 0;
  return (c) => files[name].cases.push({ id: `${name}-${String(++n).padStart(4, '0')}`, ...c });
}

// ---------------------------------------------------------------- arithmetic
{
  const add = area('arithmetic');
  const dates = ['2024-01-31 12:00:00', '2024-02-29 00:00:00', '2023-01-31 23:59:59.999999', '2024-03-31 08:30:00', '2025-12-31 23:00:00', '2024-08-31 10:00:00', '0001-01-01 00:00:00', '9999-12-31 00:00:00'];
  const units = ['Year', 'Years', 'Quarter', 'Quarters', 'Month', 'Months', 'Week', 'Weeks', 'Day', 'Days', 'Hour', 'Hours', 'Minute', 'Minutes', 'Second', 'Seconds', 'Millisecond', 'Milliseconds', 'Microsecond', 'Microseconds', 'Decade', 'Decades', 'Century', 'Centuries', 'Millennium', 'Millennia', 'Weekday', 'Weekdays'];
  for (const date of dates) {
    for (const u of units) {
      for (const v of u.endsWith('s') || u.endsWith('ia') ? [2, -3, 13, 1.5, -2.5, 0] : [undefined]) {
        for (const op of ['add', 'sub']) {
          add({ date: [date, 'UTC'], call: v === undefined ? [`${op}${u}`] : [`${op}${u}`, v] });
        }
      }
    }
    for (const u of ['Month', 'Months', 'Year', 'Years', 'Quarter', 'Quarters', 'Decade', 'Century', 'Millennium']) {
      for (const suffix of ['NoOverflow', 'WithOverflow', 'WithoutOverflow', 'WithNoOverflow']) {
        add({ date: [date, 'UTC'], call: [`add${u}${suffix}`, u.endsWith('s') ? 25 : 1] });
        add({ date: [date, 'UTC'], call: [`sub${u}${suffix}`, u.endsWith('s') ? 13 : 1] });
      }
    }
    for (const u of ['Hours', 'Minutes', 'Seconds', 'Days', 'Weeks', 'Months', 'Years', 'Microseconds', 'Milliseconds']) {
      add({ date: [date, 'America/New_York'], call: [`addUTC${u}`, 7] });
      add({ date: [date, 'America/New_York'], call: [`subUTC${u}`, 1.5] });
    }
  }
  for (const [s, monthOverflow, yearOverflow] of [['2024-01-31 12:00:00', false, false], ['2024-02-29 12:00:00', true, false], ['2024-02-29 12:00:00', false, true]]) {
    for (const call of [['addMonth'], ['addMonths', 13], ['subMonth'], ['addYear'], ['addYears', 4], ['subYears', 1], ['addQuarter']]) {
      add({ date: [s, 'UTC'], settings: { monthOverflow, yearOverflow }, call });
    }
  }
  for (const anchor of [15, 31]) add({ date: ['2024-01-31 12:00:00', 'UTC'], call: ['addMonths', 1, anchor] });
  // DST
  for (const tz of ['America/New_York', 'Europe/London', 'Australia/Sydney', 'Asia/Karachi']) {
    for (const date of ['2026-03-07 12:00:00', '2026-03-08 01:30:00', '2026-03-28 23:30:00', '2026-10-31 12:00:00', '2026-11-01 00:30:00', '2026-04-04 12:00:00']) {
      for (const call of [['addDay'], ['addDays', 2], ['addHours', 24], ['addHour'], ['subHours', 3], ['addMinutes', 90], ['addWeek'], ['addMonth'], ['subDay']]) {
        add({ date: [date, tz], call });
      }
    }
  }
  // generic add/sub forms
  for (const call of [['add', 'day', 3], ['add', 3, 'days'], ['add', '2 days 3 hours'], ['add', 'P1Y2M3DT4H5M6S'], ['sub', 'hour', 2], ['sub', '1 week'], ['subtract', 'month', 1], ['addUnit', 'month', 1], ['subUnit', 'quarter', 2], ['addUnit', 'weekday', 3], ['addUTCUnit', 'hour', 26], ['subUTCUnit', 'day', 1], ['plus', 1, 2, 0, 3], ['minus', 0, 1, 1, 1, 1, 1, 1, 500]]) {
    add({ date: ['2024-01-31 12:00:00', 'America/New_York'], call });
  }
  for (const start of ['2026-06-12 15:00:00', '2026-06-13 15:00:00', '2026-06-14 15:00:00', '2026-06-15 15:00:00']) {
    for (const v of [-6, -5, -1, 0, 1, 2, 5, 6, 11]) add({ date: [start, 'UTC'], call: ['addWeekdays', v] });
  }
  add({ date: ['2024-01-31 12:00:00', 'UTC'], call: ['addUnit', 'fortnight', 1] });
}

// ---------------------------------------------------------------- parse
{
  const p = area('parse');
  const strings = [
    'now', 'today', 'tomorrow', 'yesterday', 'midnight', 'noon', 'today noon', 'tomorrow 13:00',
    '2026-01-15', '2026-01-15 10:20', '2026-01-15 10:20:30', '2026-01-15 10:20:30.5', '2026-01-15T10:20:30Z',
    '2026-01-15T10:20:30.123456+05:00', '2026-01-15T10:20:30-0330', '2026-01-15 10:20:30 Asia/Karachi', '2026-01-15 10:20:30 EST',
    '2026-01-15 10:20 UTC', '2026/01/15', '01/15/2026', '15-01-2026', '15.01.2026', '15.01.26', '20260115', '20260115T102030',
    'January 15 2026', 'Jan 15, 2026', '15 January 2026', '15th January 2026', 'January 2026', '2026 January', 'Jan-15-2026',
    '2026-W03', '2026-W03-4', '2026.015', '10:20', '10:20:30', '10am', '10:30 pm', '12am', '12pm', 'T10:20', '1020', '102030',
    '@1700000000', '@1700000000.5', '@-1', '+1 day', '-2 days', '+1 week 2 days', '3 days ago', '+1 month', '-1 year', '+90 minutes',
    'next monday', 'last friday', 'this sunday', 'monday', 'friday next week', 'next week', 'last week', 'this week',
    'first day of next month', 'last day of this month', 'last day of previous month', 'first day of january 2027',
    'first monday of next month', 'last sunday of march 2026', 'second tuesday of 2026-02', 'next month', 'last year',
    '+3 weekdays', '-3 weekdays', '+0 weekday', 'saturday this week', 'sunday last week', 'tomorrow noon', 'yesterday midnight',
    'back of 7pm', 'front of 7am', 'next year', '+1 fortnight', '1 hour ago', '2026-01-15 +1 day', 'last day of feb 2024',
    'Sat, 13 Jun 2026 10:00:00 +0200', 'Saturday, 13-Jun-26 10:00:00 UTC', '13/Jun/2026:10:00:00 +0200', '2026:06:13 10:00:00',
    '2026-06-13T10:00:00.000Z', 'not a date', '2026-13-45', '2026-02-30', '25:00', 'tomorrow tomorrow', '', '   ', '2026-01-15 garbage',
  ];
  for (const s of strings) {
    p({ date: [s, null], call: ['format', 'Y-m-d H:i:s.u e'] });
    p({ date: [s, 'America/New_York'], call: ['format', 'Y-m-d H:i:s.u e'] });
  }
  for (const s of ['+1 day', 'next monday', 'last day of next month', 'noon', '2026-03-01', '+2 weeks 3 days', 'first monday of january', '10:00', 'midnight', '@0', 'sunday', 'tomorrow']) {
    p({ date: ['2026-01-31 15:45:10.250000', 'Europe/London'], call: ['modify', s] });
  }
  for (const s of ['next 5pm', 'previous 10am', 'next 14h', 'after tomorrow', 'before yesterday', 'tomorrow at 10:00', 'just now']) {
    p({ date: ['2026-01-31 15:45:10.250000', 'UTC'], call: ['change', s] });
  }
}

// ---------------------------------------------------------------- creation / fromFormat
{
  const c = area('creation');
  for (const args of [[2026, 6, 15, 10, 20, 30], [2026, 2, 30], [2026, 13, 1], [2026, 0, 0], [2024, 2, 29, 24, 60, 60], [-5, 1, 1], [12000, 1, 1], [2026, 6, 15, 10, 20, 30, 'Asia/Karachi'], [null, null, null, 0, 0, 0], [2026], [2026, 6, 15, 10, 20, 30.5]]) {
    c({ static: ['create', ...args] });
  }
  for (const args of [[2026, 6, 15], [2021, 2, 30], [2026, 6, 15, 23, 59, 59], [2026, 6, 15, 24], [0, 1, 1], [2026, 6, 15, 10, 61]]) c({ static: ['createSafe', ...args] });
  c({ static: ['createFromDate', 2026, 2, 3] });
  c({ static: ['createFromDate', 2026, 2, 3, 'Asia/Karachi'] });
  c({ static: ['createMidnightDate', 2026, 2, 3] });
  c({ static: ['createFromTime', 10, 20, 30] });
  c({ static: ['createFromTimeString', '10:20:30'] });
  c({ static: ['createFromTimeString', '14:00', 'Europe/London'] });
  for (const ts of [0, 1700000000, -1, 1700000000.123456, '1700000000.5', 1.5e9]) {
    c({ static: ['createFromTimestamp', ts] });
    c({ static: ['createFromTimestamp', ts, 'Asia/Karachi'] });
    c({ static: ['createFromTimestampUTC', ts] });
  }
  for (const ms of [0, 1700000000123, -1500, 1700000000123.456]) {
    c({ static: ['createFromTimestampMs', ms] });
    c({ static: ['createFromTimestampMsUTC', ms] });
  }
  const formats = [
    ['Y-m-d', '2021-02-30'], ['Y-m-d', '2026-06-15'], ['Y-m-d H:i:s', '2026-06-15 10:20:30'], ['!Y-m-d', '2026-06-15'], ['Y-m-d|', '2026-06-15'],
    ['d/m/Y H:i', '15/06/2026 10:20'], ['D, d M Y H:i:s O', 'Mon, 15 Jun 2026 10:20:30 +0200'], ['U', '1700000000'], ['U.u', '1700000000.123456'],
    ['Y-m-d\\TH:i:sP', '2026-06-15T10:20:30+05:00'], ['Y-m-d H:i:s e', '2026-06-15 10:20:30 Asia/Karachi'], ['Y-m-d H:i:s T', '2026-06-15 10:20:30 EST'],
    ['j-n-y', '5-6-26'], ['g:i a', '3:05 pm'], ['h:i A', '12:00 AM'], ['a h:i', 'pm 03:05'], ['Y-m-d G:i:s.u', '2026-06-15 7:05:09.5'], ['Y-m-d H:i:s.v', '2026-06-15 07:05:09.12'],
    ['Y-z', '2026-45'], ['Y M d', '2026 June 15'], ['Y F d', '2026 Jun 15'], ['Y-m-d+', '2026-06-15 trailing'], ['Y-m-d', '2026-06-15 trailing'],
    ['Y-m-d', '2026/06/15'], ['Y#m#d', '2026/06/15'], ['Y-m-d ?', '2026-06-15 x'], ['Y-m-d *', '2026-06-15 abc'], ['\\Y\\e\\a\\r Y', 'Year 2026'],
    ['Y-m-d H:i', '2026-06-15 10'], ['H:i', '25:61'], ['Y-m-d', ''], ['c', '2026-06-15T10:20:30+00:00'], ['Y-m-d H:i:s', '2026-02-29 00:00:00'],
    ['D Y-m-d', 'Mon 2026-06-17'], ['l Y-m-d', 'Friday 2026-06-15'],
  ];
  for (const [f, v] of formats) {
    c({ static: ['createFromFormat', f, v] });
    c({ static: ['createFromFormat', f, v, 'America/New_York'] });
  }
  for (const [f, v] of [['Y-m-d', '2026-02-30'], ['Y-m-d', 'nope'], ['Y-m-d+', '2026-06-15 x']]) c({ static: ['canBeCreatedFromFormat', v, f] });
  for (const s of ['2026-06-15 10:20:30', 'next monday', '@1700000000']) c({ static: ['parse', s, 'Asia/Karachi'] });
  c({ static: ['now'] });
  c({ static: ['now', 'Asia/Karachi'] });
  c({ static: ['today', 'America/New_York'] });
  c({ static: ['tomorrow'] });
  c({ static: ['yesterday', 'Europe/London'] });
  c({ static: ['make', '2026-06-15'] });
  c({ static: ['make', ''] });
  c({ static: ['make', null] });
}

// ---------------------------------------------------------------- boundaries / rounding / calendar
{
  const b = area('boundaries');
  const dates = ['2026-06-17 10:20:30.123456', '2024-02-29 23:59:59.999999', '2026-01-01 00:00:00', '2001-12-31 12:00:00', '2100-03-15 18:45:00', '1999-07-04 06:07:08.090807'];
  const units = ['Day', 'Week', 'Month', 'Quarter', 'Year', 'Decade', 'Century', 'Millennium', 'Hour', 'Minute', 'Second', 'Millisecond'];
  for (const date of dates) {
    for (const tz of ['UTC', 'America/New_York']) {
      for (const u of units) {
        b({ date: [date, tz], call: [`startOf${u}`] });
        b({ date: [date, tz], call: [`endOf${u}`] });
        b({ date: [date, tz], call: [`isStartOf${u}`] });
        b({ date: [date, tz], call: [`isEndOf${u}`] });
      }
      b({ date: [date, tz], call: ['startOfWeek', 0] });
      b({ date: [date, tz], call: ['endOfWeek', 6] });
      b({ date: [date, tz], call: ['startOf', 'month'] });
      b({ date: [date, tz], call: ['endOf', 'quarter'] });
    }
    for (const call of [['round'], ['floor'], ['ceil'], ['round', '15 minutes'], ['floor', 'hour'], ['ceil', '2 days'], ['roundHour'], ['floorMonth'], ['ceilYear'], ['roundMinute', 5], ['floorSecond', 10], ['ceilQuarter'], ['roundDecade'], ['roundWeek'], ['floorWeek'], ['ceilWeek'], ['roundMillisecond'], ['ceilMicrosecond', 500], ['roundUnit', 'day', 2], ['floorUnit', 'week']]) {
      b({ date: [date, 'UTC'], call });
    }
    for (const call of [['next'], ['previous'], ['next', 1], ['previous', 'friday'], ['nextWeekday'], ['previousWeekday'], ['nextWeekendDay'], ['previousWeekendDay'], ['firstOfMonth'], ['lastOfMonth'], ['firstOfMonth', 1], ['lastOfMonth', 5], ['nthOfMonth', 2, 3], ['nthOfMonth', 5, 0], ['firstOfQuarter'], ['lastOfQuarter', 2], ['nthOfQuarter', 3, 1], ['firstOfYear'], ['lastOfYear', 0], ['nthOfYear', 10, 4], ['midDay'], ['average', { $date: '2026-01-01 00:00:00', tz: 'UTC' }]]) {
      b({ date: [date, 'UTC'], call });
    }
  }
}

// ---------------------------------------------------------------- comparison / predicates
{
  const c = area('comparison');
  const base = '2026-06-15 10:20:30.123456';
  const others = [base, '2026-06-15 10:20:30.123457', '2026-06-15 15:20:30.123456', '2026-06-14 23:59:59', '2027-01-01 00:00:00', '2026-06-15 06:20:30.123456'];
  for (const o of others) {
    for (const m of ['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'isSameDay', 'isSameMonth', 'isSameYear', 'isSameWeek', 'isSameQuarter', 'isSameHour', 'isSameMinute', 'isSameSecond', 'isSameMicro', 'isSameDecade', 'isSameCentury']) {
      c({ date: [base, 'UTC'], call: [m, { $date: o, tz: 'America/New_York' }] });
    }
    c({ date: [base, 'UTC'], call: ['between', { $date: '2026-01-01', tz: 'UTC' }, { $date: o, tz: 'UTC' }] });
    c({ date: [base, 'UTC'], call: ['between', { $date: o, tz: 'UTC' }, { $date: base, tz: 'UTC' }, false] });
    c({ date: [base, 'UTC'], call: ['isSameAs', 'Y-m', { $date: o, tz: 'UTC' }] });
    c({ date: [base, 'UTC'], call: ['min', { $date: o, tz: 'UTC' }] });
    c({ date: [base, 'UTC'], call: ['max', { $date: o, tz: 'UTC' }] });
  }
  const preds = ['isToday', 'isTomorrow', 'isYesterday', 'isFuture', 'isPast', 'isNowOrFuture', 'isNowOrPast', 'isWeekday', 'isWeekend', 'isLeapYear', 'isLongYear', 'isLongIsoYear', 'isLastOfMonth', 'isMidnight', 'isMidday', 'isStartOfDay', 'isEndOfDay', 'isCurrentYear', 'isCurrentMonth', 'isCurrentWeek', 'isCurrentDay', 'isCurrentHour', 'isNextYear', 'isLastYear', 'isNextMonth', 'isLastMonth', 'isNextWeek', 'isLastWeek', 'isNextDay', 'isLastDay', 'isMonday', 'isSaturday', 'isSunday', 'isBirthday', 'isUtc', 'isLocal', 'isDST', 'isValid'];
  for (const d of ['2026-06-15 10:20:30', '2026-06-16 00:00:00', '2026-06-14 23:59:59.999999', '2026-06-13 12:00:00', '2024-12-31 00:00:00', '2020-06-15 00:00:00', '2026-07-15 10:00:00', '2025-06-15 10:00:00', '2015-12-31 12:00:00']) {
    for (const m of preds) c({ date: [d, 'UTC'], call: [m] });
    for (const t of ['2026', 'June', 'Jun', '2026-06', '06-15', 'Monday', 'Saturday', '10:20', '10h', '10:20:30', 'June 15', '2026-06-15']) c({ date: [d, 'UTC'], call: ['is', t] });
  }
  for (const d of ['2026-06-15 10:20:30', '2026-01-15 10:20:30']) {
    for (const tz of ZONES) {
      c({ date: [d, tz], call: ['isDST'] });
      c({ date: [d, tz], call: ['isUtc'] });
    }
  }
}

// ---------------------------------------------------------------- difference
{
  const d = area('difference');
  const pairs = [
    ['2024-01-01 00:00:00', '2024-02-15 00:00:00'], ['2024-01-31 00:00:00', '2024-03-01 00:00:00'], ['2024-02-29 00:00:00', '2025-02-28 00:00:00'],
    ['2024-02-29 00:00:00', '2028-02-29 00:00:00'], ['2026-06-15 10:00:00', '2026-06-15 09:30:00'], ['2026-03-07 12:00:00', '2026-03-09 12:00:00'],
    ['2026-01-01 00:00:00', '2025-12-25 00:00:00'], ['2000-01-01 00:00:00', '2026-06-15 10:20:30.5'], ['2026-06-15 23:59:59.999999', '2026-06-16 00:00:00'],
    ['2026-10-31 12:00:00', '2026-11-02 12:00:00'], ['2026-05-31 10:00:00', '2026-06-30 09:00:00'], ['2026-06-15 10:00:00', '2026-06-15 10:00:00'],
  ];
  const methods = ['diffInYears', 'diffInQuarters', 'diffInMonths', 'diffInWeeks', 'diffInDays', 'diffInHours', 'diffInMinutes', 'diffInSeconds', 'diffInMilliseconds', 'diffInMicroseconds', 'diffInUTCYears', 'diffInUTCMonths', 'diffInUTCDays', 'diffInUTCHours'];
  for (const [a, b] of pairs) {
    for (const tz of ['UTC', 'America/New_York']) {
      for (const m of methods) {
        d({ date: [a, tz], call: [m, { $date: b, tz }] });
        d({ date: [a, tz], call: [m, { $date: b, tz }, true] });
      }
      d({ date: [a, tz], call: ['diffInDays', { $date: b, tz: 'Asia/Karachi' }] });
      d({ date: [a, tz], call: ['diffInMonths', { $date: b, tz: 'Asia/Karachi' }] });
      d({ date: [a, tz], call: ['diffInUnit', 'week', { $date: b, tz }] });
    }
  }
  for (const a of ['2026-06-15 10:20:30', '2026-01-01 00:00:00']) {
    d({ date: [a, 'UTC'], call: ['diffInDays'] });
    d({ date: [a, 'UTC'], call: ['diffInHours', '2026-06-15 00:00:00'] });
    d({ date: [a, 'UTC'], call: ['secondsSinceMidnight'] });
    d({ date: [a, 'UTC'], call: ['secondsUntilEndOfDay'] });
  }
}

// ---------------------------------------------------------------- format / getters / week / timezone
{
  const f = area('format');
  const dates = [['2026-06-15 10:20:30.123456', 'UTC'], ['2024-02-29 00:05:09.000007', 'America/New_York'], ['2026-01-04 23:59:59', 'Asia/Karachi'], ['0099-03-01 12:00:00', 'UTC'], ['2026-12-31 13:00:00', 'Europe/London'], ['2026-07-01 12:00:00', '+05:30']];
  const fmt = 'd D j l N S w z W F m M n t L o X x Y y a A B g G h H i s u v e I O P p Z c r U \\Y\\-\\m';
  for (const [s, tz] of dates) {
    f({ date: [s, tz], call: ['format', fmt] });
    for (const m of ['toDateString', 'toFormattedDateString', 'toFormattedDayDateString', 'toTimeString', 'toDateTimeString', 'toDateTimeLocalString', 'toDayDateTimeString', 'toAtomString', 'toCookieString', 'toIso8601String', 'toIso8601ZuluString', 'toRfc822String', 'toRfc850String', 'toRfc1036String', 'toRfc1123String', 'toRfc2822String', 'toRfc3339String', 'toRssString', 'toW3cString', 'toRfc7231String', 'toISOString', 'toJSON', '__toString', 'getTimestamp', 'getTimestampMs', 'getPreciseTimestamp', 'unix', 'getOffset', 'getOffsetString', 'valueOf']) {
      f({ date: [s, tz], call: [m] });
    }
    f({ date: [s, tz], call: ['toTimeString', 'millisecond'] });
    f({ date: [s, tz], call: ['toDateTimeString', 'microsecond'] });
    f({ date: [s, tz], call: ['toRfc3339String', true] });
    f({ date: [s, tz], call: ['toISOString', true] });
    f({ date: [s, tz], call: ['getPreciseTimestamp', 3] });
  }
  const g = area('getters');
  const props = ['year', 'month', 'day', 'hour', 'minute', 'second', 'micro', 'milli', 'dayOfWeek', 'dayOfWeekIso', 'dayOfYear', 'weekOfYear', 'daysInMonth', 'daysInYear', 'quarter', 'decade', 'century', 'millennium', 'timestamp', 'offset', 'offsetMinutes', 'offsetHours', 'dst', 'utc', 'timezoneName', 'weekOfMonth', 'weekNumberInMonth', 'week', 'isoWeek', 'weekYear', 'isoWeekYear', 'weeksInYear', 'isoWeeksInYear', 'yearIso', 'noZeroHour', 'latinMeridiem', 'englishDayOfWeek', 'shortEnglishMonth', 'firstWeekDay', 'lastWeekDay',
    'dayOfQuarter', 'dayOfMonth', 'hourOfDay', 'minuteOfHour', 'secondOfMinute', 'millisecondOfSecond', 'microsecondOfSecond', 'weekOfQuarter', 'monthOfQuarter', 'monthOfYear', 'quarterOfYear', 'yearOfDecade', 'yearOfCentury', 'dayOfDecade', 'hourOfWeek', 'minuteOfDay', 'secondOfDay', 'daysInQuarter', 'daysInWeek', 'hoursInDay', 'weeksInMonth', 'monthsInYear', 'quartersInYear', 'minutesInHour', 'secondsInDay', 'hoursInMonth', 'weeksInQuarter', 'dayOfMillennium', 'monthOfDecade', 'quartersInDecade', 'yearsInCentury'];
  for (const [s, tz] of [['2026-06-15 10:20:30.123456', 'UTC'], ['2024-12-30 23:59:59', 'America/New_York'], ['2021-01-03 00:00:00', 'UTC'], ['2026-03-29 01:30:00', 'Europe/London'], ['1900-01-01 00:00:00', 'UTC']]) {
    for (const p of props) g({ date: [s, tz], call: ['get', p] });
    for (const [k, v] of [['year', 2030], ['month', 2], ['day', 31], ['hour', 25], ['minute', -5], ['second', 75], ['micro', 1500000], ['milli', 999], ['dayOfYear', 40], ['dayOfWeek', 0], ['timestamp', 1700000000], ['week', 10], ['isoWeek', 53], ['weekYear', 2031], ['isoWeekYear', 2020], ['dayOfQuarter', 10], ['hourOfDay', 3], ['monthOfYear', 12]]) {
      g({ date: [s, tz], call: ['set', k, v] });
    }
    for (const call of [['setDate', 2026, 2, 31], ['setTime', 25, 0], ['setDateTime', 2026, 1, 1, 0, 0, 0, 1], ['setISODate', 2026, 1], ['setISODate', 2026, 53, 7], ['setTimeFromTimeString', '14'], ['setTimeFromTimeString', '14:30:15'], ['setTimestamp', 1700000000.5], ['setMicrosecond', 42], ['weekday', 1], ['isoWeekday', 7], ['setDaysFromStartOfWeek', 3], ['getDaysFromStartOfWeek'], ['setYear', 2023], ['setMonth', 14], ['setDay', 0], ['setUnit', 'month', 2], ['setTimezone', 'Asia/Karachi'], ['shiftTimezone', 'Asia/Karachi'], ['utc'], ['tz'], ['tz', 'Europe/London'], ['utcOffset'], ['utcOffset', 330], ['setTimezone', '+0530'], ['setTimezone', 5], ['setTimezone', 'EST'], ['setTimezone', 'utc'], ['setTimezone', 'asia/karachi'], ['setUnitNoOverflow', 'day', 40, 'month'], ['addUnitNoOverflow', 'month', 13, 'year']]) {
      g({ date: [s, tz], call });
    }
  }
}

for (const [name, spec] of Object.entries(files)) {
  writeFileSync(join(OUT, `${name}.json`), JSON.stringify(spec, null, 1) + '\n');
  console.log(`${name.padEnd(14)} ${spec.cases.length} cases`);
}
