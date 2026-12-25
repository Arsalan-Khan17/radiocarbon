/**
 * Localization on dates (Carbon Traits/Localization.php, Traits/Date.php isoFormat/translatedFormat/
 * calendar/meridiem/ordinal/getTranslated*Name, Traits/Eras.php, Traits/Difference.php diffForHumans).
 */
import { CarbonBase } from '../CarbonBase.js';
import { Translator } from '../../i18n/Translator.js';
import { pcreToRegExp } from '../../i18n/pcre.js';
import { CONSTANTS } from '../../core/units/index.js';
import { InvalidArgumentError } from '../../errors/index.js';
import { HUMAN } from '../../generated/magic.js';
import type { CarbonInterval } from '../../interval/CarbonInterval.js';
import { Factory } from '../../factory/Factory.js';

type D = unknown;
type Params = Record<string, unknown>;
export type HumanDiffOptions = {
  other?: D; syntax?: number | null; short?: boolean; parts?: number; options?: number; join?: boolean | string | [string, string];
  aUnit?: boolean; altNumbers?: boolean | string | string[]; minimumUnit?: string; skip?: string | string[]; locale?: string;
};

declare module '../CarbonBase.js' {
  interface CarbonBase {
    /** @internal Translator of this instance (local or factory). */
    _translator(): Translator;
    hasLocalTranslator(): boolean;
    getLocalTranslator(): Translator;
    setLocalTranslator(translator: Translator): this;
    locale(): string;
    locale(locale: string, ...fallbackLocales: string[]): this;
    getTranslationMessage(key: string, locale?: string | null, defaultValue?: string | null, translator?: Translator | null): unknown;
    translate(key: string, parameters?: Params, number?: number | string | null, translator?: Translator | null, altNumbers?: boolean): string;
    translateNumber(number: number): string;
    translateTimeStringTo(timeString: string, to?: string | null): string;
    getTranslatedDayName(context?: string | null, keySuffix?: string, defaultValue?: string | null): string;
    getTranslatedShortDayName(context?: string | null): string;
    getTranslatedMinDayName(context?: string | null): string;
    getTranslatedMonthName(context?: string | null, keySuffix?: string, defaultValue?: string | null): string;
    getTranslatedShortMonthName(context?: string | null): string;
    dayName(): string;
    shortDayName(): string;
    minDayName(): string;
    monthName(): string;
    shortMonthName(): string;
    meridiem(isLower?: boolean): string;
    upperMeridiem(): string;
    ordinal(key: string, period?: string | null): string;
    getAltNumber(key: string): string;
    getIsoFormats(locale?: string | null): Record<string, unknown>;
    getCalendarFormats(locale?: string | null): Record<string, unknown>;
    isoFormat(format: string, originalFormat?: string | null): string;
    translatedFormat(format: string): string;
    calendar(referenceTime?: D, formats?: Record<string, unknown>): string;
    localeDayOfWeek(): string;
    shortLocaleDayOfWeek(): string;
    localeMonth(): string;
    shortLocaleMonth(): string;
    eraName(): string;
    eraAbbr(): string;
    eraNarrow(): string;
    eraYear(): number;
    /** Carbon's toString(): JS-Date-like string (JS toString() follows __toString, D-24 #5). */
    toJsDateString(): string;
    diffForHumans(other?: D | HumanDiffOptions, syntax?: number | HumanDiffOptions | null, short?: boolean, parts?: number, options?: number | null): string;
    from(other?: D | HumanDiffOptions, syntax?: number | HumanDiffOptions | null, short?: boolean, parts?: number, options?: number | null): string;
    since(other?: D | HumanDiffOptions, syntax?: number | HumanDiffOptions | null, short?: boolean, parts?: number, options?: number | null): string;
    to(other?: D | HumanDiffOptions, syntax?: number | HumanDiffOptions | null, short?: boolean, parts?: number, options?: number | null): string;
    until(other?: D | HumanDiffOptions, syntax?: number | HumanDiffOptions | null, short?: boolean, parts?: number, options?: number | null): string;
    fromNow(syntax?: number | HumanDiffOptions | D | null, short?: boolean, parts?: number, options?: number | null): string;
    toNow(syntax?: number | HumanDiffOptions | null, short?: boolean, parts?: number, options?: number | null): string;
    ago(syntax?: number | HumanDiffOptions | D | null, short?: boolean, parts?: number, options?: number | null): string;
    timespan(other?: D, timezone?: string | null): string;
    shortAbsoluteDiffForHumans(...args: unknown[]): string;
    longAbsoluteDiffForHumans(...args: unknown[]): string;
    shortRelativeDiffForHumans(...args: unknown[]): string;
    longRelativeDiffForHumans(...args: unknown[]): string;
    shortRelativeToNowDiffForHumans(...args: unknown[]): string;
    longRelativeToNowDiffForHumans(...args: unknown[]): string;
    shortRelativeToOtherDiffForHumans(...args: unknown[]): string;
    longRelativeToOtherDiffForHumans(...args: unknown[]): string;
  }
}

