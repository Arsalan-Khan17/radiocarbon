/**
 * Port of PHP timelib's free-form date parser (parse_date.re) — TECHNICAL-DECISIONS D-10.
 *
 * Structure mirrors timelib: a table of token rules tried at the current position; the longest
 * match wins (re2c semantics), ties go to the earlier rule. Each rule's action fills a
 * `TimelibTime` record exactly like the C actions (TIMELIB_HAVE_* / UNHAVE_* macros).
 * Application of the parsed record to a base time lives in ./apply.ts.
 *
 * Rule regexes are built from the same named fragments as parse_date.re. Case-insensitive
 * literals ('...' in re2c) are expanded with `ci()`; case-sensitive ("..." in re2c) stay literal.
 *
 * Status: Partial (see API-COMPATIBILITY). Every behaviour is verified against PHP fixtures
 * (tests/fixtures/cases/parse*.json); anything unrecognised produces an error, never a guess.
 */
import { CarbonTimeZone } from '../../timezone/CarbonTimeZone.js';

export const UNSET = Number.NaN;

export interface RelTime {
  y: number;
  m: number;
  d: number;
  h: number;
  i: number;
  s: number;
  us: number;
  weekday: number;
  weekdayBehavior: number;
  haveWeekdayRelative: boolean;
  haveSpecialRelative: boolean;
  specialType: number;
  specialAmount: number;
  firstLastDayOf: 0 | 1 | 2;
}

export interface TimelibTime {
  y: number;
  m: number;
  d: number;
  h: number;
  i: number;
  s: number;
  us: number;
  haveTime: boolean;
  haveDate: boolean;
  haveZone: number;
  haveRelative: boolean;
  zone: CarbonTimeZone | null;
  /** true when the input was "@<timestamp>" (PHP resets to UTC offset in modify()). */
  isTimestamp: boolean;
  relative: RelTime;
  errors: Array<{ position: number; char: string; message: string }>;
  warnings: Array<{ position: number; char: string; message: string }>;
}

export const SPECIAL_WEEKDAY = 1;
export const SPECIAL_DAY_OF_WEEK_IN_MONTH = 2;
export const SPECIAL_LAST_DAY_OF_WEEK_IN_MONTH = 3;

function newRel(): RelTime {
  return { y: 0, m: 0, d: 0, h: 0, i: 0, s: 0, us: 0, weekday: 0, weekdayBehavior: 0, haveWeekdayRelative: false, haveSpecialRelative: false, specialType: 0, specialAmount: 0, firstLastDayOf: 0 };
}

function newTime(): TimelibTime {
  return {
    y: UNSET, m: UNSET, d: UNSET, h: UNSET, i: UNSET, s: UNSET, us: UNSET,
    haveTime: false, haveDate: false, haveZone: 0, haveRelative: false, zone: null, isTimestamp: false,
    relative: newRel(), errors: [], warnings: [],
  };
}

// ---------------------------------------------------------------------------------------------
// Regex fragments (names follow parse_date.re)
// ---------------------------------------------------------------------------------------------

/** Case-insensitive literal (re2c '...'). */
function ci(word: string): string {
  return [...word].map((ch) => {
    const lo = ch.toLowerCase();
    const up = ch.toUpperCase();
    if (lo === up) return ch.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
    return `[${lo}${up}]`;
  }).join('');
}
const alt = (...xs: string[]) => `(?:${xs.join('|')})`;

const space = '[ \\t]+';
const frac = '\\.[0-9]+';
const hour24 = '(?:2[0-4]|[01]?[0-9])';
const hour24lz = '(?:[01][0-9]|2[0-4])';
const hour12 = '(?:1[0-2]|0?[1-9])';
const minute = '[0-5]?[0-9]';
const minutelz = '[0-5][0-9]';
const second = '(?:60|[0-5]?[0-9])';
const secondlz = '(?:60|[0-5][0-9])';
const meridian = '(?:[AaPp]\\.?[Mm]\\.?)(?=[\\t ]|$)';
// longest alternative first: JS alternation is first-match, re2c is longest-match
const tz = `(?:[A-Z][a-z]+(?:[_/-][A-Za-z]+)+|\\(?[A-Za-z]{1,6}\\)?)`;
const tzcorrection = `(?:GMT)?[+-]${hour24}:?(?:${minute})?(?::?[0-5][0-9])?`; // "GMT" is case-sensitive in timelib
const daysuf = alt('st', 'nd', 'rd', 'th');
const month = '(?:1[0-2]|0?[0-9])';
const day = `(?:3[01]|[0-2]?[0-9])${daysuf}?`;
const year = '[0-9]{1,4}';
const year2 = '[0-9]{2}';
const year4 = '[0-9]{4}';
const year4withsign = '[+-]?[0-9]{4}';
const yearx = '[+-][0-9]{5,19}';
const dayofyear = '(?:36[0-6]|3[0-5][0-9]|[12][0-9][0-9]|0[1-9][0-9]|00[1-9])';
const weekofyear = '(?:5[0-3]|[1-4][0-9]|0[1-9])';
const monthlz = '(?:1[0-2]|0[0-9])';
const daylz = '(?:3[01]|[12][0-9]|0[0-9])';

const DAYFULL = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DAYABBR = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const dayfull = alt(...DAYFULL.map(ci));
const dayabbr = alt(...DAYABBR.map(ci));
const dayspecial = alt(ci('weekdays'), ci('weekday'));
const daytext = alt(dayfull, dayabbr, dayspecial);

const MONTHFULL = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTHABBR = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sept', 'sep', 'oct', 'nov', 'dec'];
const MONTHROMAN = ['XII', 'XI', 'X', 'IX', 'VIII', 'VII', 'VI', 'V', 'IV', 'III', 'II', 'I'];
const monthfull = alt(...MONTHFULL.map(ci));
const monthabbr = alt(...MONTHABBR.map(ci));
const monthroman = alt(...MONTHROMAN);
const monthtext = alt(monthfull, monthabbr, monthroman);

