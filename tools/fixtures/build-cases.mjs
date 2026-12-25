#!/usr/bin/env node
/**
 * Builds fixture *inputs* (tests/fixtures/cases/*.json). Expected values are never written here:
 * they are produced by running these inputs through PHP Carbon (tools/fixtures/generate.php).
 *
 * Usage: node tools/fixtures/build-cases.mjs && npm run fixtures
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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

// ---------------------------------------------------------------- parse corpus (M6, WP19): php.net "Supported Date and Time Formats"
{
  const pc = area('parse-corpus');
  const times = [
    '4 am', '4A.M.', '4 a.m.', '4:08 am', '4:08:37 am', '4:08:37.81412 pm', '12am', '12:00 am', '12 pm', '12:30 p.m.', '11pm',
    '04:08', '04.08', '0408', '04:08:37', '04.08.37', '040837', '04:08:37.81412', '04.08.37.81412', 't0408', 'T04:08:37', 'T040837',
    '24:00', '23:59:59', '23:59:60', '00:00', '4:08 GMT+2', '04:08 +05:30', '04:08:37 -0330', '04:08 CEST', '04:08 Europe/Amsterdam',
    'T04:08:37+0200', '04:08:37Z', '04:08 pst', '13:00 America/New_York', '4pm UTC', '04:08:37.5+01:00',
    't10', 'T4', 'T23', 't24', '2026-06-15T10', '2026-06-15 t10', '2026-06-15T10Z', '2026-06-15T10+05:00',
  ];
  const dates = [
    '12/22/78', '1/17/2006', '1/17', '2008-06-30', '08-06-30', '2008/06/30', '2008-6-30', '78-12-22', '1978-12-22', '30-6-2008',
    '22.12.1978', '30.6.08', '30-June 2008', '22DEC78', '22 dec 1978', '30 June 2008', '1 jul', '17th Jan', 'June 2008', 'Jun 2008',
    '2008 June', 'June 30th, 2008', 'Jun 30, 2008', 'June-30-2008', 'Dec 22 78', '1978-Dec-22', 'December 22, 1978', '22-Dec-1978',
    'Dec 22nd 1978', 'Dec. 22 1978', 'Sept 22', 'June', '2008', 'XII 22 1978', 'IV-3-2026', '20080701', '2008-6', '2008-W27', '2008W27',
    '2008-W27-3', '2008W273', '2008.197', '1 Jan 2000', 'Feb 29 2024', 'Feb 29 2023', '2026-02-30', '2026-04-31', '0001-01-01',
    '9999-12-31', '69-01-01', '70-01-01', '00-01-01', '1st January', '2nd feb', '3rd march 2026', '22nd', 'Saturday 13 June 2026',
    'Sat, 13 Jun 2026', 'sat 13 jun 26', '2026-06-13T', '13-Jun-2026', 'jUnE 13 2026', 'MAR 1 2026',
  ];
  const compound = [
    '20080701T22:38:07', '20080701t223807', '2008-07-01T22:35:17.02', '2008-07-01T22:35:17.03+08:00', '@1215282385', '@1215282385.4',
    '@-1215282385', '10/Oct/2000:13:55:36 -0700', '2008:08:07 18:11:31', '2008-08-07 18:11:31', '2008.197', '2008-7-1T9:3:37',
    '2008-07-01T22:35:17Z', '2008-07-01 22:35:17.123456 Asia/Karachi', 'Mon, 15 Aug 2005 15:52:01 +0000', 'Monday, 15-Aug-05 15:52:01 UTC',
    '2005-08-15T15:52:01+00:00', 'Mon, 15 Aug 05 15:52:01 +0000', 'Mon Aug 15 15:52:01 2005', 'Mon Aug 15 2005 15:52:01 GMT+0000',
    '2026-06-15T10:20:30.123456789Z', '2026-06-15 10:20:30,5', '2026-06-15T10:20:30.5-03:30',
  ];
  const relative = [
    'yesterday', 'midnight', 'today', 'now', 'noon', 'tomorrow', 'back of 7pm', 'back of 15', 'front of 7', 'front of 23',
    'first day of', 'last day of', 'first day of next month', 'last day of next month', 'first day of last year', 'last day of february',
    '+1 week', '+5 weeks', '12 days ago', '-1 day', '+1 week 2 days 4 hours 2 seconds', '-2 weeks 3 days', '+1 week -2 days',
    'next Thursday', 'last Monday', 'this friday', 'previous sunday', 'first sat of July 2008', 'third monday of next month',
    'last friday of this month', 'Monday next week', 'sunday this week', '+2 weekdays', '-5 weekdays', '+0 weekdays', 'saturday', 'sat',
    'Sat 3pm', 'next month', 'last year', 'this year', 'next week', 'previous week', 'eighth sunday', 'twelfth day', '+1 fortnight',
    '+1 forthnight', '+30 sec', '+30 secs', '+3 min', '+3 mins', '-90 minutes', '+2 hour', '+500 msec', '+500 ms', '+250 milliseconds',
    '+10 usec', '+10 µs', '+10 microseconds', '+1 month -1 day', '1 year ago', '2 years ago 3 months', 'tomorrow noon', 'yesterday 14:00',
    'midnight +1 hour', 'noon tomorrow', 'today 23:59:59', 'first monday of january', 'last day of', 'ago', '+1', 'next', 'week',
    'next weekday', 'last weekday', 'weekday', 'weekdays', 'a week ago', 'an hour ago',
  ];
  const invalid = ['2026-13-01', '2026-00-10', 'Feb 30 2026 25:00', '31/12/2026', 'blah', '10:60', '24:01', '1234567', '++1 day', '2026-06-15 10:20 PM 10', '@', 'next nothing'];
  const seen = new Set();
  const add = (s, tz = null) => {
    const key = `${s}|${tz}`;
    if (seen.has(key)) return;
    seen.add(key);
    pc({ date: [s, tz], call: ['format', 'Y-m-d H:i:s.u e'] });
  };
  for (const s of [...times, ...dates, ...compound, ...relative, ...invalid]) {
    add(s);
    add(s, 'America/New_York');
  }
  // date × time combinations (every date with a rotating subset of times)
  dates.forEach((d, i) => {
    for (let k = 0; k < 5; k++) {
      const t = times[(i * 5 + k) % times.length];
      add(`${d} ${t}`);
      if (k === 0) add(`${t} ${d}`);
    }
  });
  // date + relative and relative + time
  dates.forEach((d, i) => {
    add(`${d} ${relative[(i * 3) % relative.length]}`);
    add(`${relative[(i * 7) % relative.length]} ${d}`);
  });
  relative.forEach((r, i) => add(`${r} ${times[i % times.length]}`));
  // timezone suffixes on full timestamps
  for (const tz of ['UTC', 'Z', '+05:00', '-0330', 'PKT', 'EST', 'CEST', 'Asia/Karachi', 'America/Argentina/Buenos_Aires', 'GMT', 'gmt+1', 'UTC+05:30']) {
    add(`2026-06-15 10:20:30 ${tz}`);
    add(`2026-06-15 10:20:30 ${tz}`, 'Asia/Tokyo');
  }
  // the same set again from a different "now" (month end, leap year, DST day)
  for (const now of ['2024-02-29 23:59:59.999999', '2026-03-08 01:59:59', '2026-12-31 12:00:00']) {
    for (const s of [...relative.slice(0, 60), 'next month', 'last day of next month', 'first day of +1 month', '+1 month', '-1 month', 'tomorrow', 'noon', '02:30']) {
      const key = `${s}|now:${now}`;
      if (seen.has(key)) continue;
      seen.add(key);
      pc({ testNow: now, date: [s, 'America/New_York'], call: ['format', 'Y-m-d H:i:s.u e'] });
    }
  }
}

// ---------------------------------------------------------------- random parse combinations (M6): seeded, PHP is the oracle
{
  const pr = area('parse-random');
  let seed = 0x5eed2026;
  // exact 32-bit LCG (Math.imul): a float multiplication would lose precision and cycle
  const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
  const pick = (xs) => xs[rnd(xs.length)];
  const D = ['2026-06-15', '15 June 2026', 'June 15 2026', 'Jun 15', '15.06.2026', '6/15/2026', '2026/06/15', '20260615', 'Monday', 'mon', 'next monday',
    'first day of next month', 'last day of march', 'tomorrow', 'yesterday', 'today', 'noon', 'midnight', '2024-02-29', 'Feb 29', 'Dec 31 1999',
    '1999-12-31', '2026-W25', '2026-W25-1', '2026.166', 'saturday this week', 'third friday of may', 'last sunday of october', 'June', '2026'];
  const Tm = ['10:20', '10:20:30', '10:20:30.5', '10.20', '1020', '10am', '10 pm', '12:00am', '00:00', '23:59:59', 't1020', 'T10:20:30', 'noon', 'midnight', 'back of 10', 'front of 9'];
  const R = ['+1 day', '-2 days', '+1 week', '+3 hours', '-90 minutes', '+1 month', '-1 year', '+2 weekdays', '3 days ago', 'next week', 'last month',
    '+1 fortnight', '+45 seconds', '+500 ms', 'this week', 'next year', '+1 day +2 hours', '-1 week 2 days'];
  const Z = ['UTC', 'GMT', 'Z', '+02:00', '-0500', '+5', 'EST', 'PDT', 'CET', 'Asia/Karachi', 'America/Los_Angeles', 'Europe/London', 'GMT+1', 'GMT-03:30'];
  const shapes = [
    () => `${pick(D)} ${pick(Tm)}`, () => `${pick(Tm)} ${pick(D)}`, () => `${pick(D)} ${pick(R)}`, () => `${pick(R)} ${pick(D)}`,
    () => `${pick(D)} ${pick(Tm)} ${pick(Z)}`, () => `${pick(D)} ${pick(Tm)} ${pick(R)}`, () => `${pick(R)} ${pick(R)}`, () => `${pick(D)}, ${pick(Tm)}`,
    () => `${pick(D)}T${pick(['10:20', '10:20:30', '102030'])}${pick(['', 'Z', '+05:00', '-0330'])}`, () => `${pick(Tm)} ${pick(Z)} ${pick(R)}`,
  ];
  const nows = ['2026-06-15 10:20:30.123456', '2024-02-29 23:59:59', '2026-03-29 00:30:00', '2026-12-31 23:00:00'];
  const seen = new Set();
  for (let guard = 0; seen.size < 3000 && guard < 100000; guard++) {
    const s = pick(shapes)();
    const tz = pick([null, null, 'UTC', 'America/New_York', 'Asia/Karachi', 'Europe/London']);
    const now = pick(nows);
    const key = `${s}|${tz}|${now}`;
    if (seen.has(key)) continue;
    seen.add(key);
    pr({ testNow: now, date: [s, tz], call: ['format', 'Y-m-d H:i:s.u e'] });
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

// ---------------------------------------------------------------- interval (M3)
{
  const iv = area('interval');
  // diff()
  const pairs = [
    ['2023-01-31', '2023-02-28'], ['2023-01-31', '2023-03-01'], ['2024-01-31', '2024-03-01'], ['2023-03-31', '2023-04-30'], ['2023-05-31', '2023-03-01'],
    ['2023-03-01', '2023-01-31'], ['2023-12-31 23:00', '2024-01-01 01:30'], ['2024-02-29', '2025-02-28'], ['2023-01-15 10:00', '2023-03-10 09:00'],
    ['2026-03-07 12:00', '2026-03-08 12:00'], ['2026-03-08 01:30', '2026-03-08 03:30'], ['2026-10-31 12:00', '2026-11-01 12:00'], ['2026-03-07 23:00', '2026-03-08 03:00'],
    ['2026-11-01 00:30', '2026-11-02 00:15'], ['2026-03-06 03:30', '2026-03-08 03:00'], ['2000-01-01 00:00:00.5', '2026-06-15 10:20:30.25'], ['2026-06-15 10:20:30.75', '2026-06-15 10:20:30.25'],
    ['2026-03-29 00:30', '2026-03-29 03:30'], ['2026-10-25 00:30', '2026-10-25 02:30'], ['2026-04-05 01:00', '2026-04-05 04:00'], ['2026-10-04 01:00', '2026-10-04 04:00'],
  ];
  for (const [a, b] of pairs) {
    for (const tz of ['UTC', 'America/New_York', 'Europe/London', 'Australia/Sydney']) {
      iv({ date: [a, tz], call: ['diff', { $date: b, tz }] });
      iv({ date: [b, tz], call: ['diff', { $date: a, tz }] });
      iv({ date: [a, tz], call: ['diff', { $date: b, tz }, true] });
    }
    iv({ date: [a, 'UTC'], call: ['diff', { $date: b, tz: 'Asia/Karachi' }] });
    iv({ date: [a, 'America/New_York'], chain: [['diff', { $date: b, tz: 'America/New_York' }], ['format', '%R %y %Y %m %M %d %D %a %h %H %i %I %s %S %f %F %r %%']] });
    iv({ date: [a, 'UTC'], chain: [['diff', { $date: b, tz: 'UTC' }], ['get', 'totalDays']] });
    iv({ date: [a, 'UTC'], chain: [['diff', { $date: b, tz: 'UTC' }, false, ['y', 'm']], ['spec']] });
  }
  // constructors
  for (const args of [[1, 2, 3, 4, 5, 6, 7, 8], [0], [1.5], [0, 0, 1.5], [0, 0, 0, 2.25], [-1, 2], [0, -3], [0, 0, 0, -10, 5], [null, null, null, null, 25], [0, 0, 0, 0, 0, 0, 0, 1500000], [0, 0, 0, 0, 0, 0, 90.5]]) {
    iv({ class: 'CarbonInterval', static: ['create', ...args] });
  }
  for (const spec of ['P1Y2M3DT4H5M6S', 'PT36H', 'P2W', 'P1W3D', 'PT0S', 'P1.5Y', 'PT1.5S', 'PT1.123456S', '-P1D', 'P-1D', 'PT90M']) iv({ class: 'CarbonInterval', static: ['create', spec] });
  for (const s2 of ['1 day', '2 hours 30 minutes', '1.5 days', '3w 2d', '1y 2mo 3w 4d 5h 6m 7s 8ms 9µs', '1 decade', '2 centuries', '1 quarter', '0.5 hour', '-2 days 3 hours', '1 millennium']) {
    iv({ class: 'CarbonInterval', static: ['fromString', s2] });
    iv({ class: 'CarbonInterval', static: ['make', s2] });
  }
  for (const m of ['P1D', 'day', 'days', '3 days', 'PT5M', 'week', 'next monday', '+1 week 2 days']) iv({ class: 'CarbonInterval', static: ['make', m] });
  for (const s2 of ['3 days 4 hours', '+1 week', '1 year, 2 months and 3 days', '2 weeks ago', '-5 minutes']) iv({ class: 'CarbonInterval', static: ['createFromDateString', s2] });
  for (const [f, v] of [['H:i:s', '12:34:56'], ['y-m-d', '1-2-3'], ['d \\d\\a\\y\\s', '5 days'], ['H:i:s.u', '01:02:03.5'], ['H:i:s.v', '01:02:03.25'], ['W', '3'], ['h:i', '1:']]) iv({ class: 'CarbonInterval', static: ['createFromFormat', f, v] });
  for (const u of ['years', 'year', 'months', 'weeks', 'week', 'days', 'day', 'dayz', 'hours', 'minutes', 'seconds', 'milliseconds', 'microseconds', 'daysExcludeWeeks', 'dayzExcludeWeeks']) {
    iv({ class: 'CarbonInterval', static: [u, 3] });
    iv({ class: 'CarbonInterval', static: [u] });
  }
  // operations on intervals
  const R = (spec) => ['make', spec];
  const ops = [
    ['add', '2 days'], ['add', 3, 'hours'], ['add', { $interval: 'PT30M' }], ['sub', '1 day'], ['sub', 2, 'days'], ['addHours', 30], ['subMinutes', 90], ['addDays', -10],
    ['times', 3], ['times', 1.5], ['times', -2], ['multiply', 1.5], ['multiply', 2.75], ['divide', 2], ['divide', 3], ['shares', 4],
    ['cascade'], ['invert'], ['abs', true], ['spec'], ['spec', true], ['spec', false, true], ['toArray'], ['getNonZeroValues'], ['getValuesSequence'], ['isEmpty'], ['hasNegativeValues'], ['hasPositiveValues'],
    ['get', 'totalHours'], ['get', 'totalDays'], ['get', 'totalWeeks'], ['get', 'totalMonths'], ['get', 'totalYears'], ['get', 'totalSeconds'], ['get', 'totalMicroseconds'], ['get', 'weeks'], ['get', 'dayz'], ['get', 'daysExcludeWeeks'], ['get', 'milliseconds'], ['get', 'microExcludeMilli'],
    ['total', 'minutes'], ['format', '%d days %h hours %i min'], ['roundHour'], ['floorDay'], ['ceilMinute', 15], ['round', '1 day'], ['floor', 'hour'], ['ceil', '30 minutes'], ['roundUnit', 'week'],
    ['eq', { $interval: 'P1DT12H' }], ['gt', { $interval: 'P1D' }], ['lt', { $interval: 'PT1H' }], ['compare', { $interval: 'P1D' }], ['between', { $interval: 'PT1H' }, { $interval: 'P3D' }], ['weeksAndDays', 2, 3],
    ['set', 'hours', 10], ['set', { years: 1, months: 2 }], ['hours', 7], ['minutes', -5], ['addSeconds', 75], ['subMonths', 1], ['plus', 0, 0, 1, 2], ['minus', 0, 0, 0, 1, 1],
  ];
  for (const spec of ['P1DT12H', 'P1Y2M3DT4H5M6S', 'PT90M', 'P10D', 'PT36H', '-P2DT3H']) {
    for (const op of ops) iv({ class: 'CarbonInterval', receiver: R(spec), call: op });
  }
  iv({ class: 'CarbonInterval', receiver: ['make', '2 days'], chain: [['add', '-3 days'], ['spec', false, true]] });
  iv({ class: 'CarbonInterval', receiver: ['make', '1 hour'], chain: [['times', 0.5], ['cascade']] });
  iv({ class: 'CarbonInterval', receiver: ['create', 0, 0, 0, 0, 25, 70, 70], call: ['cascade'] });
  iv({ class: 'CarbonInterval', receiver: ['create', 0, 0, 0, 1, -3], call: ['cascade'] });
  // date + interval
  for (const date of ['2024-01-31 12:00:00', '2026-03-07 12:00:00', '2026-06-15 10:20:30.5']) {
    for (const ivArg of ['P1M', 'PT24H', 'P1D', 'P1Y2M3DT4H5M6S', '-P1D', 'PT1.5S']) {
      iv({ date: [date, 'America/New_York'], call: ['add', { $interval: ivArg }] });
      iv({ date: [date, 'America/New_York'], call: ['sub', { $interval: ivArg }] });
      iv({ date: [date, 'America/New_York'], call: ['add', { $interval: ivArg }, 3] });
    }
    for (const st of [['monthNoOverflow'], ['yearNoOverflow'], ['monthWithAnchorDay', 31], ['yearWithAnchorDay', 15]]) {
      iv({ date: [date, 'UTC'], call: ['add', { $intervalStatic: st }] });
      iv({ date: [date, 'UTC'], call: ['sub', { $intervalStatic: st }, 2] });
    }
  }
}

// ---------------------------------------------------------------- period (M3)
{
  const pd = area('period');
  const creates = [
    ['2026-01-01', '2026-01-10'], ['2026-01-01', '2026-01-10', '2 days'], ['2026-01-01', '3 days', '2026-01-20'], ['2026-01-10', '2026-01-01'],
    ['2026-01-01', 5], ['2026-01-01', 'P1W', '2026-02-15'], ['R4/2026-01-01T00:00:00Z/P1D'], ['2026-01-01/P1W/2026-02-01'], ['R3/2026-01-01T10:00:00+05:00/PT6H'],
    ['2026-03-07 12:00:00', 'PT12H', '2026-03-09 12:00:00'], ['2026-01-01', '2026-01-10', 1], ['2026-01-01', '2026-01-10', 8], ['2026-01-01', '2026-01-10', 9],
    ['2026-01-31', '1 month', '2026-06-30'], ['2026-01-01 22:00', 'PT90M', '2026-01-02 03:00'], ['2026-01-01', '1 day', 0],
  ];
  for (const cls of ['CarbonPeriod', 'CarbonPeriodImmutable']) {
    for (const c of creates) {
      pd({ class: cls, receiver: ['create', ...c], call: ['toArray'] });
      pd({ class: cls, receiver: ['create', ...c], call: ['count'] });
      pd({ class: cls, receiver: ['create', ...c], call: ['toIso8601String'] });
    }
    for (const c of creates.slice(0, 9)) {
      for (const call of [['first'], ['last'], ['getStartDate'], ['getEndDate'], ['getIncludedStartDate'], ['getIncludedEndDate'], ['calculateEnd'], ['getRecurrences'], ['getOptions'], ['isStartIncluded'], ['isEndExcluded'], ['contains', { $date: '2026-01-05', tz: 'UTC' }], ['startsBefore', { $date: '2026-01-02', tz: 'UTC' }], ['endsAfterOrAt', { $date: '2026-01-10', tz: 'UTC' }], ['isStarted'], ['isEnded'], ['isInProgress'], ['overlaps', '2026-01-05', '2026-01-20'], ['follows', '2025-12-20', '2025-12-31'], ['isConsecutiveWith', '2026-01-11', '2026-01-15'], ['eq', '2026-01-01', '2026-01-10'], ['spec']]) {
        pd({ class: cls, receiver: ['create', ...c], call });
      }
    }
    for (const chain of [
      [['every', '3 days'], ['toArray']], [['excludeStartDate'], ['toArray']], [['excludeEndDate'], ['toArray']], [['excludeStartDate'], ['excludeEndDate'], ['count']],
      [['filter', 'isWeekday'], ['toArray']], [['filter', 'isWeekend'], ['count']], [['setRecurrences', 3], ['toArray']], [['invert'], ['toArray']], [['setDateInterval', 'PT36H'], ['toArray']],
      [['days', 2], ['toArray']], [['hours', 12], ['count']], [['setEndDate', '2026-01-04'], ['toArray']], [['setStartDate', '2026-01-08'], ['toArray']], [['setTimezone', 'Asia/Karachi'], ['toArray']],
      [['shiftTimezone', 'Asia/Karachi'], ['toArray']], [['roundDay'], ['toArray']], [['until', '2026-01-03'], ['toArray']], [['since', '2026-01-07'], ['toArray']], [['times', 2], ['toArray']],
      [['skip', 3]], [['toggleOptions', 8], ['getOptions']], [['resetFilters'], ['count']], [['getDateInterval']],
    ]) {
      pd({ class: cls, receiver: ['create', '2026-01-01', '2026-01-10'], chain });
    }
    for (const [m, args] of [['monthly', ['2024-01-31', null, 4]], ['monthly', ['2024-01-31', null, 4, null, { $enum: 'OverflowMode::NoOverflow' }]], ['monthly', ['2024-01-31', null, 4, null, { $enum: 'OverflowMode::Overflow' }]], ['quarterly', ['2024-01-31', null, 5]], ['yearly', ['2024-02-29', null, 4]], ['yearly', ['2024-02-29', '2028-03-01']]]) {
      pd({ class: cls, receiver: [m, ...args], call: ['toArray'] });
    }
    pd({ class: cls, receiver: ['create', '2026-01-01'], call: ['toArray'] });
    pd({ class: cls, receiver: ['create', 'P1D', '2026-01-01'], call: ['first'] });
    pd({ class: cls, receiver: ['since', '2026-01-01'], chain: [['until', '2026-01-03'], ['toArray']] });
    pd({ class: cls, receiver: ['every', '2 days'], chain: [['since', '2026-01-01'], ['times', 3], ['toArray']] });
  }
  // date side
  for (const date of ['2026-01-01 10:00:00', '2026-03-07 12:00:00']) {
    for (const tz of ['UTC', 'America/New_York']) {
      for (const chain of [[['toPeriod', { $date: '2026-01-05', tz }], ['toArray']], [['toPeriod', 3], ['toArray']], [['toPeriod', { $date: '2026-04-01', tz }, 2, 'week'], ['toArray']], [['range', { $date: '2026-01-02', tz }, 6, 'hours'], ['toArray']],
        [['daysUntil', { $date: '2026-01-04', tz }], ['toArray']], [['hoursUntil', { $date: '2026-03-08 06:00', tz }, 3], ['toArray']], [['weeksUntil', { $date: '2026-03-01', tz }], ['count']], [['monthsUntil', { $date: '2026-12-01', tz }], ['count']]]) {
        pd({ date: [date, tz], chain });
      }
      for (const other of ['2026-01-20 09:00:00', '2025-12-20 11:00:00', '2026-01-01 10:00:00']) {
        pd({ date: [date, tz], call: ['diffInWeekdays', { $date: other, tz }] });
        pd({ date: [date, tz], call: ['diffInWeekendDays', { $date: other, tz }] });
        pd({ date: [date, tz], call: ['diffInWeekdays', { $date: other, tz }, true] });
      }
    }
  }
}

// ---------------------------------------------------------------- locale (M4)
{
  const lc = area('locale');
  const ALL = JSON.parse(readFileSync(join(ROOT, 'src/locales/index.json'), 'utf8')).locales;
  const base = '2026-06-15 14:05:09.123456';
  const d = (date, tz = 'UTC') => ({ $date: date, tz });
  // every shipped locale: a broad sweep
  for (const locale of ALL) {
    lc({ locale, date: [base, 'UTC'], call: ['isoFormat', 'LT|LTS|L|LL|LLL|LLLL|l|ll|lll|llll'] });
    lc({ locale, date: [base, 'UTC'], call: ['isoFormat', 'dddd|ddd|dd|MMMM|MMM|Do|DDDo|Mo|Wo|Qo|a|A|N|NNNN|y|yo'] });
    lc({ locale, date: ['2026-01-04 03:30:00', 'UTC'], call: ['isoFormat', 'dddd D MMMM|ddd D MMM|h:mm a|LLLL'] });
    lc({ locale, date: [base, 'UTC'], call: ['translatedFormat', 'l, j F Y — D, M — A'] });
    lc({ locale, date: [base, 'UTC'], call: ['diffForHumans', d('2026-06-18 14:05:09')] });
    lc({ locale, date: [base, 'UTC'], call: ['diffForHumans', d('2026-04-10 09:00:00'), null, false, 2] });
    lc({ locale, date: [base, 'UTC'], call: ['diffForHumans', d('2026-06-15 13:04:00'), null, true] });
    lc({ locale, date: ['2026-06-15 10:20:00', 'UTC'], call: ['diffForHumans'] });
    lc({ locale, date: ['2024-01-01 00:00:00', 'UTC'], call: ['diffForHumans'] });
    lc({ locale, date: ['2026-06-15 14:20:00', 'UTC'], call: ['diffForHumans'] });
    lc({ locale, date: [base, 'UTC'], call: ['calendar', d('2026-06-14 09:00:00')] });
    lc({ locale, date: [base, 'UTC'], call: ['calendar', d('2026-06-20 09:00:00')] });
    lc({ locale, date: [base, 'UTC'], call: ['calendar', d('2026-07-20 09:00:00')] });
    lc({ locale, class: 'CarbonInterval', receiver: ['make', 'P1Y2M3DT4H5M6S'], call: ['forHumans'] });
    lc({ locale, class: 'CarbonInterval', receiver: ['make', 'P21DT1H'], call: ['forHumans', { short: true, parts: 2 }] });
    lc({ locale, class: 'CarbonInterval', receiver: ['make', 'P1Y2M3DT4H5M6S'], call: ['forHumans', { join: true, parts: 3 }] });
    lc({ locale, static: ['localeHasShortUnits', locale] });
    lc({ locale, static: ['localeHasDiffSyntax', locale] });
    lc({ locale, static: ['localeHasDiffOneDayWords', locale] });
    lc({ locale, static: ['localeHasPeriodSyntax', locale] });
    lc({ locale, static: ['getLocale'] });
  }
  // core locales: names over a week/year, meridiem over the day, options and syntax modes
  const CORE = ['en', 'fr', 'de', 'es', 'ar', 'ur', 'ru', 'uk', 'pl', 'cs', 'ja', 'zh_CN', 'zh_TW', 'ko', 'hi', 'fa', 'tr', 'pt_BR', 'it', 'nl', 'he', 'ka', 'sr_Latn_ME', 'en_GB', 'fr_CA', 'de_AT', 'bn', 'ps', 'lt', 'ga'];
  for (const locale of CORE) {
    for (let i = 0; i < 7; i++) lc({ locale, date: [`2026-06-${String(15 + i).padStart(2, '0')} 12:00:00`, 'UTC'], call: ['isoFormat', 'dddd|ddd|dd|[dddd] D MMMM|e|E'] });
    for (let m = 1; m <= 12; m++) lc({ locale, date: [`2026-${String(m).padStart(2, '0')}-05 12:00:00`, 'UTC'], call: ['isoFormat', 'MMMM|MMM|D MMMM|MMMM YYYY|Do MMMM'] });
    for (const h of [0, 3, 6, 9, 11, 12, 15, 18, 21, 23]) lc({ locale, date: [`2026-06-15 ${String(h).padStart(2, '0')}:30:00`, 'UTC'], call: ['isoFormat', 'a|A|h:mm A|LT'] });
    // dayName… are PHP magic properties (methods here, D-04): read through get() on both sides
    for (const call of [['get', 'dayName'], ['get', 'shortDayName'], ['get', 'minDayName'], ['get', 'monthName'], ['get', 'shortMonthName'], ['meridiem'], ['meridiem', true], ['get', 'meridiem'], ['get', 'upperMeridiem'], ['eraName'], ['eraAbbr'], ['eraNarrow'], ['eraYear'], ['get', 'localeDayOfWeek'], ['get', 'shortLocaleDayOfWeek'], ['get', 'localeMonth'], ['get', 'shortLocaleMonth'], ['getTranslatedDayName', 'dddd D'], ['getTranslatedMonthName', 'D MMMM'], ['getTranslatedShortMonthName', 'D MMM'], ['ordinal', 'day'], ['ordinal', 'month', 'M'], ['getAltNumber', 'day'], ['locale'], ['getIsoFormats'], ['getCalendarFormats']]) {
      lc({ locale, date: [base, 'UTC'], call });
    }
    for (const n of [0, 1, 2, 3, 4, 5, 11, 12, 21, 22, 25, 101, 111]) {
      lc({ locale, class: 'CarbonInterval', receiver: ['make', `PT${n}H`], call: ['forHumans'] });
      lc({ locale, class: 'CarbonInterval', receiver: ['make', `P${n}D`], call: ['forHumans', { short: true }] });
      lc({ locale, date: [base, 'UTC'], call: ['diffForHumans', d(`2026-06-15 14:05:09`), null, false, 1] });
      lc({ locale, date: [base, 'UTC'], chain: [['subMinutes', n], ['diffForHumans']] });
      lc({ locale, date: [base, 'UTC'], chain: [['addYears', n], ['diffForHumans', d(base)]] });
    }
    const other = d('2026-06-12 10:00:00');
    for (const syntax of [0, 1, 2, 3]) {
      lc({ locale, date: [base, 'UTC'], call: ['diffForHumans', other, syntax] });
      lc({ locale, date: [base, 'UTC'], call: ['diffForHumans', other, syntax, true, 3] });
    }
    for (const opts of [{ parts: 3, join: true }, { parts: 3, join: ', ' }, { parts: 2, join: [' & ', ' and '] }, { aUnit: true }, { minimumUnit: 'hour', parts: 4 }, { skip: ['day'], parts: 3 }, { parts: 7, short: true, syntax: 0 }, { other: d('2026-06-15 14:05:09'), options: 2 }, { altNumbers: true }]) {
      lc({ locale, date: [base, 'UTC'], call: ['diffForHumans', { other: d('2026-05-01 08:00:00'), ...opts }] });
    }
    for (const [date, opt] of [['2026-06-14 09:00:00', 1], ['2026-06-16 09:00:00', 1], ['2026-06-13 09:00:00', 2], ['2026-06-17 09:00:00', 2], ['2026-06-15 10:20:30', 4], ['2026-06-15 10:20:30', 8]]) {
      lc({ locale, date: [date, 'UTC'], call: ['diffForHumans', null, null, false, 1, opt] });
    }
    for (const call of [['ago'], ['fromNow'], ['toNow'], ['from', d('2026-06-10')], ['since', d('2026-06-10')], ['to', d('2026-06-10')], ['until', d('2026-06-10')], ['timespan', d('2025-03-01 08:00:00')], ['shortRelativeDiffForHumans', d('2026-06-10')], ['longAbsoluteDiffForHumans', d('2026-06-10')], ['shortRelativeToNowDiffForHumans'], ['longRelativeToOtherDiffForHumans', d('2026-06-10'), 2]]) {
      lc({ locale, date: ['2026-06-12 08:30:00', 'UTC'], call });
    }
    for (const [ref, tz] of [['2026-06-15 01:00:00', 'UTC'], ['2026-06-16 23:00:00', 'UTC'], ['2026-06-12 12:00:00', 'UTC'], ['2026-06-08 12:00:00', 'UTC'], ['2026-06-09 12:00:00', 'Asia/Karachi']]) {
      lc({ locale, date: [base, 'UTC'], call: ['calendar', d(ref, tz)] });
    }
    lc({ locale, class: 'CarbonPeriod', receiver: ['create', '2026-01-01', '2 days', '2026-01-09'], call: ['toString'] });
    lc({ locale, class: 'CarbonPeriod', receiver: ['create', 'R4/2026-01-01T00:00:00Z/P1W'], call: ['toString'] });
    lc({ locale, class: 'CarbonInterval', receiver: ['make', 'P1Y2M3DT4H5M6.5S'], call: ['forHumans', { parts: -1, join: true }] });
    lc({ locale, class: 'CarbonInterval', receiver: ['make', 'P1Y2M3DT4H5M6S'], call: ['forHumans', { syntax: 1, parts: 2 }] });
    lc({ locale, class: 'CarbonInterval', receiver: ['make', 'PT0S'], call: ['forHumans'] });
    lc({ locale, class: 'CarbonInterval', receiver: ['make', 'PT90M'], call: ['forHumans', { options: 4096 }] });
  }
  // locale-aware parsing / translation statics (expected values from PHP; inputs built with PHP-produced strings)
  for (const [locale, text] of [['fr', 'mercredi 3 juin 2026'], ['de', 'Mittwoch, 3. Juni 2026'], ['es', '3 de junio de 2026'], ['ru', '3 июня 2026'], ['ar', '3 يونيو 2026'], ['ur', '3 جون 2026'], ['it', 'mercoledì 3 giugno 2026'], ['pt_BR', '3 de junho de 2026'], ['tr', '3 Haziran 2026 Çarşamba'], ['pl', 'środa, 3 czerwca 2026']]) {
    lc({ static: ['translateTimeString', text, locale, 'en'] });
    lc({ static: ['translateTimeString', 'Wednesday 3 June 2026 2 hours ago', 'en', locale] });
    lc({ static: ['parseFromLocale', text, locale, 'UTC'] });
  }
  for (const [locale, fmt, text] of [['fr', 'D MMMM YYYY', '3 juin 2026'], ['fr', 'dddd D MMMM YYYY HH:mm', 'mercredi 3 juin 2026 14:30'], ['de', 'LL', '3. Juni 2026'], ['es', 'LLLL', 'miércoles, 3 de junio de 2026 14:30'], ['ru', 'D MMMM YYYY', '3 июня 2026'], ['en', 'MMMM Do YYYY, h:mm a', 'June 3rd 2026, 2:30 pm'], ['ja', 'YYYY年M月D日', '2026年6月3日']]) {
    lc({ static: ['createFromLocaleIsoFormat', fmt, locale, text, 'UTC'] });
  }
  for (const [fmt, text] of [['YYYY-MM-DD HH:mm:ss', '2026-06-03 14:30:15'], ['DDDD YYYY', '154 2026'], ['X', '1780000000'], ['YYYY-MM-DD hh:mm a', '2026-06-03 02:30 pm']]) {
    lc({ static: ['createFromIsoFormat', fmt, text, 'UTC'] });
  }
  for (const [locale, fmt, text] of [['fr', 'd F Y', '03 juin 2026'], ['de', 'l, d. F Y', 'Mittwoch, 03. Juni 2026'], ['es', 'j \\d\\e F \\d\\e Y', '3 de junio de 2026']]) {
    lc({ static: ['createFromLocaleFormat', fmt, locale, text, 'UTC'] });
  }
  lc({ static: ['getAvailableLocales'] });
  for (const locale of ['FR-ca', 'zh-hant', 'zh_Hant_TW', 'me', 'xx', 'en_XX', 'de_XX', 'sr-latn-me', 'ar_SA']) {
    lc({ locale, static: ['getLocale'] });
    lc({ date: [base, 'UTC'], chain: [['locale', locale], ['locale']] });
    lc({ date: [base, 'UTC'], chain: [['locale', locale], ['isoFormat', 'dddd LLLL']] });
    lc({ date: [base, 'UTC'], chain: [['locale', locale], ['diffForHumans', d('2026-06-10')]] });
  }
  lc({ date: [base, 'UTC'], chain: [['locale', 'xx', 'fr'], ['isoFormat', 'dddd LLLL']] });
  lc({ date: [base, 'UTC'], chain: [['locale', 'de_XX', 'fr', 'es'], ['diffForHumans', d('2026-06-10')]] });
  lc({ date: [base, 'UTC'], chain: [['locale', 'ar', 'fr'], ['getTranslationMessage', 'period_interval']] });

  // every locale: parse/translate a date written with the locale's own Carbon names (strings only, closures skipped)
  for (const locale of ALL) {
    const m = JSON.parse(readFileSync(join(ROOT, `src/locales/data/${locale}.json`), 'utf8')).messages;
    const month = m['months.5'];
    const day = m['weekdays.3'];
    const short = m['months_short.5'];
    if (typeof month === 'string' && typeof day === 'string') {
      lc({ locale: 'en', static: ['translateTimeString', `${day} 3 ${month} 2026`, locale, 'en'] });
      lc({ locale: 'en', static: ['parseFromLocale', `3 ${month} 2026`, locale, 'UTC'] });
      lc({ locale: 'en', class: 'Month', static: ['fromName', month, locale] });
      lc({ locale: 'en', class: 'WeekDay', static: ['fromName', day, locale] });
    }
    if (typeof short === 'string') lc({ locale: 'en', class: 'Month', static: ['fromName', short, locale] });
    lc({ locale: 'en', static: ['translateTimeString', 'Wednesday 3 June 2026 at 2 PM, 2 hours ago', 'en', locale] });
    lc({ locale: 'en', static: ['translateTimeString', 'Wednesday 3 June 2026 at 2 PM', 'en', locale, 1 | 2] });
    lc({ locale: 'en', class: 'Unit', receiver: ['from', 'hour'], call: ['singular', locale] });
    lc({ locale: 'en', class: 'Unit', receiver: ['from', 'day'], call: ['plural', locale] });
  }
  for (const locale of ['fr', 'de', 'ru', 'ar', 'ur', 'ja']) {
    lc({ class: 'WeekDay', receiver: ['from', 3], chain: [['locale', locale, { $date: '2026-06-15 10:00:00', tz: 'UTC' }], ['isoFormat', 'dddd LL']] });
    lc({ class: 'Month', receiver: ['from', 2], chain: [['locale', locale, { $date: '2026-06-15 10:00:00', tz: 'UTC' }], ['isoFormat', 'MMMM LL']] });
    lc({ class: 'Unit', receiver: ['from', 'week'], chain: [['locale', locale], ['forHumans']] });
    for (const word of ['heure', 'Stunden', 'час', 'ساعة', 'گھنٹے', '時間', 'jour', 'Tag', 'xyz']) lc({ class: 'Unit', static: ['fromName', word, locale] });
  }
}

// ---------------------------------------------------------------- locale on intervals / periods / settings (M4)
{
  const lm = area('locale-members');
  const base = '2026-06-15 14:05:09.123456';
  for (const locale of ['fr', 'de', 'ar', 'ur']) {
    lm({ date: [base, 'UTC'], settings: { locale }, call: ['isoFormat', 'dddd LLLL'] });
    lm({ date: [base, 'UTC'], settings: { locale: [ 'xx', locale ] }, call: ['isoFormat', 'dddd LLLL'] });
    lm({ date: [base, 'UTC'], chain: [['settings', { locale }], ['getSettings']] });
    lm({ date: [base, 'UTC'], chain: [['locale', locale], ['get', 'locale']] });
    for (const cls of ['CarbonPeriod', 'CarbonPeriodImmutable']) {
      lm({ class: cls, receiver: ['create', '2026-01-01', '2026-01-03'], chain: [['locale', locale], ['locale']] });
      lm({ class: cls, receiver: ['create', '2026-01-01', '2026-01-03'], chain: [['locale', locale], ['first'], ['isoFormat', 'dddd LL']] });
      lm({ class: cls, receiver: ['create', '2026-01-01', '2026-01-03'], chain: [['locale', locale], ['toString']] });
      lm({ class: cls, receiver: ['create', '2026-01-01', '2026-01-03'], chain: [['locale', locale], ['translate', 'period_interval', { ':interval': '2 X' }]] });
      lm({ class: cls, receiver: ['create', '2026-01-01', '2026-01-03'], chain: [['locale', locale], ['getTranslationMessage', 'year']] });
      lm({ class: cls, receiver: ['create', '2026-01-01', '2026-01-03'], chain: [['settings', { locale }], ['get', 'locale']] });
      lm({ class: cls, receiver: ['create', '2026-01-01', '2026-01-03'], chain: [['locale', locale], ['hasLocalTranslator']] });
      lm({ class: cls, locale, static: ['getLocale'] });
      lm({ class: cls, locale, static: ['localeHasPeriodSyntax', locale] });
    }
    lm({ class: 'CarbonInterval', receiver: ['make', 'P1DT2H'], chain: [['settings', { locale }], ['forHumans']] });
    lm({ class: 'CarbonInterval', receiver: ['make', 'P1DT2H'], chain: [['locale', locale], ['get', 'locale']] });
    lm({ class: 'CarbonInterval', receiver: ['make', 'P1DT2H'], chain: [['locale', locale], ['translateTimeStringTo', 'Wednesday 3 June']] });
    lm({ class: 'CarbonInterval', locale, static: ['getLocale'] });
    lm({ class: 'CarbonInterval', locale, static: ['localeHasShortUnits', locale] });
    lm({ class: 'CarbonInterval', locale: 'en', static: ['getAvailableLocales'] });
  }
  for (const [text, locale] of [['2 heures 3 minutes', 'fr'], ['3 Tage', 'de'], ['5 минут', 'ru'], ['1 año 2 meses', 'es']]) {
    lm({ class: 'CarbonInterval', receiver: ['parseFromLocale', text, locale], call: ['forHumans'] });
  }
  lm({ date: [base, 'UTC'], chain: [['locale', 'de'], ['translateTimeStringTo', 'Montag 15 Juni', 'fr']] });
  lm({ date: [base, 'UTC'], chain: [['locale', 'fr'], ['translate', 'year', {}, 3]] });
  lm({ date: [base, 'UTC'], chain: [['locale', 'ar'], ['translateNumber', 1234]] });
  lm({ date: [base, 'UTC'], chain: [['locale', 'fa'], ['translate', 'hour', {}, 12, null, true]] });
  lm({ date: [base, 'UTC'], chain: [['locale', 'ja'], ['getAltNumber', 'day']] });
  lm({ date: [base, 'UTC'], chain: [['locale', 'ja'], ['isoFormat', 'OD OM OY OH Om Os']] });
}

// ---------------------------------------------------------------- timezone datasets (M5, WP18)
{
  const tz = area('timezone');
  const data = JSON.parse(readFileSync(join(ROOT, 'src/data/tz.json'), 'utf8'));
  const dates = ['1900-07-01 12:00:00', '1950-01-15 12:00:00', '1975-07-01 12:00:00', '2000-01-15 12:00:00', '2026-01-15 12:00:00', '2026-07-15 12:00:00', '2040-01-15 12:00:00', '2040-07-15 12:00:00', '2090-07-15 12:00:00'];
  for (const zone of data.ids) {
    for (const date of dates) tz({ date: [date, zone], call: ['format', 'T I e P'] });
    tz({ class: 'CarbonTimeZone', receiver: ['create', zone], call: ['getLocation'] });
  }
  for (const zone of ['+05:30', '-03:00', 'EST', 'pkt', 'UTC', 'utc', 'asia/karachi', 'GMT']) {
    tz({ date: ['2026-07-15 12:00:00', zone], call: ['format', 'T I e P'] });
    tz({ class: 'CarbonTimeZone', receiver: ['create', zone], call: ['getLocation'] });
  }
  for (const [, [value]] of Object.entries(data.groups)) tz({ class: 'CarbonTimeZone', static: ['listIdentifiers', value] });
  tz({ class: 'CarbonTimeZone', static: ['listIdentifiers'] });
  tz({ class: 'CarbonTimeZone', static: ['listIdentifiers', 16 | 1024] });
  tz({ class: 'CarbonTimeZone', static: ['listIdentifiers', 4095] });
  const countries = [...new Set(Object.values(data.loc).map((l) => l[0]))].sort();
  for (const cc of countries) tz({ class: 'CarbonTimeZone', static: ['listIdentifiers', 4096, cc] });
  tz({ class: 'CarbonTimeZone', static: ['listIdentifiers', 4096, 'pk'] });
  tz({ class: 'CarbonTimeZone', static: ['listAbbreviations'] });
  for (const off of ['+05:00', '+05:30', '-03:30', '+13:45', '+00:00', '-12:00', '+14:00', '+04:00', '-09:30', '+08:45', '+03:07']) {
    for (const dst of [0, 1]) tz({ class: 'CarbonTimeZone', receiver: ['create', off], call: ['toRegionName', { $date: '2026-01-15 12:00:00', tz: 'UTC' }, dst] });
    tz({ class: 'CarbonTimeZone', receiver: ['create', off], chain: [['toRegionTimeZone', { $date: '2026-07-15 12:00:00', tz: 'UTC' }], ['getName']] });
  }
  for (const zone of ['Europe/London', 'Asia/Karachi', 'America/New_York', 'Australia/Lord_Howe', 'Pacific/Chatham']) {
    tz({ class: 'CarbonTimeZone', receiver: ['create', zone], call: ['getTransitions', 1767225600, 1798761600] });
    tz({ class: 'CarbonTimeZone', receiver: ['create', zone], call: ['getAbbreviatedName'] });
    tz({ class: 'CarbonTimeZone', receiver: ['create', zone], call: ['getAbbr', true] });
  }
}

// ---------------------------------------------------------------- every public member (M6, WP19)
// Generated from the inventory: each member is called with its required arguments, then with all of
// them, using a value table keyed by parameter name. Calls PHP rejects with an engine error (TypeError,
// ArgumentCountError) are pruned afterwards by tools/fixtures/prune-members.mjs (bad generated arguments).
{
  const mb = area('members');
  const inv = JSON.parse(readFileSync(join(ROOT, 'specification/api-inventory.json'), 'utf8'));
  // date arguments name their class: static period/interval calls would otherwise decode them with that class
  const DATE2 = { $date: '2026-09-01 08:30:00', tz: 'Asia/Karachi', class: 'CarbonImmutable' };
  const V = {
    value: 3, date: DATE2, date1: DATE2, date2: { $date: '2025-12-31 23:00:00', tz: 'UTC', class: 'CarbonImmutable' }, other: DATE2, endDate: DATE2, end: DATE2, referenceTime: DATE2,
    precision: 1, anchorDay: 15, absolute: true, interval: 'P1DT2H', unit: 'day', timezone: 'Asia/Tokyo', timeZone: 'Asia/Tokyo', tz: 'Asia/Tokyo', locale: 'fr',
    overflow: false, parts: 2, second: 30, minute: 45, hour: 10, day: 20, month: 7, year: 2027, microsecond: 123456, millisecond: 123, week: 3, quarter: 2,
    decade: 3, century: 21, dayOfYear: 100, dayOfWeek: 3, factor: 2, format: 'Y-m-d H:i:s', time: '10:30:00', options: 0, syntax: 1, short: true,
    weekStartsAt: 1, weekEndsAt: 0, name: 'day', timestamp: 1781500830, utc: true, key: 'day', unitPrecision: 'millisecond', microseconds: 500, valueUnit: 'month',
    overflowUnit: 'year', modifier: 'next monday', seconds: 30, minutes: 15, hours: 5, days: 3, weeks: 2, months: 4, years: 1, nth: 2, number: 5, equal: true,
    keySuffix: '_short', checkMicroseconds: true, ofSameYear: true, timeString: '10:30', to: 'en', from: 'fr', separator: ' ', length: 4, padString: '0', padType: 1,
    var: '2026-01-01 10:00:00', isLower: true, modify: '+1 day', numberOfDays: 3, keepOffset: true, extended: true, altNumbers: false, minuteOffset: 330,
    hourOffset: 5, ci: false, context: 'dddd D MMMM', defaultValue: null, default: null, mode: 0, start: '2026-01-01', recurrences: 3,
  };
  const SKIP_PARAM = new Set(['function', 'callback', 'macro', 'mixin', 'translator', 'tester', 'func', 'className', 'settings', 'testNow', 'object', 'skip', 'formats', 'params', 'parameters', 'originalFormat', 'fallbackLocales', 'period', 'filter']);
  const STATEFUL = /^(set|use|reset|enable|disable|macro|mixin|genericMacro|serializeUsing|sleep|executeWithLocale|withTestNow|create(FromLocale)?Format$|resetToStringFormat|setTestNow)/;
  // return a PHP-native object by design (Adapted in the inventory): toDate → JS Date, getIterator → JS iterator,
  // diffAsDuration → Temporal.Duration, getFilters → JS functions/symbols; tested by unit tests instead
  const NATIVE_RETURN = new Set(['toDate', 'toDateTime', 'toDateTimeImmutable', 'getIterator', 'diffAsDuration', 'getFilters']);
  const parseParams = (sig) => (sig && sig !== '—' ? sig.split(/,(?![^(]*\))/).map((p) => p.trim()).filter(Boolean).map((p) => {
    const m = /(\.\.\.)?\$(\w+)(\s*=\s*(.+))?$/.exec(p);
    return m ? { name: m[2], variadic: !!m[1], optional: !!m[3] || !!m[1], type: p.slice(0, p.indexOf('$')).trim() } : null;
  }).filter(Boolean) : []);
  const argsFor = (params, all) => {
    const out = [];
    for (const p of params) {
      if (p.optional && !all) break;
      if (p.variadic) break;
      if (SKIP_PARAM.has(p.name) || !(p.name in V)) return p.optional ? out : null;
      let v = V[p.name];
      if (/bool/.test(p.type) && typeof v !== 'boolean' && !/int|float|string/.test(p.type)) v = true;
      out.push(v);
    }
    return out;
  };
  const targets = [
    ['CarbonImmutable', 'Carbon\\CarbonImmutable', (call) => ({ date: ['2026-06-15 14:05:09.123456', 'Asia/Karachi'], call })],
    ['CarbonInterval', 'Carbon\\CarbonInterval', (call) => ({ class: 'CarbonInterval', receiver: ['make', 'P1Y2M10DT4H5M6S'], call })],
    ['CarbonPeriod', 'Carbon\\CarbonPeriod', (call) => ({ class: 'CarbonPeriod', receiver: ['create', '2026-01-01', '2 days', '2026-01-15'], call })],
    ['CarbonTimeZone', 'Carbon\\CarbonTimeZone', (call) => ({ class: 'CarbonTimeZone', receiver: ['create', 'Europe/London'], call })],
    ['CarbonPeriodImmutable', 'Carbon\\CarbonPeriodImmutable', (call) => ({ class: 'CarbonPeriodImmutable', receiver: ['create', '2026-01-01', '2 days', '2026-01-15'], call })],
    ['FactoryImmutable', 'Carbon\\FactoryImmutable', (call) => ({ class: 'FactoryImmutable', receiver: ['__new'], call })],
    ['Translator', 'Carbon\\Translator', (call) => ({ class: 'Translator', receiver: ['get', 'fr'], call })],
    ['Unit', 'Carbon\\Unit', (call) => ({ class: 'Unit', receiver: ['from', 'day'], call })],
    ['WeekDay', 'Carbon\\WeekDay', (call) => ({ class: 'WeekDay', receiver: ['from', 3], call })],
    ['Month', 'Carbon\\Month', (call) => ({ class: 'Month', receiver: ['from', 6], call })],
    ['Language', 'Carbon\\Language', (call) => ({ class: 'Language', receiver: ['__new', 'sr_Latn_ME'], call })],
  ];
  const seen = new Set();
  for (const [cls, key, make] of targets) {
    for (const r of inv.classes[key].rows) {
      // the state-changing filter applies to statics (setTestNow, setLocale…); instance setters return a changed object
      if (r.deprecated || r.level === 'Omitted' || r.level === 'Replaced' || r.name.startsWith('__') || (r.static && STATEFUL.test(r.name)) || NATIVE_RETURN.has(r.name)) continue;
      if (/Not part of the public TS API|Not provided/.test(r.ts ?? '')) continue;
      const params = parseParams(r.phpParams);
      for (const all of [false, true]) {
        const args = argsFor(params, all);
        if (args === null) continue;
        const id = `${cls}|${r.static}|${r.name}|${JSON.stringify(args)}`;
        if (seen.has(id)) continue;
        seen.add(id);
        if (r.static) mb({ class: cls, static: [r.name, ...args] });
        else mb(make([r.name, ...args]));
      }
    }
  }
}

// ---------------------------------------------------------------- members needing hand-made arguments (M6)
{
  const mx = area('members-extra');
  const D = (s, tz = 'Asia/Karachi') => ({ $date: s, tz, class: 'CarbonImmutable' });
  const base = ['2026-06-15 14:05:09.123456', 'Asia/Karachi'];
    const U = (n) => ({ $enum: `Unit::${n}` }); // PHP requires the Unit enum here
  for (const call of [['isStartOfUnit', U('Day')], ['isStartOfUnit', U('Hour')], ['isEndOfUnit', U('Day')], ['isEndOfUnit', U('Month')], ['rawAdd', { $interval: 'P1DT2H' }], ['rawSub', { $interval: 'P1M' }]]) mx({ date: base, call });
  for (const [d, call] of [['2026-06-15 00:00:00', ['isStartOfUnit', U('Day')]], ['2026-06-30 23:59:59.999999', ['isEndOfUnit', U('Month')]], ['2026-06-15 10:00:30', ['isStartOfUnit', U('Hour'), { $interval: 'PT1M' }]], ['2026-06-15 10:02:00', ['isStartOfUnit', U('Hour'), { $interval: 'PT1M' }]], ['2026-06-30 23:59:00', ['isEndOfUnit', U('Month'), { $interval: 'PT5M' }]]]) mx({ date: [d, 'UTC'], call });
  mx({ static: ['createFromInterface', D('2026-06-15 10:20:30')] });
  mx({ static: ['createFromMutable', { $date: '2026-06-15 10:20:30', tz: 'UTC', class: 'Carbon' }] });
  mx({ class: 'Carbon', static: ['createFromImmutable', D('2026-06-15 10:20:30')] });
  const iv = (call) => ({ class: 'CarbonInterval', receiver: ['make', 'P1DT2H'], call });
  for (const call of [['addMilliseconds', 1500], ['subMilliseconds', 250], ['betweenIncluded', { $interval: 'PT1H' }, { $interval: 'P2D' }], ['betweenExcluded', { $interval: 'P1DT2H' }, { $interval: 'P2D' }], ['isBetween', { $interval: 'PT1H' }, { $interval: 'P1D' }], ['toDateInterval']]) mx(iv(call));
  for (const args of [['hours', 'day'], ['minutes', 'week'], ['days', 'month']]) mx({ class: 'CarbonInterval', static: ['getFactor', ...args] });
  for (const args of [['hours', 'day'], ['days', 'month']]) mx({ class: 'CarbonInterval', static: ['getFactorWithDefault', ...args] });
  mx({ class: 'CarbonInterval', static: ['getDateIntervalSpec', { $interval: 'P1Y2M3DT4H5M6S' }] });
  mx({ class: 'CarbonInterval', static: ['compareDateIntervals', { $interval: 'P1D' }, { $interval: 'PT25H' }] });
  for (const cls of ['CarbonPeriod', 'CarbonPeriodImmutable']) {
    mx({ class: cls, receiver: ['createFromIso', 'R4/2026-01-01T00:00:00Z/P1W'], call: ['toArray'] });
    mx({ class: cls, receiver: ['createFromISO8601String', '2026-01-01/P2D/2026-01-09'], call: ['toArray'] });
    mx({ class: cls, receiver: ['createFromArray', ['2026-01-01', 'P1D', '2026-01-04']], call: ['toArray'] });
    const p = (call) => ({ class: cls, receiver: ['create', '2026-01-01', '2 days', '2026-01-15'], call });
    for (const call of [['equalTo', '2026-01-01', '2 days', '2026-01-15'], ['ne', '2026-01-01', '1 day', '2026-01-15'], ['notEqualTo', '2026-01-01', '2 days', '2026-01-15'], ['isFollowedBy', '2026-01-15', '2026-01-20'], ['hasFilter', 'isWeekday']]) mx(p(call));
    mx({ class: cls, receiver: ['create', '2026-01-01', '2026-01-10'], chain: [['addFilter', 'isWeekday'], ['hasFilter', 'isWeekday']] });
    mx({ class: cls, receiver: ['create', '2026-01-01', '2026-01-10'], chain: [['prependFilter', 'isWeekend'], ['toArray']] });
    mx({ class: cls, receiver: ['create', '2026-01-01', '2026-01-10'], chain: [['prepend', 'isWeekday'], ['count']] });
    mx({ class: cls, receiver: ['create', '2026-01-01', '2026-01-10'], chain: [['addFilter', 'isWeekday'], ['removeFilter', 'isWeekday'], ['count']] });
  }
  for (const d of ['2026-01-15 12:00:00', '2026-07-15 12:00:00']) mx({ class: 'CarbonTimeZone', receiver: ['create', 'Europe/London'], call: ['getOffset', D(d, 'UTC')] });
  mx({ class: 'Language', receiver: ['__new', 'fr_CA'], chain: [['setIsoName', 'Canadian French'], ['getIsoName']] });
  mx({ class: 'Language', receiver: ['__new', 'fr_CA'], chain: [['setNativeName', 'français canadien'], ['getNativeDescription']] });
  mx({ class: 'FactoryImmutable', receiver: ['__new'], call: ['canBeCreatedFromFormat', '2026-01-01', 'Y-m-d'] });
}

for (const [name, spec] of Object.entries(files)) {
  writeFileSync(join(OUT, `${name}.json`), JSON.stringify(spec, null, 1) + '\n');
  console.log(`${name.padEnd(14)} ${spec.cases.length} cases`);
}