const P = CarbonBase.prototype;

/** Translator of a factory (Carbon Factory::getTranslator(): `$this->translator ??= Translator::get()`). */
export function factoryTranslator(f: Factory): Translator {
  let t = f.getTranslator() as Translator | null;
  if (!(t instanceof Translator)) {
    t = Translator.get();
    f.setTranslator(t);
  }
  return t;
}

P._translator = function () {
  const local = this._local.translator;
  return local instanceof Translator ? local : factoryTranslator(this._fac());
};
P.hasLocalTranslator = function () {
  return this._local.translator instanceof Translator;
};
P.getLocalTranslator = function () {
  return this._translator();
};
P.setLocalTranslator = function (translator) {
  return this._commit(this._z, this._tz, Object.freeze({ ...this._local, translator }));
};
// _locale() (used by week computations) reads the translator locale
P._locale = function () {
  return this._translator().getLocale();
};

P.locale = function (this: CarbonBase, locale?: string | null, ...fallbacks: string[]) {
  if (locale === undefined || locale === null) return this._translator().getLocale();
  const local = this._local.translator instanceof Translator ? this._local.translator : null;
  if (local && local.getLocale() === locale) return this;
  const translator = Translator.get(locale);
  if (fallbacks.length) {
    translator.setFallbackLocales(fallbacks);
    for (const fb of fallbacks) {
      const messages = Translator.get(fb).getMessages();
      if (messages[fb]) translator.setMessages(fb, messages[fb]);
    }
  }
  return this._commit(this._z, this._tz, Object.freeze({ ...this._local, translator, locale: translator.getLocale() }));
} as CarbonBase['locale'];

/** Carbon getTranslationMessageWith(). */
export function translationMessageWith(translator: Translator, key: string, locale: string | null = null, defaultValue: unknown = null): unknown {
  const result = translator.getFromCatalogue(locale ?? translator.getLocale(), key);
  return result === key ? defaultValue : result;
}

/** Carbon translateWith(). */
export function translateWith(translator: Translator, key: string, parameters: Params = {}, number: number | string | null = null): string {
  const message = translationMessageWith(translator, key, null, key);
  if (typeof message === 'function') {
    const out = (message as (...a: unknown[]) => unknown)(...Object.values(parameters));
    return out === null || out === undefined ? '' : String(out);
  }
  const params: Params = { ...parameters };
  if (number !== null && number !== undefined) params['%count%'] = number;
  if ('%count%' in params) params[':count'] = params['%count%'];
  return translator.trans(key, params);
}

P.getTranslationMessage = function (key, locale = null, defaultValue = null, translator = null) {
  return translationMessageWith(translator ?? this._translator(), key, locale, defaultValue);
};

P.translate = function (key, parameters = {}, number = null, translator = null, altNumbers = false) {
  const translation = translateWith(translator ?? this._translator(), key, parameters, number);
  if (number !== null && number !== undefined && altNumbers) {
    return translation.split(String(number)).join(this.translateNumber(Math.trunc(Number(number))));
  }
  return translation;
};