const timetiny12 = `${hour12}(?:${space})?${meridian}`;
const timeshort12 = `${hour12}[:.]${minute}(?:${space})?${meridian}`;
const timelong12 = `${hour12}[:.]${minute}[:.]${second}(?:${space})?${meridian}`;
const timetiny24 = `[tT]${hour24}`; // timelib: 't' hour24 (the "t" is required)
const timeshort24 = `[tT]?${hour24}[:.]${minute}`;
const timelong24 = `[tT]?${hour24}[:.]${minute}[:.]${second}`;
const iso8601long = `[tT]?${hour24}[:.]${minute}[:.]${second}${frac}`;
const iso8601normtz = `[tT]?${hour24}[:.]${minute}[:.]${secondlz}(?:${space})?(?:${tzcorrection}|${tz})`;
const gnunocolon = `[tT]?${hour24lz}${minutelz}`;
const iso8601nocolon = `[tT]?${hour24lz}${minutelz}${secondlz}`;

const americanshort = `${month}/${day}`;
const american = `${month}/${day}/${year}`;
const iso8601dateslash = `${year4}/${monthlz}/${daylz}/?`;
const dateslash = `${year4}/${month}/${day}`;
const iso8601date4 = `${year4withsign}-${monthlz}-${daylz}`;
const iso8601date2 = `${year2}-${monthlz}-${daylz}`;
const iso8601datex = `${yearx}-${monthlz}-${daylz}`;
const gnudateshorter = `${year4}-${month}`;
const gnudateshort = `${year}-${month}-${day}`;
const pointeddate4 = `${day}[.\\t-]${month}[.-]${year4}`;
const pointeddate2 = `${day}[.\\t]${month}\\.${year2}`;
const datefull = `${day}[ \\t.-]*${monthtext}[ \\t.-]*${year}`;
const datenoday = `${monthtext}[ .\\t-]*${year4}`;
const datenodayrev = `${year4}[ .\\t-]*${monthtext}`;
const datetextual = `${monthtext}[ .\\t-]*${day}[,.stndrh\\t ]+${year}`;
const datenoyear = `${monthtext}[ .\\t-]*${day}(?:[,.stndrh\\t ]+|$)`;
const datenoyearrev = `${day}[ .\\t-]*${monthtext}`;
const datenocolon = `${year4}${monthlz}${daylz}`;

const soap = `${year4}-${monthlz}-${daylz}T${hour24lz}:${minutelz}:${secondlz}${frac}(?:${tzcorrection})?`;
const xmlrpc = `${year4}${monthlz}${daylz}T${hour24}${minutelz}${secondlz}`;
const xmlrpcnocolon = `${year4}${monthlz}${daylz}[tT]${hour24}${minutelz}${secondlz}`;
const wddx = `${year4}-${month}-${day}T${hour24}:${minute}:${second}`;
const pgydotd = `${year4}\\.?${dayofyear}`;
const pgtextshort = `${monthabbr}-${daylz}-${year}`;
const pgtextreverse = `${year}-${monthabbr}-${daylz}`;
const mssqltime = `${hour12}:${minutelz}:${secondlz}[:.][0-9]+${meridian}`;
const isoweekday = `${year4}-?W${weekofyear}-?[0-7]`;
const isoweek = `${year4}-?W${weekofyear}`;
const exif = `${year4}:${monthlz}:${daylz} ${hour24lz}:${minutelz}:${secondlz}`;
const firstdayof = `${ci('first day of')}`;
const lastdayof = `${ci('last day of')}`;
const backof = `${ci('back of ')}${hour24}(?:(?:${space})?${meridian})?`;
const frontof = `${ci('front of ')}${hour24}(?:(?:${space})?${meridian})?`;
const clf = `${day}/${monthabbr}/${year4}:${hour24lz}:${minutelz}:${secondlz}${space}${tzcorrection}`;
const timestamp = '@-?[0-9]+';
const timestampms = '@-?[0-9]+\\.[0-9]{0,6}';

const dateshortwithtimeshort12 = `${datenoyear}${timeshort12}`;
const dateshortwithtimelong12 = `${datenoyear}${timelong12}`;
const dateshortwithtimeshort = `${datenoyear}${timeshort24}`;
const dateshortwithtimelong = `${datenoyear}${timelong24}`;
const dateshortwithtimelongtz = `${datenoyear}${iso8601normtz}`;

const RELTEXTNUMBER = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'eight', 'ninth', 'tenth', 'eleventh', 'twelfth'];
const RELTEXTTEXT = ['next', 'last', 'previous', 'this'];
const reltextnumber = alt(...RELTEXTNUMBER.map(ci));
const reltexttext = alt(...RELTEXTTEXT.map(ci));
// longest first: JS alternation takes the first alternative that matches, re2c the longest
const RELUNITWORDS = ['millisecond', 'microsecond', 'fortnight', 'forthnight', 'minute', 'second', 'month', 'hour', 'msec', 'µsec', 'usec', 'year', 'day', 'sec', 'min'];
const reltextunit = alt(`${alt(...RELUNITWORDS.map(ci))}[sS]?`, ci('weeks'), ci('ms'), 'µs', daytext);
const relnumber = '[+-]*[ \\t]*[0-9]{1,13}';
const relative = `${relnumber}(?:${space})?(?:${reltextunit}|${ci('week')})`;
const relativetext = `${alt(reltextnumber, reltexttext)}${space}${reltextunit}`;
const relativetextweek = `${reltexttext}${space}${ci('week')}`;
const weekdayof = `${alt(reltextnumber, reltexttext)}${space}${alt(dayfull, dayabbr)}${space}${ci('of')}`;

// ---------------------------------------------------------------------------------------------
// Scanner state & helpers (ports of timelib_get_nr, timelib_get_frac_nr, …)
// ---------------------------------------------------------------------------------------------

class Cursor {
  constructor(public s: string, public p: number) {}
  get ch(): string {
    return this.s[this.p] ?? '';
  }
  eof(): boolean {
    return this.p >= this.s.length;
  }
}

