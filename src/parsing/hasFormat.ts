/**
 * Carbon Factory::hasFormat() / hasFormatWithModifiers() (regex validation of a date string
 * against a PHP date format), ported from Factory.php matchFormatPattern().
 */
const REGEX_FORMATS: Record<string, string> = {
  d: '(3[01]|[12][0-9]|0[1-9])',
  D: '(Sun|Mon|Tue|Wed|Thu|Fri|Sat)',
  j: '([123][0-9]|[1-9])',
  l: '([a-zA-Z]{2,})',
  N: '([1-7])',
  S: '(st|nd|rd|th)',
  w: '([0-6])',
  z: '(36[0-5]|3[0-5][0-9]|[12][0-9]{2}|[1-9]?[0-9])',
  W: '(5[012]|[1-4][0-9]|0?[1-9])',
  F: '([a-zA-Z]{2,})',
  m: '(1[012]|0[1-9])',
  M: '([a-zA-Z]{3})',
  n: '(1[012]|[1-9])',
  t: '(2[89]|3[01])',
  L: '(0|1)',
  o: '([1-9][0-9]{0,4})',
  Y: '([1-9]?[0-9]{4})',
  y: '([0-9]{2})',
  a: '(am|pm)',
  A: '(AM|PM)',
  B: '([0-9]{3})',
  g: '(1[012]|[1-9])',
  G: '(2[0-3]|1?[0-9])',
  h: '(1[012]|0[1-9])',
  H: '(2[0-3]|[01][0-9])',
  i: '([0-5][0-9])',
  s: '([0-5][0-9])',
  u: '([0-9]{1,6})',
  v: '([0-9]{1,3})',
  e: '([a-zA-Z]{1,5})|([a-zA-Z]*\\/[a-zA-Z]*)',
  I: '(0|1)',
  O: '([+-](1[0123]|0[0-9])[0134][05])',
  P: '([+-](1[0123]|0[0-9]):[0134][05])',
  p: '(Z|[+-](1[0123]|0[0-9]):[0134][05])',
  T: '([a-zA-Z]{1,5})',
  Z: '(-?[1-5]?[0-9]{1,4})',
  U: '([0-9]*)',
  c: '(([1-9]?[0-9]{4})-(1[012]|0[1-9])-(3[01]|[12][0-9]|0[1-9])T(2[0-3]|[01][0-9]):([0-5][0-9]):([0-5][0-9])[+-](1[012]|0[0-9]):([0134][05]))',
  r: '(([a-zA-Z]{3}), ([123][0-9]|0[1-9]) ([a-zA-Z]{3}) ([1-9]?[0-9]{4}) (2[0-3]|[01][0-9]):([0-5][0-9]):([0-5][0-9]) [+-](1[012]|0[0-9])([0134][05]))',
  X: '([+-][0-9]{4,})',
  x: '([+-]?[0-9]{4,})',
};

const MODIFIERS: Record<string, string> = {
  '*': '.+',
  ' ': '(?: |\\u00a0|\\u202f)',
  '#': '[;:\\/.,()-]',
  '?': '([^a]|[a])',
  '!': '',
  '|': '',
  '+': '',
};

const quote = (s: string) => s.replace(/[.\\+*?[^\]$(){}=!<>|:#/-]/g, '\\$&');

function matchFormatPattern(date: string, format: string, replacements: Record<string, string>): boolean {
  let regex = format.replace(/\0/g, '').split('\\\\').join('\\');
  const keys = Object.keys(replacements).map((k) => k.replace(/[\]\\^-]/g, '\\$&')).join('');
  regex = regex.replace(new RegExp(`(?<!\\\\)((?:\\\\{2})*)([${keys}])`, 'g'), (_m, esc: string, ch: string) => `\0${esc}${replacements[ch] ?? ch}\0`);
  regex = regex.replace(/(?<!\\)((?:\\{2})*)\\(\w)/g, '$1$2');
  const chunks = regex.split('\0').map((chunk, index) => {
    if (index % 2) return chunk;
    return chunk.replace(/\\.|./gs, (m) => quote(m[0] === '\\' && m.length > 1 ? (m[1] as string) : m));
  });
  try {
    return new RegExp(`^${chunks.join('')}$`).test(date);
  } catch {
    return false;
  }
}

/** Carbon hasFormat(): strict regex check (format characters only, format quoted first). */
export function hasFormat(date: string, format: string): boolean {
  return matchFormatPattern(date, quote(format), REGEX_FORMATS);
}

/** Carbon hasFormatWithModifiers(): also accepts createFromFormat modifiers (* # ? ! | + space). */
export function hasFormatWithModifiers(date: string | null, format: string): boolean {
  if (date === null) return false;
  return matchFormatPattern(date, format, { ...REGEX_FORMATS, ...MODIFIERS });
}