P.translateNumber = function (numberInput) {
  let number = numberInput;
  const key = `alt_numbers.${number}`;
  const symbol = this.translate(key);
  if (symbol !== key) return symbol;
  if (number > 99 && this.translate('alt_numbers.99') !== 'alt_numbers.99') {
    let start = '';
    for (const exp of [10000, 1000, 100]) {
      const powKey = `alt_numbers_pow.${exp}`;
      const pow = this.translate(powKey);
      if (number >= exp && number < exp * 10 && pow !== powKey) {
        const unit = Math.floor(number / exp);
        number -= unit * exp;
        start += (unit > 1 ? this.translate(`alt_numbers.${unit}`) : '') + pow;
      }
    }
    let result = '';
    while (number) {
      const chunk = number % 100;
      result = this.translate(`alt_numbers.${chunk}`) + result;
      number = Math.floor(number / 100);
    }
    return `${start}${result}`;
  }
  if (number > 9 && this.translate('alt_numbers.9') !== 'alt_numbers.9') {
    let result = '';
    while (number) {
      result = this.translate(`alt_numbers.${number % 10}`) + result;
      number = Math.floor(number / 10);
    }
    return result;
  }
  return String(number);
};

function translatedFormByRegExp(self: CarbonBase, baseKey: string, keySuffix: string, context: string | null, subKey: number, defaultValue: string): string {
  let key = `${baseKey}${keySuffix}`;
  const standaloneKey = `${key}_standalone`;
  const base = self.getTranslationMessage(key);
  if (typeof base === 'function') {
    const out = (base as (...a: unknown[]) => unknown)(self, context, subKey);
    return out ? String(out) : defaultValue;
  }
  if (self.getTranslationMessage(`${standaloneKey}.${subKey}`)) {
    const regexp = self.getTranslationMessage(`${baseKey}_regexp`);
    const re = typeof regexp === 'string' ? pcreToRegExp(regexp) : null;
    if (!context || (re && !re.test(context))) key = standaloneKey;
  }
  return String(self.getTranslationMessage(`${key}.${subKey}`, null, defaultValue));
}

P.getTranslatedDayName = function (context = null, keySuffix = '', defaultValue = null) {
  return translatedFormByRegExp(this, 'weekdays', keySuffix, context, this.dayOfWeek(), defaultValue || this.englishDayOfWeek());
};
P.getTranslatedShortDayName = function (context = null) {
  return this.getTranslatedDayName(context, '_short', this.shortEnglishDayOfWeek());
};
P.getTranslatedMinDayName = function (context = null) {
  return this.getTranslatedDayName(context, '_min', this.shortEnglishDayOfWeek());
};
P.getTranslatedMonthName = function (context = null, keySuffix = '', defaultValue = null) {
  return translatedFormByRegExp(this, 'months', keySuffix, context, this._z.month - 1, defaultValue || this.englishMonth());
};
P.getTranslatedShortMonthName = function (context = null) {
  return this.getTranslatedMonthName(context, '_short', this.shortEnglishMonth());
};
P.dayName = function () { return this.getTranslatedDayName(); };
P.shortDayName = function () { return this.getTranslatedShortDayName(); };
P.minDayName = function () { return this.getTranslatedMinDayName(); };
P.monthName = function () { return this.getTranslatedMonthName(); };
P.shortMonthName = function () { return this.getTranslatedShortMonthName(); };

P.meridiem = function (isLower = false) {
  const hour = this._z.hour;
  const index = hour < 12 ? 0 : 1;
  const params = { ':hour': hour, ':minute': this._z.minute, ':isLower': isLower };
  if (typeof this.getTranslationMessage('meridiem') === 'function') return this.translate('meridiem', params);
  if (isLower) {
    const key = `meridiem.${index + 2}`;
    const result = this.translate(key);
    if (result !== key) return result;
  }
  const key = `meridiem.${index}`;
  let result = this.translate(key);
  if (result === key) {
    result = this.translate('meridiem', params);
    if (result === 'meridiem') return isLower ? this.latinMeridiem() : this.latinUpperMeridiem();
  } else if (isLower) {
    result = result.toLowerCase();
  }
  return result;
};
P.upperMeridiem = function () { return this.meridiem(); };

function unitValue(self: CarbonBase, key: string): unknown {
  if (key === 'h') return Number(self.rawFormat('g'));
  return self.get(key);
}