/** timelib_get_nr: skips non-digits, reads up to maxLength digits. Returns NaN if none. */
function getNr(c: Cursor, maxLength: number): number {
  while (!c.eof() && !/[0-9]/.test(c.ch)) {
    c.p++;
  }
  let str = '';
  while (!c.eof() && /[0-9]/.test(c.ch) && str.length < maxLength) {
    str += c.ch;
    c.p++;
  }
  return str === '' ? UNSET : Number(str);
}

/** timelib_get_nr_ex: like getNr but also returns length. */
function getNrEx(c: Cursor, maxLength: number): [number, number] {
  while (!c.eof() && !/[0-9]/.test(c.ch)) c.p++;
  let str = '';
  while (!c.eof() && /[0-9]/.test(c.ch) && str.length < maxLength) {
    str += c.ch;
    c.p++;
  }
  return [str === '' ? UNSET : Number(str), str.length];
}

/** timelib_get_frac_nr: reads ".digits" → microseconds (first 6 digits). */
function getFracMicro(c: Cursor): number {
  while (!c.eof() && c.ch !== '.' && c.ch !== ':' && !/[0-9]/.test(c.ch)) c.p++;
  if (c.ch === '.' || c.ch === ':') c.p++;
  let str = '';
  while (!c.eof() && /[0-9]/.test(c.ch)) {
    str += c.ch;
    c.p++;
  }
  if (str === '') return 0;
  return Number(str.slice(0, 6).padEnd(6, '0'));
}

function skipDaySuffix(c: Cursor): void {
  if (/^(st|nd|rd|th)/i.test(c.s.slice(c.p, c.p + 2))) c.p += 2;
}

function eatSpaces(c: Cursor): void {
  while (c.ch === ' ' || c.ch === '\t') c.p++;
}

const MONTH_LOOKUP: Record<string, number> = {};
MONTHFULL.forEach((m, i) => (MONTH_LOOKUP[m] = i + 1));
['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].forEach((m, i) => (MONTH_LOOKUP[m] = i + 1));
MONTH_LOOKUP.sept = 9;
const ROMAN: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12 };

/** timelib_get_month: skips " \t-./", reads an alphabetic word and looks it up (case-insensitive). */
function getMonth(c: Cursor): number {
  while (c.ch === ' ' || c.ch === '\t' || c.ch === '-' || c.ch === '.' || c.ch === '/') c.p++;
  const m = /^[A-Za-z]+/.exec(c.s.slice(c.p));
  if (!m) return UNSET;
  const word = m[0];
  const found = MONTH_LOOKUP[word.toLowerCase()] ?? ROMAN[word.toUpperCase()];
  if (found === undefined) return UNSET;
  c.p += word.length;
  return found;
}

/** Year processing (TIMELIB_PROCESS_YEAR): 2-digit years → 1970..2069. */
function processYear(y: number, length: number): number {
  if (Number.isNaN(y)) return y;
  if (length < 4 && y < 100) {
    return y < 70 ? y + 2000 : y + 1900;
  }
  return y;
}

/** timelib_meridian: returns hour adjustment for am/pm given the hour. */
function meridianAdjust(c: Cursor, h: number): number {
  while (!c.eof() && !/[AaPp]/.test(c.ch)) c.p++;
  const isPm = /[Pp]/.test(c.ch);
  c.p++;
  if (c.ch === '.') c.p++;
  if (/[Mm]/.test(c.ch)) c.p++;
  if (c.ch === '.') c.p++;
  if (isPm) return h === 12 ? 0 : 12;
  return h === 12 ? -12 : 0;
}

interface RelUnit {
  unit: 'us' | 's' | 'i' | 'h' | 'd' | 'm' | 'y' | 'weekday' | 'special';
  mult: number;
}

const RELUNITS: Array<[string, RelUnit]> = [
  ['ms', { unit: 'us', mult: 1000 }], ['msec', { unit: 'us', mult: 1000 }], ['msecs', { unit: 'us', mult: 1000 }],
  ['millisecond', { unit: 'us', mult: 1000 }], ['milliseconds', { unit: 'us', mult: 1000 }],
  ['µs', { unit: 'us', mult: 1 }], ['usec', { unit: 'us', mult: 1 }], ['usecs', { unit: 'us', mult: 1 }],
  ['µsec', { unit: 'us', mult: 1 }], ['µsecs', { unit: 'us', mult: 1 }],
  ['microsecond', { unit: 'us', mult: 1 }], ['microseconds', { unit: 'us', mult: 1 }],
  ['sec', { unit: 's', mult: 1 }], ['secs', { unit: 's', mult: 1 }], ['second', { unit: 's', mult: 1 }], ['seconds', { unit: 's', mult: 1 }],
  ['min', { unit: 'i', mult: 1 }], ['mins', { unit: 'i', mult: 1 }], ['minute', { unit: 'i', mult: 1 }], ['minutes', { unit: 'i', mult: 1 }],
  ['hour', { unit: 'h', mult: 1 }], ['hours', { unit: 'h', mult: 1 }],
  ['day', { unit: 'd', mult: 1 }], ['days', { unit: 'd', mult: 1 }],
  ['week', { unit: 'd', mult: 7 }], ['weeks', { unit: 'd', mult: 7 }],
  ['fortnight', { unit: 'd', mult: 14 }], ['fortnights', { unit: 'd', mult: 14 }],
  ['forthnight', { unit: 'd', mult: 14 }], ['forthnights', { unit: 'd', mult: 14 }],
  ['month', { unit: 'm', mult: 1 }], ['months', { unit: 'm', mult: 1 }],
  ['year', { unit: 'y', mult: 1 }], ['years', { unit: 'y', mult: 1 }],
  ['mondays', { unit: 'weekday', mult: 1 }], ['monday', { unit: 'weekday', mult: 1 }], ['mon', { unit: 'weekday', mult: 1 }],
  ['tuesdays', { unit: 'weekday', mult: 2 }], ['tuesday', { unit: 'weekday', mult: 2 }], ['tue', { unit: 'weekday', mult: 2 }],
  ['wednesdays', { unit: 'weekday', mult: 3 }], ['wednesday', { unit: 'weekday', mult: 3 }], ['wed', { unit: 'weekday', mult: 3 }],
  ['thursdays', { unit: 'weekday', mult: 4 }], ['thursday', { unit: 'weekday', mult: 4 }], ['thu', { unit: 'weekday', mult: 4 }],
  ['fridays', { unit: 'weekday', mult: 5 }], ['friday', { unit: 'weekday', mult: 5 }], ['fri', { unit: 'weekday', mult: 5 }],
  ['saturdays', { unit: 'weekday', mult: 6 }], ['saturday', { unit: 'weekday', mult: 6 }], ['sat', { unit: 'weekday', mult: 6 }],
  ['sundays', { unit: 'weekday', mult: 0 }], ['sunday', { unit: 'weekday', mult: 0 }], ['sun', { unit: 'weekday', mult: 0 }],
  ['weekday', { unit: 'special', mult: SPECIAL_WEEKDAY }], ['weekdays', { unit: 'special', mult: SPECIAL_WEEKDAY }],
];

