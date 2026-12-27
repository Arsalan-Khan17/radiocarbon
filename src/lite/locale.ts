/**
 * Languages for radiocarbon/lite. The modules `radiocarbon/locales/<id>` work with both libraries: they
 * write to two globalThis stores, read here. English is built in. A language that was not imported gives
 * English, as the full library does in a browser.
 */
type Fn = (...args: unknown[]) => unknown;
export type Message = string | number | Fn | undefined;
type Messages = Record<string, unknown>;
type Entry = { packed?: Messages; messages?: Messages };

const stores = globalThis as unknown as Record<symbol, unknown>;
const words = (text: string) => text.split(' ');
export const MONTHS = words('January February March April May June July August September October November December');
export const DAYS = words('Sunday Monday Tuesday Wednesday Thursday Friday Saturday');
const short = (names: string[], length = 3) => names.map((name) => name.slice(0, length));

export const ordinalSuffix = (n: number): string => (n % 100 > 3 && n % 100 < 21 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'));

const EN: Messages = {
  ago: ':time ago', from_now: ':time from now', after: ':time after', before: ':time before',
  a_second: '{0,1}a few seconds|[-Inf,Inf]:count seconds',
  y: ':countyr|:countyrs', m: ':countmo|:countmos', w: ':countw', d: ':countd', h: ':counth', min: ':countm', s: ':counts',
  months: MONTHS, months_short: short(MONTHS), weekdays: DAYS, weekdays_short: short(DAYS), weekdays_min: short(DAYS, 2),
  ordinal: (n: number) => n + ordinalSuffix(n),
  formats: { LT: 'h:mm A', LTS: 'h:mm:ss A', L: 'MM/DD/YYYY', LL: 'MMMM D, YYYY', LLL: 'MMMM D, YYYY h:mm A', LLLL: 'dddd, MMMM D, YYYY h:mm A' },
  list: [', ', ' and '], meridiem: ['AM', 'PM'],
};
for (const unit of words('year month week day hour minute second')) {
  EN[unit] = `:count ${unit}|:count ${unit}s`;
  EN[`a_${unit}`] ??= `a${unit === 'hour' ? 'n' : ''} ${unit}|:count ${unit}s`;
}

const registered = (locale: string) => (stores[Symbol.for('radiocarbon.locales.2')] as Map<string, Entry> | undefined)?.get(locale);
/** fr_CA → fr. Not for a language in another script, which must not mix with it (Symfony's list). */
const parent = (locale: string) => (/^((az|bs|uz)_Cyrl|(pa|uz)_Arab|(shi|sr|vai)_Latn|yue_Hans|zh_Hant)$/.test(locale) ? '' : locale.slice(0, Math.max(0, locale.lastIndexOf('_'))));
/** The language itself or, when only that was imported, the one it belongs to: fr_CA → fr. */
const entry = (locale: string): Entry | undefined => (locale ? (registered(locale) ?? entry(parent(locale))) : undefined);

const ALIASES: Record<string, string> = { me: 'sr_Latn_ME', scr: 'sh' };
/** fr-ca, FR_CA → fr_CA; zh-hant → zh_Hant. Ids that are registered as written stay as they are. */
export const normalizeLocale = (locale: string): string =>
  registered(locale) ? locale : ALIASES[locale] ?? locale.toLowerCase().replace(/[-_]([a-z]{2,}|\d{2,})/g, (_, part: string) => `_${part.length < 3 || /^(yue|iso)$/.test(part) ? part.toUpperCase() : part[0]!.toUpperCase() + part.slice(1)}`);

/** A message by its flat key ("months.0", "formats.LL"), whichever library stored the language. */
export function message(locale: string, key: string): Message {
  const dot = key.lastIndexOf('.');
  const find = ({ messages, packed = {} }: Entry): unknown => {
    const value = messages ? messages[key] : packed[key] ?? (packed[key.slice(0, Math.max(dot, 0))] as Messages | undefined)?.[key.slice(dot + 1)];
    return value && typeof value === 'object' && !('$fn' in value) ? undefined : value; // a group is not a message
  };
  let value: unknown;
  if (!entry(locale)) value = find({ packed: EN });
  for (let id = locale; id && (value ?? undefined) === undefined; id = parent(id)) value = find(registered(id) ?? {});
  if (value && typeof value === 'object') value = (stores[Symbol.for('radiocarbon.localeFunctions')] as Record<string, Fn> | undefined)?.[(value as { $fn: string }).$fn];
  return (value ?? undefined) as Message;
}

const TWO_FORMS = / (af|bn|bg|ca|da|de|el|en|en_US|eo|es|et|eu|fa|fi|fo|fur|fy|gl|gu|ha|he|hu|is|it|ku|lb|ml|mn|mr|nah|nb|ne|nl|nn|no|oc|om|or|pa|pap|ps|pt|so|sq|sv|sw|ta|te|tk|ur|zu) /;

/** Which form a number takes: the rules of src/i18n/Translator.ts (Symfony), for whole numbers. */
function pluralForm(n: number, locale: string): number {
  const id = locale.replace(/[_@][A-Za-z][a-z]{2,}/g, '');
  const key = ` ${id !== 'pt_BR' && id.length > 3 ? id.slice(0, id.lastIndexOf('_')) : id} `;
  const is = (list: string) => ` ${list} `.includes(key);
  const [t, h] = [n % 10, n % 100];
  if (TWO_FORMS.test(key)) return +(n !== 1);
  if (is('am bh fil fr gun hi hy ln mg nso pt_BR ti wa')) return +(n > 1);
  if (is('be bs hr ru sh sr uk')) return t === 1 && h !== 11 ? 0 : t > 1 && t < 5 && (h < 10 || h > 19) ? 1 : 2;
  if (is('cs sk')) return n === 1 ? 0 : n > 1 && n < 5 ? 1 : 2;
  if (is('ga')) return n === 1 ? 0 : n === 2 ? 1 : 2;
  if (is('lt')) return t === 1 && h !== 11 ? 0 : t > 1 && (h < 10 || h > 19) ? 1 : 2;
  if (is('sl')) return h === 1 ? 0 : h === 2 ? 1 : h === 3 || h === 4 ? 2 : 3;
  if (is('mk')) return +(t !== 1);
  if (is('mt')) return n === 1 ? 0 : !n || (h > 1 && h < 11) ? 1 : h > 10 && h < 20 ? 2 : 3;
  if (is('lv')) return !n ? 0 : t === 1 && h !== 11 ? 1 : 2;
  if (is('pl')) return n === 1 ? 0 : t > 1 && t < 5 && (h < 12 || h > 14) ? 1 : 2;
  if (is('cy')) return n === 1 ? 0 : n === 2 ? 1 : n === 8 || n === 11 ? 2 : 3;
  if (is('ro')) return n === 1 ? 0 : !n || (h > 0 && h < 20) ? 1 : 2;
  if (is('ar')) return n < 3 ? n : h > 2 && h < 11 ? 3 : h > 10 ? 4 : 5;
  return 0;
}

const limit = (text: string) => (text.includes('Inf') ? (text[0] === '-' ? -Infinity : Infinity) : +text);

/** A message for a number: explicit cases ({1}, [2,Inf[) first, then the language's plural rule. */
export function choose(locale: string, key: string, n: number, space: string): string | undefined {
  const text = message(locale, key);
  if (text === undefined) return undefined;
  const forms: string[] = [];
  let chosen: string | undefined;
  for (const raw of String(text).split('|')) {
    const part = raw.trim();
    const m = /^(?:\{([^}]*)\}|([[\]])([^,]*),([^[\]]*)([[\]]))\s*([^]*)$/.exec(part);
    if (!m) forms.push(part.replace(/^\w+:\s*/, ''));
    else if (m[1] !== undefined ? m[1].split(',').some((x) => +x === n) : (m[2] === '[' ? n >= limit(m[3]!) : n > limit(m[3]!)) && (m[5] === ']' ? n <= limit(m[4]!) : n < limit(m[4]!))) {
      chosen = m[6]!;
      break;
    }
  }
  chosen ??= forms[pluralForm(n, entry(locale) ? locale : 'en')] ?? forms[0] ?? '';
  return chosen.replace(/:optional-space|[%:]count%?/g, (x) => (x[1] === 'o' ? space : String(n)));
}

/** Digits of the language (Persian, Arabic…), for the O tokens of isoFormat(). */
export function altNumber(locale: string, n: number): string {
  const digits = (value: number) => message(locale, `alt_numbers.${value}`);
  const whole = digits(n);
  if (whole !== undefined) return String(whole);
  const size = digits(99) !== undefined ? 100 : 10;
  if (n < size || digits(9) === undefined) return String(n);
  let start = '';
  if (size > 10) for (const power of [10000, 1000, 100]) { // Japanese: 2024 is 2 thousand 24
    const word = message(locale, `alt_numbers_pow.${power}`);
    const count = Math.floor(n / power);
    if (word === undefined || !count || count > 9) continue;
    start += `${count > 1 ? digits(count) : ''}${word}`;
    n %= power;
  }
  let text = '';
  for (; n; n = Math.floor(n / size)) text = String(digits(n % size) ?? n % size) + text;
  return start + text;
}