P.ordinal = function (key, period = null) {
  const number = unitValue(this, key);
  const result = this.translate('ordinal', { ':number': number, ':period': String(period ?? '') });
  return String(result === 'ordinal' ? number : result);
};

P.getAltNumber = function (key) {
  return this.translateNumber(Math.trunc(Number(key.length > 1 ? unitValue(this, key) : this.rawFormat(key))));
};

const FORMAT_KEYS = ['LT', 'LTS', 'L', 'LL', 'LLL', 'LLLL', 'l', 'll', 'lll', 'llll'];
P.getIsoFormats = function (locale = null) {
  return Object.fromEntries(FORMAT_KEYS.map((k) => [k, this.getTranslationMessage(`formats.${k}`, locale)]));
};
P.getCalendarFormats = function (locale = null) {
  return {
    sameDay: this.getTranslationMessage('calendar.sameDay', locale, '[Today at] LT'),
    nextDay: this.getTranslationMessage('calendar.nextDay', locale, '[Tomorrow at] LT'),
    nextWeek: this.getTranslationMessage('calendar.nextWeek', locale, 'dddd [at] LT'),
    lastDay: this.getTranslationMessage('calendar.lastDay', locale, '[Yesterday at] LT'),
    lastWeek: this.getTranslationMessage('calendar.lastWeek', locale, '[Last] dddd [at] LT'),
    sameElse: this.getTranslationMessage('calendar.sameElse', locale, 'L'),
  };
};

const zeroPadSigned = (value: number, length: number) => `${value < 0 ? '-' : ''}${String(Math.abs(value)).padStart(length, '0')}`;

type IsoUnit = string | [string, unknown[]] | ((d: CarbonBase, originalFormat?: string | null) => unknown);