/** timelib_lookup_relunit: reads a word ([A-Za-zµ]+ / "µs") and looks it up (case-insensitive). */
function lookupRelunit(c: Cursor): RelUnit | null {
  const m = /^[A-Za-zµ]+/.exec(c.s.slice(c.p));
  if (!m) return null;
  const word = m[0].toLowerCase();
  for (const [name, unit] of RELUNITS) {
    if (name === word) {
      c.p += m[0].length;
      return unit;
    }
  }
  return null;
}

const RELTEXT: Record<string, [number, number]> = {
  last: [-1, 0], previous: [-1, 0], this: [0, 1], first: [1, 0], next: [1, 0], second: [2, 0], third: [3, 0],
  fourth: [4, 0], fifth: [5, 0], sixth: [6, 0], seventh: [7, 0], eight: [8, 0], eighth: [8, 0], ninth: [9, 0],
  tenth: [10, 0], eleventh: [11, 0], twelfth: [12, 0],
};

/** timelib_get_relative_text: returns [amount, behavior]. */
function getRelativeText(c: Cursor): [number, number] {
  eatSpaces(c);
  const m = /^[A-Za-z]+/.exec(c.s.slice(c.p));
  if (!m) return [0, 0];
  const entry = RELTEXT[m[0].toLowerCase()];
  c.p += m[0].length;
  return entry ?? [0, 0];
}

/** timelib_get_signed_nr. */
function getSignedNr(c: Cursor, maxLength: number): number {
  let sign = 1;
  while (!c.eof() && !/[0-9+-]/.test(c.ch)) c.p++;
  while (c.ch === '+' || c.ch === '-') {
    if (c.ch === '-') sign = -sign;
    c.p++;
    eatSpaces(c);
  }
  const n = getNr(c, maxLength);
  return sign * n;
}

function setRelative(c: Cursor, amount: number, behavior: number, t: TimelibTime, keepTime: boolean): void {
  const unit = lookupRelunit(c);
  if (!unit) return;
  const r = t.relative;
  switch (unit.unit) {
    case 'us': r.us += amount * unit.mult; break;
    case 's': r.s += amount * unit.mult; break;
    case 'i': r.i += amount * unit.mult; break;
    case 'h': r.h += amount * unit.mult; break;
    case 'd': r.d += amount * unit.mult; break;
    case 'm': r.m += amount * unit.mult; break;
    case 'y': r.y += amount * unit.mult; break;
    case 'weekday':
      r.haveWeekdayRelative = true;
      if (!keepTime) unhaveTime(t);
      r.d += (amount > 0 ? amount - 1 : amount) * 7;
      r.weekday = unit.mult;
      r.weekdayBehavior = behavior;
      break;
    case 'special':
      r.haveSpecialRelative = true;
      if (!keepTime) unhaveTime(t);
      r.specialType = unit.mult;
      r.specialAmount = amount;
      break;
  }
}

// TIMELIB_* macros ---------------------------------------------------------------------------

class ScanError extends Error {}

function haveTime(t: TimelibTime, pos: number, ch: string): void {
  if (t.haveTime) {
    t.errors.push({ position: pos, char: ch, message: 'Double time specification' });
    throw new ScanError();
  }
  t.haveTime = true;
  t.h = 0; t.i = 0; t.s = 0; t.us = 0;
}
function unhaveTime(t: TimelibTime): void {
  t.haveTime = false;
  t.h = 0; t.i = 0; t.s = 0; t.us = 0;
}
function haveDate(t: TimelibTime, pos: number, ch: string): void {
  if (t.haveDate) {
    t.errors.push({ position: pos, char: ch, message: 'Double date specification' });
    throw new ScanError();
  }
  t.haveDate = true;
}
function unhaveDate(t: TimelibTime): void {
  t.haveDate = false;
  t.d = 0; t.m = 0; t.y = 0;
}
function haveRelative(t: TimelibTime): void {
  t.haveRelative = true;
}
function haveTz(t: TimelibTime, pos: number, ch: string): boolean {
  if (t.haveZone) {
    if (t.haveZone > 1) {
      t.errors.push({ position: pos, char: ch, message: 'Double timezone specification' });
      throw new ScanError();
    }
    t.haveZone++;
    return false;
  }
  t.haveZone++;
  return true;
}

/**
 * timelib_parse_zone: parses a timezone at the cursor (offset, abbreviation or identifier).
 * Returns the zone or null with an error recorded.
 */
function parseZone(c: Cursor, t: TimelibTime): CarbonTimeZone | null {
  while (c.ch === ' ' || c.ch === '\t' || c.ch === '(') c.p++;
  if (/^GMT[+-]/.test(c.s.slice(c.p, c.p + 4))) c.p += 3;
  const start = c.p;
  if (c.ch === '+' || c.ch === '-') {
    const m = /^([+-])(\d{1,2})(?::?(\d{2}))?(?::?(\d{2}))?/.exec(c.s.slice(c.p));
    if (!m) return null;
    c.p += m[0].length;
    let h = Number(m[2]);
    let mi = m[3] === undefined ? 0 : Number(m[3]);
    // timelib: "+HMM"/"+HHMM" without colon when 3-4 digits
    if (m[3] === undefined && (m[2] as string).length <= 2) {
      mi = 0;
    }
    if (h > 99 || mi > 59) return null;
    const sign = m[1] === '-' ? -1 : 1;
    h = sign * h;
    while ((c.ch as string) === ')') c.p++;
    return new CarbonTimeZone(`${m[1]}${String(Math.abs(h)).padStart(2, '0')}:${String(mi).padStart(2, '0')}`);
  }
  let word = '';
  while (!c.eof() && c.ch !== ')' && c.ch !== ' ' && c.ch !== '\t') {
    word += c.ch;
    c.p++;
  }
  while (c.ch === ')') c.p++;
  if (word === '') return null;
  try {
    return new CarbonTimeZone(word);
  } catch {
    t.errors.push({ position: start, char: c.s[start] ?? '', message: 'The timezone could not be found in the database' });
    return null;
  }
}

function zoneAction(c: Cursor, t: TimelibTime, pos: number): void {
  // TIMELIB_HAVE_TZ runs first: a second zone is a warning and its text is skipped without a lookup
  // (a third one is an error); measured: "a week ago" → zone "A", "week" ignored
  if (t.haveZone) {
    haveTz(t, pos, c.s[pos] ?? '');
    c.p = c.s.length; // the cursor is bounded by the matched token
    return;
  }
  const z = parseZone(c, t);
  if (haveTz(t, pos, c.s[pos] ?? '') && z) t.zone = z;
}

// ---------------------------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------------------------

type Action = (c: Cursor, t: TimelibTime, text: string, pos: number) => void;
interface Rule {
  name: string;
  re: RegExp;
  action: Action;
}

const rules: Rule[] = [];
function rule(name: string, pattern: string, action: Action): void {
  rules.push({ name, re: new RegExp(pattern, 'y'), action });
}


/**
 * A zone inside a time / date-time token (scanner_parse_zone): set without TIMELIB_HAVE_TZ, so it does
 * not count as a zone — a later standalone zone is then read (and looked up) as the first one.
 * Measured: "Jun 15 23:59:59 +500 ms" → "The timezone could not be found in the database" for "ms".
 */
function trailingZone(c: Cursor, t: TimelibTime, end: number, pos: number): void {
  eatSpaces(c);
  if (c.p >= end) return;
  inTokenZone(c, t, pos);
}

/** scanner_parse_zone inside a token: errors are reported at the token's start, as timelib does. */
function inTokenZone(c: Cursor, t: TimelibTime, tokenStart: number): void {
  const before = t.errors.length;
  const z = parseZone(c, t);
  if (z) t.zone = z;
  for (let i = before; i < t.errors.length; i++) {
    const e = t.errors[i] as { position: number; char: string };
    e.position = tokenStart;
    e.char = c.s[tokenStart] ?? '';
  }
}

rule('yesterday', ci('yesterday'), (_c, t) => { haveRelative(t); unhaveTime(t); t.relative.d = -1; });
rule('now', ci('now'), () => {});
rule('noon', ci('noon'), (c, t, _x, p) => { unhaveTime(t); haveTime(t, p, c.s[p] ?? ''); t.h = 12; });
rule('midnight_today', alt(ci('midnight'), ci('today')), (_c, t) => { unhaveTime(t); });
rule('tomorrow', ci('tomorrow'), (_c, t) => { haveRelative(t); unhaveTime(t); t.relative.d = 1; });

rule('timestamp', timestamp, (c, t) => {
  haveRelative(t); unhaveDate(t); unhaveTime(t);
  t.haveZone = 1;
  c.p++;
  const neg = c.ch === '-';
  if (neg) c.p++;
  const m = /^[0-9]+/.exec(c.s.slice(c.p)) as RegExpExecArray;
  c.p += m[0].length;
  t.y = 1970; t.m = 1; t.d = 1; t.h = 0; t.i = 0; t.s = 0; t.us = 0;
  t.relative.s += (neg ? -1 : 1) * Number(m[0]);
  t.zone = new CarbonTimeZone('+00:00');
  t.isTimestamp = true;
});
rule('timestampms', timestampms, (c, t) => {
  haveRelative(t); unhaveDate(t); unhaveTime(t);
  t.haveZone = 1;
  c.p++;
  const neg = c.ch === '-';
  if (neg) c.p++;
  const m = /^([0-9]+)\.([0-9]{0,6})/.exec(c.s.slice(c.p)) as RegExpExecArray;
  c.p += m[0].length;
  t.y = 1970; t.m = 1; t.d = 1; t.h = 0; t.i = 0; t.s = 0; t.us = 0;
  const sign = neg ? -1 : 1;
  t.relative.s += sign * Number(m[1]);
  t.relative.us = sign * Number((m[2] as string).padEnd(6, '0'));
  t.zone = new CarbonTimeZone('+00:00');
  t.isTimestamp = true;
});

rule('firstdayof', firstdayof, (_c, t) => { haveRelative(t); t.relative.firstLastDayOf = 1; });
rule('lastdayof', lastdayof, (_c, t) => { haveRelative(t); t.relative.firstLastDayOf = 2; });

rule('backof', `${backof}|${frontof}`, (c, t, text, p) => {
  unhaveTime(t); haveTime(t, p, c.s[p] ?? '');
  const isBack = /^b/i.test(text);
  c.p += isBack ? 8 : 9;
  const h = getNr(c, 2);
  let hour = h;
  if (/[AaPp]/.test(c.s.slice(c.p))) hour += meridianAdjust(c, h);
  if (isBack) { t.h = hour; t.i = 15; } else { t.h = hour - 1; t.i = 45; }
});

rule('weekdayof', weekdayof, (c, t) => {
  haveRelative(t);
  t.relative.haveSpecialRelative = true;
  const [i, behavior] = getRelativeText(c);
  eatSpaces(c);
  if (i > 0) {
    t.relative.specialType = SPECIAL_DAY_OF_WEEK_IN_MONTH;
    setRelative(c, i, 1, t, false);
  } else {
    t.relative.specialType = SPECIAL_LAST_DAY_OF_WEEK_IN_MONTH;
    setRelative(c, i, behavior, t, false);
  }
  // consume " of"
  eatSpaces(c);
  c.p += 2;
});