/** Carbon getIsoUnits(). */
export const ISO_UNITS: Record<string, IsoUnit> = {
  OD: ['getAltNumber', ['day']], OM: ['getAltNumber', ['month']], OY: ['getAltNumber', ['year']], OH: ['getAltNumber', ['hour']],
  Oh: ['getAltNumber', ['h']], Om: ['getAltNumber', ['minute']], Os: ['getAltNumber', ['second']],
  D: 'day', DD: ['rawFormat', ['d']], Do: ['ordinal', ['day', 'D']], d: 'dayOfWeek',
  dd: (d, f) => d.getTranslatedMinDayName(f ?? null), ddd: (d, f) => d.getTranslatedShortDayName(f ?? null), dddd: (d, f) => d.getTranslatedDayName(f ?? null),
  DDD: 'dayOfYear', DDDD: (d) => zeroPadSigned(d.dayOfYear(), 3), DDDo: ['ordinal', ['dayOfYear', 'DDD']],
  e: ['weekday', []], E: 'dayOfWeekIso', H: ['rawFormat', ['G']], HH: ['rawFormat', ['H']], h: ['rawFormat', ['g']], hh: ['rawFormat', ['h']],
  k: 'noZeroHour', kk: (d) => zeroPadSigned(d.noZeroHour(), 2), hmm: ['rawFormat', ['gi']], hmmss: ['rawFormat', ['gis']],
  Hmm: ['rawFormat', ['Gi']], Hmmss: ['rawFormat', ['Gis']], m: 'minute', mm: ['rawFormat', ['i']], a: 'meridiem', A: 'upperMeridiem',
  s: 'second', ss: ['rawFormat', ['s']], S: (d) => d.rawFormat('u').slice(0, 1), SS: (d) => d.rawFormat('u').slice(0, 2), SSS: ['rawFormat', ['v']],
  SSSS: (d) => d.rawFormat('u').slice(0, 4), SSSSS: (d) => d.rawFormat('u').slice(0, 5), SSSSSS: ['rawFormat', ['u']],
  SSSSSSS: ['rawFormat', ['u0']], SSSSSSSS: ['rawFormat', ['u00']], SSSSSSSSS: ['rawFormat', ['u000']],
  M: 'month', MM: ['rawFormat', ['m']], MMM: (d, f) => d.getTranslatedShortMonthName(f ?? null), MMMM: (d, f) => d.getTranslatedMonthName(f ?? null),
  Mo: ['ordinal', ['month', 'M']], Q: 'quarter', Qo: ['ordinal', ['quarter', 'M']],
  G: 'isoWeekYear', GG: (d) => zeroPadSigned((d.isoWeekYear() as number) % 100, 2), GGG: (d) => zeroPadSigned(d.isoWeekYear() as number, 3),
  GGGG: (d) => zeroPadSigned(d.isoWeekYear() as number, 4), GGGGG: (d) => zeroPadSigned(d.isoWeekYear() as number, 5),
  g: 'weekYear', gg: (d) => zeroPadSigned((d.weekYear() as number) % 100, 2), ggg: (d) => zeroPadSigned(d.weekYear() as number, 3),
  gggg: (d) => zeroPadSigned(d.weekYear() as number, 4), ggggg: (d) => zeroPadSigned(d.weekYear() as number, 5),
  W: 'isoWeek', WW: (d) => zeroPadSigned(d.isoWeek() as number, 2), Wo: ['ordinal', ['isoWeek', 'W']],
  w: 'week', ww: (d) => zeroPadSigned(d.week() as number, 2), wo: ['ordinal', ['week', 'w']],
  x: ['valueOf', []], X: 'timestamp', Y: 'year', YY: ['rawFormat', ['y']], YYYY: ['rawFormat', ['Y']],
  YYYYY: (d) => zeroPadSigned(d._z.year, 5), YYYYYY: (d) => `${d._z.year < 0 ? '' : '+'}${zeroPadSigned(d._z.year, 6)}`,
  N: ['eraAbbr', []], NN: ['eraAbbr', []], NNN: ['eraAbbr', []], NNNN: ['eraName', []], NNNNN: ['eraNarrow', []],
  y: (d) => String(d.eraYear()), yy: (d) => zeroPadSigned(d.eraYear(), 2), yyy: (d) => zeroPadSigned(d.eraYear(), 3), yyyy: (d) => zeroPadSigned(d.eraYear(), 4),
  yo: (d) => {
    const year = d.eraYear();
    const result = d.translate('ordinal', { ':number': year, ':period': 'y' });
    return result === 'ordinal' ? String(year) : result;
  },
  z: ['rawFormat', ['T']], zz: 'tzName', Z: ['getOffsetString', []], ZZ: ['getOffsetString', ['']],
};

const ISO_RE = new RegExp(`^${CONSTANTS.ISO_FORMAT_REGEXP}`);
const MACRO_RE = /^(LTS|LT|l{1,4}|L{1,4})/;

P.isoFormat = function (format, originalFormat = null) {
  let result = '';
  const original = originalFormat ?? format;
  let inEscaped = false;
  let formats: Record<string, unknown> | null = null;
  const frames: Array<[string, number, number]> = [[format, 0, 0]];
  while (frames.length) {
    const fi = frames.length - 1;
    const [frame, offset, expansions] = frames[fi] as [string, number, number];
    if (offset >= frame.length) {
      frames.pop();
      continue;
    }
    const char = frame[offset] as string;
    if (char === '\\') {
      result += frame[offset + 1] ?? '';
      (frames[fi] as [string, number, number])[1] = offset + 2;
      continue;
    }
    if (char === '[' && !inEscaped) {
      inEscaped = true;
      (frames[fi] as [string, number, number])[1] = offset + 1;
      continue;
    }
    if (char === ']' && inEscaped) {
      inEscaped = false;
      (frames[fi] as [string, number, number])[1] = offset + 1;
      continue;
    }
    if (inEscaped) {
      result += char;
      (frames[fi] as [string, number, number])[1] = offset + 1;
      continue;
    }
    const rest = frame.slice(offset);
    const macroDepth = offset === 0 ? expansions : 0;
    const macro = macroDepth < 5 ? MACRO_RE.exec(rest) : null;
    if (macro) {
      formats ??= this.getIsoFormats();
      const code = macro[0];
      const sequence = formats[code] ?? String(formats[code.toUpperCase()] ?? '').replace(/MMMM|MM|DD|dddd/g, (c) => c.slice(1));
      (frames[fi] as [string, number, number])[1] = offset + code.length;
      frames.push([String(sequence ?? ''), 0, macroDepth + 1]);
      continue;
    }
    const iso = ISO_RE.exec(rest);
    if (iso) {
      const code = iso[0];
      const unit = ISO_UNITS[code];
      let sequence: unknown = '';
      if (typeof unit === 'function') {
        sequence = unit(this, original);
      } else if (Array.isArray(unit)) {
        try {
          sequence = (this as unknown as Record<string, (...a: unknown[]) => unknown>)[unit[0]]!(...unit[1]);
        } catch {
          sequence = '';
        }
      } else if (typeof unit === 'string') {
        try {
          sequence = this.get(unit) ?? code;
        } catch {
          sequence = code;
        }
      }
      result += sequence === true ? '1' : sequence === false || sequence === null || sequence === undefined ? '' : String(sequence);
      (frames[fi] as [string, number, number])[1] = offset + code.length;
      continue;
    }
    result += char;
    (frames[fi] as [string, number, number])[1] = offset + 1;
  }
  return result;
};