const timeAction12: Action = (c, t, _x, p) => {
  haveTime(t, p, c.s[p] ?? '');
  const h = getNr(c, 2);
  t.h = h;
  if (/^[:.]/.test(c.ch)) {
    t.i = getNr(c, 2);
    if (/^[:.][0-9]/.test(c.s.slice(c.p, c.p + 2))) t.s = getNr(c, 2);
  }
  t.h += meridianAdjust(c, h);
};
rule('timetiny12', timetiny12, timeAction12);
rule('timeshort12', timeshort12, timeAction12);
rule('timelong12', timelong12, timeAction12);

rule('mssqltime', mssqltime, (c, t, _x, p) => {
  haveTime(t, p, c.s[p] ?? '');
  const h = getNr(c, 2);
  t.h = h;
  t.i = getNr(c, 2);
  t.s = getNr(c, 2);
  if (c.ch === ':' || c.ch === '.') t.us = getFracMicro(c);
  t.h += meridianAdjust(c, h);
});

const time24Action: Action = (c, t, text, p) => {
  const end = p + text.length;
  haveTime(t, p, c.s[p] ?? '');
  t.h = getNr(c, 2);
  // timelib reads the minutes only after ':' or '.' ("t10" = 10:00; HAVE_TIME already set them to 0)
  if (c.ch === ':' || c.ch === '.') {
    t.i = getNr(c, 2);
    if (/^[:.][0-9]/.test(c.s.slice(c.p, c.p + 2))) {
      t.s = getNr(c, 2);
      if (c.ch === '.') t.us = getFracMicro(c);
    }
  }
  trailingZone(c, t, end, p);
};
// timetiny24 was defined but never registered (found by the linter in M7): "t10", "2026-06-15T10"
rule('timetiny24', timetiny24, time24Action);
rule('timeshort24', timeshort24, time24Action);
rule('timelong24', timelong24, time24Action);
rule('iso8601long', iso8601long, time24Action);
// iso8601normtz is not a rule of its own: timelib comments it out of the time rule (parse_date.re);
// it only takes part in dateshortwithtimelongtz

rule('gnunocolon', gnunocolon, (c, t, _x, p) => {
  if (c.ch === 't' || c.ch === 'T') c.p++;
  // timelib: have_time 0 → time; 1 → a 4-digit year; otherwise "Double time specification"
  if (!t.haveTime) {
    t.haveTime = true;
    t.h = getNr(c, 2);
    t.i = getNr(c, 2);
    t.s = 0;
  } else if (!gnuYear.has(t)) {
    gnuYear.add(t);
    t.y = getNr(c, 4);
  } else {
    t.errors.push({ position: p, char: c.s[p] ?? '', message: 'Double time specification' });
    throw new ScanError();
  }
});
const gnuYear = new WeakSet<TimelibTime>();

rule('iso8601nocolon', iso8601nocolon, (c, t, text, p) => {
  const end = p + text.length;
  haveTime(t, p, c.s[p] ?? '');
  if (c.ch === 't' || c.ch === 'T') c.p++;
  t.h = getNr(c, 2);
  t.i = getNr(c, 2);
  t.s = getNr(c, 2);
  trailingZone(c, t, end, p);
});

rule('americanshort', americanshort, (c, t, _x, p) => {
  haveDate(t, p, c.s[p] ?? '');
  t.m = getNr(c, 2);
  t.d = getNr(c, 2);
  skipDaySuffix(c);
});
rule('american', american, (c, t, _x, p) => {
  haveDate(t, p, c.s[p] ?? '');
  t.m = getNr(c, 2);
  t.d = getNr(c, 2);
  skipDaySuffix(c);
  const [y, len] = getNrEx(c, 4);
  t.y = processYear(y, len);
});
rule('iso8601date4', iso8601date4, (c, t, _x, p) => {
  haveDate(t, p, c.s[p] ?? '');
  const neg = c.ch === '-';
  if (c.ch === '+' || c.ch === '-') c.p++;
  t.y = getNr(c, 4) * (neg ? -1 : 1);
  t.m = getNr(c, 2);
  t.d = getNr(c, 2);
});
rule('iso8601dateslash', iso8601dateslash, (c, t, _x, p) => {
  haveDate(t, p, c.s[p] ?? '');
  t.y = getNr(c, 4);
  t.m = getNr(c, 2);
  t.d = getNr(c, 2);
  if (c.ch === '/') c.p++;
});
rule('dateslash', dateslash, (c, t, _x, p) => {
  haveDate(t, p, c.s[p] ?? '');
  t.y = getNr(c, 4);
  t.m = getNr(c, 2);
  t.d = getNr(c, 2);
  skipDaySuffix(c);
});
rule('iso8601date2', iso8601date2, (c, t, _x, p) => {
  haveDate(t, p, c.s[p] ?? '');
  const [y, len] = getNrEx(c, 4);
  t.y = processYear(y, len);
  t.m = getNr(c, 2);
  t.d = getNr(c, 2);
});
rule('iso8601datex', iso8601datex, (c, t, _x, p) => {
  haveDate(t, p, c.s[p] ?? '');
  const neg = c.ch === '-';
  c.p++;
  const m = /^[0-9]+/.exec(c.s.slice(c.p)) as RegExpExecArray;
  c.p += m[0].length;
  t.y = Number(m[0]) * (neg ? -1 : 1);
  t.m = getNr(c, 2);
  t.d = getNr(c, 2);
});
rule('gnudateshorter', gnudateshorter, (c, t, _x, p) => {
  haveDate(t, p, c.s[p] ?? '');
  const [y, len] = getNrEx(c, 4);
  t.y = processYear(y, len);
  t.m = getNr(c, 2);
  t.d = 1;
});
rule('gnudateshort', gnudateshort, (c, t, _x, p) => {
  haveDate(t, p, c.s[p] ?? '');
  const [y, len] = getNrEx(c, 4);
  t.y = processYear(y, len);
  t.m = getNr(c, 2);
  t.d = getNr(c, 2);
  skipDaySuffix(c);
});
rule('datefull', datefull, (c, t, _x, p) => {
  haveDate(t, p, c.s[p] ?? '');
  t.d = getNr(c, 2);
  skipDaySuffix(c);
  t.m = getMonth(c);
  const [y, len] = getNrEx(c, 4);
  t.y = processYear(y, len);
});
rule('pointeddate4', pointeddate4, (c, t, _x, p) => {
  haveDate(t, p, c.s[p] ?? '');
  t.d = getNr(c, 2);
  t.m = getNr(c, 2);
  t.y = getNr(c, 4);
});
rule('pointeddate2', pointeddate2, (c, t, _x, p) => {
  haveDate(t, p, c.s[p] ?? '');
  t.d = getNr(c, 2);
  t.m = getNr(c, 2);
  const [y, len] = getNrEx(c, 2);
  t.y = processYear(y, len);
});
rule('datenoday', datenoday, (c, t, _x, p) => {
  haveDate(t, p, c.s[p] ?? '');
  t.m = getMonth(c);
  t.y = getNr(c, 4);
  t.d = 1;
});
rule('datenodayrev', datenodayrev, (c, t, _x, p) => {
  haveDate(t, p, c.s[p] ?? '');
  t.y = getNr(c, 4);
  t.m = getMonth(c);
  t.d = 1;
});
rule('datetextual', datetextual, (c, t, _x, p) => {
  haveDate(t, p, c.s[p] ?? '');
  t.m = getMonth(c);
  t.d = getNr(c, 2);
  skipDaySuffix(c);
  const [y, len] = getNrEx(c, 4);
  t.y = processYear(y, len);
});
rule('datenoyear', datenoyear, (c, t, _x, p) => {
  haveDate(t, p, c.s[p] ?? '');
  t.m = getMonth(c);
  t.d = getNr(c, 2);
  skipDaySuffix(c);
});
rule('datenoyearrev', datenoyearrev, (c, t, _x, p) => {
  haveDate(t, p, c.s[p] ?? '');
  t.d = getNr(c, 2);
  skipDaySuffix(c);
  t.m = getMonth(c);
});
rule('datenocolon', datenocolon, (c, t, _x, p) => {
  haveDate(t, p, c.s[p] ?? '');
  t.y = getNr(c, 4);
  t.m = getNr(c, 2);
  t.d = getNr(c, 2);
});