/** Carbon getFormatsToIsoReplacements(). */
export const FORMATS_TO_ISO: Record<string, true | string | ((d: CarbonBase) => string)> = {
  d: true, D: 'ddd', j: true, l: 'dddd', N: true, S: (d) => d.isoFormat('Do').split(d.rawFormat('j')).join(''), w: true, z: true, W: true,
  F: 'MMMM', m: true, M: 'MMM', n: true, t: true, L: true, o: true, X: true, x: true, Y: true, y: true, a: 'a', A: 'A', B: true,
  g: true, G: true, h: true, H: true, i: true, s: true, u: true, v: true, E: true, e: true, I: true, O: true, P: true, p: true,
  Z: true, c: true, r: true, U: true, T: true,
};
const CONTEXT_REPLACEMENTS: Record<string, string> = {
  m: 'MM', d: 'DD', t: 'D', j: 'D', N: 'e', w: 'e', n: 'M', o: 'YYYY', Y: 'YYYY', y: 'YY', g: 'h', G: 'H', h: 'hh', H: 'HH', i: 'mm', s: 'ss',
};

P.translatedFormat = function (format) {
  let context = '';
  let iso = '';
  for (let i = 0; i < format.length; i++) {
    const char = format[i] as string;
    if (char === '\\') {
      iso += format.slice(i, i + 2);
      i++;
      continue;
    }
    const replacement = FORMATS_TO_ISO[char];
    if (replacement === undefined) {
      const r = /^[A-Za-z]$/.test(char) ? `\\${char}` : char;
      iso += r;
      context += r;
      continue;
    }
    if (replacement === true) {
      iso += `[${this.rawFormat(char)}]`;
      context += CONTEXT_REPLACEMENTS[char] ?? ' ';
      continue;
    }
    if (typeof replacement === 'function') {
      const r = `[${replacement(this)}]`;
      iso += r;
      context += r;
      continue;
    }
    iso += replacement;
    context += replacement;
  }
  return this.isoFormat(iso, context);
};

P.calendar = function (referenceTime = null, formats = {}) {
  const current = this.copy().startOfDay();
  const other = this._resolveCarbon(referenceTime).copy().setTimezone(this._tz).startOfDay();
  const diff = other.diffInDays(current, false);
  const key = diff <= -7 ? 'sameElse' : diff < -1 ? 'lastWeek' : diff < 0 ? 'lastDay' : diff < 1 ? 'sameDay' : diff < 2 ? 'nextDay' : diff < 7 ? 'nextWeek' : 'sameElse';
  let format = ({ ...this.getCalendarFormats(), ...formats } as Record<string, unknown>)[key];
  if (typeof format === 'function') format = (format as (a: CarbonBase, b: CarbonBase) => unknown)(current, other) ?? '';
  return this.isoFormat(String(format ?? ''));
};

P.localeDayOfWeek = function () { return this.isoFormat('dddd'); };
P.shortLocaleDayOfWeek = function () { return this.isoFormat('ddd'); };
P.localeMonth = function () { return this.isoFormat('MMMM'); };
P.shortLocaleMonth = function () { return this.isoFormat('MMM'); };