const dateTimeAction = (withFrac: boolean, withTz: boolean): Action => (c, t, text, p) => {
  const end = p + text.length;
  haveTime(t, p, c.s[p] ?? '');
  haveDate(t, p, c.s[p] ?? '');
  t.y = getNr(c, 4);
  t.m = getNr(c, 2);
  t.d = getNr(c, 2);
  t.h = getNr(c, 2);
  t.i = getNr(c, 2);
  t.s = getNr(c, 2);
  if (withFrac && c.ch === '.') t.us = getFracMicro(c);
  if (withTz && c.p < end) zoneAction(c, t, p);
};
rule('xmlrpc', `${xmlrpc}|${xmlrpcnocolon}`, dateTimeAction(false, false));
rule('soap', soap, dateTimeAction(true, true));
rule('wddx', wddx, dateTimeAction(false, false));
rule('exif', exif, dateTimeAction(false, false));

rule('pgydotd', pgydotd, (c, t, _x, p) => {
  haveDate(t, p, c.s[p] ?? '');
  t.y = getNr(c, 4);
  t.d = getNr(c, 3);
  t.m = 1;
});
rule('isoweekday', `${isoweekday}|${isoweek}`, (c, t, text, p) => {
  haveDate(t, p, c.s[p] ?? '');
  haveRelative(t);
  t.y = getNr(c, 4);
  const w = getNr(c, 2);
  let d = 1;
  if (/-?[0-7]$/.test(text) && /W\d{2}-?[0-7]$/.test(text)) d = getNr(c, 1);
  t.m = 1;
  t.d = 1;
  t.relative.d = daynrFromWeeknr(t.y, w, d);
});
rule('pgtextshort', pgtextshort, (c, t, _x, p) => {
  haveDate(t, p, c.s[p] ?? '');
  t.m = getMonth(c);
  t.d = getNr(c, 2);
  const [y, len] = getNrEx(c, 4);
  t.y = processYear(y, len);
});
rule('pgtextreverse', pgtextreverse, (c, t, _x, p) => {
  haveDate(t, p, c.s[p] ?? '');
  const [y, len] = getNrEx(c, 4);
  t.y = processYear(y, len);
  t.m = getMonth(c);
  t.d = getNr(c, 2);
});
rule('clf', clf, (c, t, text, p) => {
  const end = p + text.length;
  haveTime(t, p, c.s[p] ?? '');
  haveDate(t, p, c.s[p] ?? '');
  t.d = getNr(c, 2);
  t.m = getMonth(c);
  t.y = getNr(c, 4);
  t.h = getNr(c, 2);
  t.i = getNr(c, 2);
  t.s = getNr(c, 2);
  trailingZone(c, t, end, p);
});
rule('year4', year4, (c, t) => {
  // timelib "year4" rule: a lone 4-digit number is a year only after a date; handled by gnunocolon.
  t.y = getNr(c, 4);
});