// --- eras (Traits/Eras.php) -----------------------------------------------------------------------

interface Era { name: unknown; narrow: unknown; abbr: unknown; offset: number; sinceYear: number; untilYear: number; direction: number; since: number; until: number }

function parseEraDate(date: unknown): [number, number] {
  if (typeof date === 'number') return [date, date];
  const m = /^([+-]?\d+)-(\d{1,2})-(\d{1,2})$/.exec(String(date));
  if (!m) throw new InvalidArgumentError(`Invalid era date '${String(date)}', expected YYYY-MM-DD.`);
  const year = Number(m[1]);
  return [year, year * 10000 + Number(m[2]) * 100 + Number(m[3])];
}

function describeEra(era: Record<string, unknown>): Era {
  const [sinceYear, since] = parseEraDate(era.since);
  const [untilYear, until] = parseEraDate(era.until ?? Infinity);
  return { name: era.name ?? null, narrow: era.narrow ?? null, abbr: era.abbr ?? null, offset: Math.trunc(Number(era.offset ?? 1)), sinceYear, untilYear, direction: since <= until ? 1 : -1, since, until };
}

const DEFAULT_ERAS = [
  { since: '0001-01-01', until: Infinity, offset: 1, name: 'Anno Domini', narrow: 'AD', abbr: 'AD' },
  { since: '0000-12-31', until: -Infinity, offset: 1, name: 'Before Christ', narrow: 'BC', abbr: 'BC' },
];

export function erasOf(self: CarbonBase): Array<Record<string, unknown>> {
  const t = self._translator();
  if (t.getFromCatalogue(null, 'eras.0.since') === 'eras.0.since') return DEFAULT_ERAS;
  const eras: Array<Record<string, unknown>> = [];
  for (let i = 0; t.getFromCatalogue(null, `eras.${i}.since`) !== `eras.${i}.since`; i++) {
    const era: Record<string, unknown> = {};
    for (const field of ['since', 'until', 'offset', 'name', 'narrow', 'abbr']) {
      const key = `eras.${i}.${field}`;
      const v = t.getFromCatalogue(null, key);
      if (v !== key) era[field] = v;
    }
    eras.push(era);
  }
  return eras;
}

function currentEra(self: CarbonBase): Era | null {
  const date = self._z.year * 10000 + self._z.month * 100 + self._z.day;
  for (const raw of erasOf(self)) {
    const e = describeEra(raw);
    if ((e.since <= date && date <= e.until) || (e.until <= date && date <= e.since)) return e;
  }
  return null;
}

P.eraName = function () { return String(currentEra(this)?.name ?? ''); };
P.eraAbbr = function () { return String(currentEra(this)?.abbr ?? ''); };
P.eraNarrow = function () { return String(currentEra(this)?.narrow ?? ''); };
P.eraYear = function () {
  const era = currentEra(this);
  if (!era) return this._z.year;
  return (this._z.year - era.sinceYear) * era.direction + era.offset;
};

P.toJsDateString = function () {
  return this.rawFormat('D M d Y H:i:s \\G\\M\\TO');
};

P.translateTimeStringTo = function (timeString, to = null) {
  return (this.constructor as unknown as { translateTimeString(s: string, f: string, t: string | null): string }).translateTimeString(timeString, this.locale(), to);
};

// --- diffForHumans (Traits/Difference.php) ---------------------------------------------------------