const dateShortWithTime = (meridianTime: boolean, withTz: boolean): Action => (c, t, text, p) => {
  const end = p + text.length;
  haveDate(t, p, c.s[p] ?? '');
  t.m = getMonth(c);
  t.d = getNr(c, 2);
  haveTime(t, p, c.s[p] ?? '');
  const h = getNr(c, 2);
  t.h = h;
  t.i = getNr(c, 2);
  if (meridianTime) {
    // dateshortwithtime*12: seconds after ':' or '.', then the meridian; no zone
    if (/^[:.][0-9]/.test(c.s.slice(c.p, c.p + 2))) {
      t.s = getNr(c, 2);
      if (c.ch === '.') t.us = getFracMicro(c);
    }
    t.h += meridianAdjust(c, h);
    return;
  }
  // dateshortwithtime(short|long|longtz): seconds only after ':', then whatever is left is a zone
  // (measured: "Sept 22 04.08.37" → ".37" is read as a zone → "The timezone could not be found")
  if (c.ch === ':') {
    t.s = getNr(c, 2);
    if ((c.ch as string) === '.') t.us = getFracMicro(c); // getNr() moved the cursor
  }
  void withTz;
  if (c.p < end) inTokenZone(c, t, p);
};
rule('ago', ci('ago'), (c, t) => {
  const r = t.relative;
  // timelib negates y…s and the weekday, not the microseconds (measured: "+500 ms 3 days ago")
  r.y = -r.y; r.m = -r.m; r.d = -r.d; r.h = -r.h; r.i = -r.i; r.s = -r.s;
  r.weekday = -r.weekday;
  if (r.weekday === 0) r.weekday = -7;
  if (r.haveSpecialRelative && r.specialType === SPECIAL_WEEKDAY) r.specialAmount = -r.specialAmount;
  c.p += 3;
});
rule('daytext', daytext, (c, t) => {
  haveRelative(t);
  t.relative.haveWeekdayRelative = true;
  unhaveTime(t);
  const unit = lookupRelunit(c);
  // timelib uses the relunit multiplier even for "weekday(s)" (TIMELIB_SPECIAL_WEEKDAY = 1 → Monday)
  t.relative.weekday = unit ? unit.mult : 0;
  if (t.relative.weekdayBehavior !== 2) t.relative.weekdayBehavior = 1;
});
rule('relativetextweek', relativetextweek, (c, t) => {
  haveRelative(t);
  while (!c.eof()) {
    const [i, behavior] = getRelativeText(c);
    eatSpaces(c);
    setRelative(c, i, behavior, t, false);
    t.relative.weekdayBehavior = 2;
    if (!t.relative.haveWeekdayRelative) {
      t.relative.haveWeekdayRelative = true;
      t.relative.weekday = 1;
    }
    break;
  }
});
rule('relativetext', relativetext, (c, t, text, p) => {
  const end = p + text.length;
  haveRelative(t);
  while (c.p < end) {
    const [i, behavior] = getRelativeText(c);
    eatSpaces(c);
    setRelative(c, i, behavior, t, false);
  }
});
rule('monthfull_abbr', alt(monthfull, monthabbr), (c, t, _x, p) => {
  haveDate(t, p, c.s[p] ?? '');
  t.m = getMonth(c);
});
rule('tzcorrection_tz', alt(tzcorrection, tz), (c, t, _x, p) => {
  zoneAction(c, t, p);
});
rule('dateshortwithtimeshort12', dateshortwithtimeshort12, dateShortWithTime(true, false));
rule('dateshortwithtimelong12', dateshortwithtimelong12, dateShortWithTime(true, false));
rule('dateshortwithtimeshort', dateshortwithtimeshort, dateShortWithTime(false, false));
rule('dateshortwithtimelong', dateshortwithtimelong, dateShortWithTime(false, false));
rule('dateshortwithtimelongtz', dateshortwithtimelongtz, dateShortWithTime(false, true));

rule('relative', relative, (c, t, text, p) => {
  const end = p + text.length;
  haveRelative(t);
  while (c.p < end) {
    const i = getSignedNr(c, 24);
    eatSpaces(c);
    setRelative(c, i, 1, t, true);
  }
});
rule('separator', '[ .,\\t]', (c) => { c.p++; });

/** timelib_daynr_from_weeknr(iy, iw, id). */
function daynrFromWeeknr(iy: number, iw: number, id: number): number {
  // day of week of Jan 1st
  const dow = dowOf(iy, 1, 1);
  const day = 0 - (dow > 4 ? dow - 7 : dow);
  return day + ((iw - 1) * 7) + id;
}
function dowOf(y: number, m: number, d: number): number {
  // Zeller-free: use Date-independent algorithm
  const t = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4];
  let yy = y;
  if (m < 3) yy -= 1;
  return ((yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) + (t[m - 1] as number) + d) % 7 + 7) % 7;
}

// ---------------------------------------------------------------------------------------------

/** Scans a time string into a TimelibTime record (timelib_strtotime). */
export function scan(input: string): TimelibTime {
  const t = newTime();
  // timelib strips leading/trailing whitespace
  const s = input.replace(/^[ \t\n\r\v\f]+/, '').replace(/[ \t\n\r\v\f]+$/, '');
  if (s === '') {
    t.errors.push({ position: 0, char: '', message: 'Empty string' });
    return t;
  }
  const c = new Cursor(s, 0);
  try {
    while (!c.eof()) {
      let best: Rule | null = null;
      let bestLen = 0;
      for (const r of rules) {
        r.re.lastIndex = c.p;
        const m = r.re.exec(s);
        if (m && m[0].length > bestLen) {
          best = r;
          bestLen = m[0].length;
        }
      }
      if (best === null) {
        t.errors.push({ position: c.p, char: c.ch, message: 'Unexpected character' });
        c.p++;
        continue;
      }
      const start = c.p;
      const end = start + bestLen;
      const text = s.slice(start, end);
      // timelib actions only see the matched token (TIMELIB_INIT copies it): bound the cursor
      const tokenCursor = new Cursor(s.slice(0, end), start);
      best.action(tokenCursor, t, text, start);
      c.p = end;
    }
  } catch (e) {
    if (!(e instanceof ScanError)) throw e;
  }
  return t;
}

/** For diagnostics/tests: names of the rules, in priority order. */
export const RULE_NAMES = rules.map((r) => r.name);

/** For diagnostics/tests: every rule matching at `position`, with the matched text (longest wins). */
export function matchesAt(input: string, position = 0): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (const r of rules) {
    r.re.lastIndex = position;
    const m = r.re.exec(input);
    if (m) out.push([r.name, m[0]]);
  }
  return out.sort((a, b) => b[1].length - a[1].length);
}