P.diffForHumans = function (other: unknown = null, syntax: unknown = null, short = false, parts = 1, options: number | null = null) {
  let otherDate = other;
  let syntaxArg: unknown = syntax;
  if (other !== null && typeof other === 'object' && !(other instanceof CarbonBase) && !isDateLike(other)) {
    const opts = { ...(other as HumanDiffOptions) } as Record<string, unknown>;
    opts.syntax = 'syntax' in opts ? opts.syntax : syntax;
    syntaxArg = opts;
    otherDate = opts.other ?? null;
  }
  let intSyntax: number;
  if (syntaxArg !== null && typeof syntaxArg === 'object') {
    const s = syntaxArg as Record<string, unknown>;
    intSyntax = Math.trunc(Number(s.syntax ?? CONSTANTS.DIFF_RELATIVE_AUTO));
    intSyntax = intSyntax === CONSTANTS.DIFF_RELATIVE_AUTO && otherDate === null ? CONSTANTS.DIFF_RELATIVE_TO_NOW : intSyntax;
    s.syntax = intSyntax;
  } else {
    intSyntax = Math.trunc(Number(syntaxArg ?? CONSTANTS.DIFF_RELATIVE_AUTO));
    intSyntax = intSyntax === CONSTANTS.DIFF_RELATIVE_AUTO && otherDate === null ? CONSTANTS.DIFF_RELATIVE_TO_NOW : intSyntax;
    syntaxArg = intSyntax;
  }
  const p = Math.min(7, Math.max(1, Math.trunc(Number(parts))));
  const skip = syntaxArg !== null && typeof syntaxArg === 'object' ? ((syntaxArg as Record<string, unknown>).skip ?? []) : [];
  const opts = options ?? this._local.humanDiffOptions ?? this._fac().getHumanDiffOptions();
  const interval = this.diff(otherDate, false, (Array.isArray(skip) ? skip : [skip]) as string[]);
  return (interval as CarbonInterval).forHumans(syntaxArg as never, Boolean(short), p, opts);
};

function isDateLike(v: unknown): boolean {
  return v instanceof Date || (typeof v === 'object' && v !== null && 'epochNanoseconds' in v);
}

P.from = function (other = null, syntax = null, short = false, parts = 1, options = null) { return this.diffForHumans(other, syntax, short, parts, options); };
P.since = function (other = null, syntax = null, short = false, parts = 1, options = null) { return this.diffForHumans(other, syntax, short, parts, options); };
P.to = function (other = null, syntax = null, short = false, parts = 1, options = null) {
  let s = syntax;
  if (!s && !other) s = CONSTANTS.DIFF_RELATIVE_TO_NOW;
  return this._resolveCarbon(other).diffForHumans(this, s, short, parts, options);
};
P.until = function (other = null, syntax = null, short = false, parts = 1, options = null) { return this.to(other, syntax, short, parts, options); };
P.fromNow = function (syntax: unknown = null, short = false, parts = 1, options = null) {
  if (syntax instanceof CarbonBase || isDateLike(syntax)) return this.from(syntax, short as never, parts as never, options as never);
  return this.from(null, syntax as never, short, parts, options);
};
P.toNow = function (syntax = null, short = false, parts = 1, options = null) { return this.to(null, syntax, short, parts, options); };
P.ago = function (syntax: unknown = null, short = false, parts = 1, options = null) {
  if (syntax instanceof CarbonBase || isDateLike(syntax)) return this.from(syntax, short as never, parts as never, options as never);
  return this.from(null, syntax as never, short, parts, options);
};
P.timespan = function (other = null, timezone = null) {
  const o = typeof other === 'string' ? (this.constructor as unknown as { parse(s: string, tz: unknown): CarbonBase }).parse(other, timezone) : other;
  return this.diffForHumans(o, { join: ', ', syntax: CONSTANTS.DIFF_ABSOLUTE, parts: Infinity } as never);
};

const SYNTAX_MODES: Record<string, number> = {
  Absolute: CONSTANTS.DIFF_ABSOLUTE, Relative: CONSTANTS.DIFF_RELATIVE_AUTO,
  RelativeToNow: CONSTANTS.DIFF_RELATIVE_TO_NOW, RelativeToOther: CONSTANTS.DIFF_RELATIVE_TO_OTHER,
};
for (const [name, size, syntax] of HUMAN) {
  (P as unknown as Record<string, unknown>)[name] = function (this: CarbonBase, ...params: unknown[]) {
    const idx = params.findIndex((x) => x instanceof CarbonBase || isDateLike(x));
    let other: unknown = null;
    if (idx >= 0) {
      other = params[idx];
      params.splice(idx, 1);
    }
    return this.diffForHumans(other, SYNTAX_MODES[syntax] as number, size === 'short', ...(params as [number?, number?]));
  };
}
