/**
 * CarbonInterval localization: locale(), translate(), forHumans() (Carbon CarbonInterval.php
 * getForHumansInitialVariables/getForHumansParameters/forHumans, ported line by line).
 */
import { CarbonInterval } from './CarbonInterval.js';
import { Translator } from '../i18n/Translator.js';
import type { Language } from '../i18n/Language.js';
import { translateWith, translationMessageWith, factoryTranslator } from '../carbon/methods/localization.js';
import { FactoryImmutable } from '../factory/Factory.js';
import { CONSTANTS } from '../core/units/index.js';
import { Unit } from '../enums/index.js';
import { installSharedStatics } from '../i18n/sharedStatics.js';
import type { CarbonIntervalMacros } from '../macros/core.js';
import { registry } from '../carbon/registry.js';
import type { Settings } from '../context/settings.js';

type Params = Record<string, unknown>;

declare module './CarbonInterval.js' {
  interface CarbonInterval extends CarbonIntervalMacros {
    /** @internal */
    _translator(): Translator;
    locale(): string;
    locale(locale: string, ...fallbackLocales: string[]): this;
    hasLocalTranslator(): boolean;
    getLocalTranslator(): Translator;
    setLocalTranslator(translator: Translator): this;
    getTranslationMessage(key: string, locale?: string | null, defaultValue?: unknown, translator?: Translator | null): unknown;
    translate(key: string, parameters?: Params, number?: number | string | null, translator?: Translator | null, altNumbers?: boolean): string;
    translateNumber(number: number): string;
    forHumans(syntax?: unknown, short?: boolean | number, parts?: number, options?: number | null): string;
    translateTimeStringTo(timeString: string, to?: string | null): string;
  }
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace CarbonInterval {
    function getLocale(): string;
    function setLocale(locale: string): void;
    function getTranslator(): Translator;
    function setTranslator(translator: Translator): void;
    // shared statics installed at runtime by installSharedStatics() (Carbon Traits/Options + Localization)
    function setFallbackLocale(locale: string): void;
    function getFallbackLocale(): string | null;
    function executeWithLocale<T>(locale: string, fn: (newLocale: string | false, translator: Translator) => T): T;
    function localeHasShortUnits(locale: string): boolean;
    function localeHasDiffSyntax(locale: string): boolean;
    function localeHasDiffOneDayWords(locale: string): boolean;
    function localeHasDiffTwoDayWords(locale: string): boolean;
    function localeHasPeriodSyntax(locale: string): boolean;
    function getAvailableLocales(): string[];
    function getAvailableLocalesInfo(): Record<string, Language>;
    function translateWith(translator: Translator, key: string, parameters?: Params, number?: number | string | null): string;
    function getTranslationMessageWith(translator: Translator, key: string, locale?: string | null, defaultValue?: unknown): unknown;
    function translateTimeString(timeString: string, from?: string | null, to?: string | null, mode?: number): string;
    function isStrictModeEnabled(): boolean;
    function shouldOverflowMonths(): boolean;
    function shouldOverflowYears(): boolean;
    function getHumanDiffOptions(): number;
    function resetToStringFormat(): void;
    /** Interval from a localized string (units translated to English first). */
    function parseFromLocale(interval: string, locale?: string | null): CarbonInterval;
  }
}

const P = CarbonInterval.prototype;

P._translator = function () {
  const local = this._local.translator;
  return local instanceof Translator ? local : factoryTranslator(FactoryImmutable.getInstance());
};
P.hasLocalTranslator = function () { return this._local.translator instanceof Translator; };
P.getLocalTranslator = function () { return this._translator(); };
P.setLocalTranslator = function (translator) {
  this._local = Object.freeze({ ...this._local, translator });
  return this;
};
P.locale = function (this: CarbonInterval, locale?: string | null, ...fallbacks: string[]) {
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
  this._local = Object.freeze({ ...this._local, translator, locale: translator.getLocale() });
  return this;
} as CarbonInterval['locale'];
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
P.translateNumber = function (number) {
  const key = `alt_numbers.${number}`;
  const symbol = this.translate(key);
  if (symbol !== key) return symbol;
  if (number > 9 && this.translate('alt_numbers.9') !== 'alt_numbers.9') {
    let n = number;
    let result = '';
    while (n) {
      result = this.translate(`alt_numbers.${n % 10}`) + result;
      n = Math.floor(n / 10);
    }
    return result;
  }
  return String(number);
};

function initialVariables(syntax: unknown, short: unknown): Record<string, unknown> {
  if (syntax !== null && typeof syntax === 'object' && !Array.isArray(syntax)) return syntax as Record<string, unknown>;
  if (typeof short === 'number') return { parts: short, short: false };
  if (typeof syntax === 'boolean') return { short: syntax, syntax: CONSTANTS.DIFF_ABSOLUTE };
  return {};
}

const SPECIAL: Record<number, { option: number; future: string; past: string }> = {
  1: { option: CONSTANTS.ONE_DAY_WORDS, future: 'diff_tomorrow', past: 'diff_yesterday' },
  2: { option: CONSTANTS.TWO_DAY_WORDS, future: 'diff_after_tomorrow', past: 'diff_before_yesterday' },
};

P.forHumans = function (syntaxIn: unknown = null, shortIn: boolean | number = false, partsIn: number = CarbonInterval.NO_LIMIT, optionsIn: number | null = null) {
  // getForHumansParameters
  let optionalSpace = ' ';
  const listDefault = this.getTranslationMessage('list.0') ?? this.getTranslationMessage('list') ?? ' ';
  const vars: Record<string, unknown> = {
    syntax: syntaxIn, short: shortIn, parts: partsIn, options: optionsIn,
    join: listDefault === '' ? '' : ' ', altNumbers: false, aUnit: false, minimumUnit: 's', skip: [],
  };
  const extracted = initialVariables(syntaxIn, shortIn);
  if (syntaxIn !== null && typeof syntaxIn === 'object' && !('syntax' in extracted)) {
    vars.syntax = Object.keys(extracted).length ? 1 : 0; // PHP (int) of an array
  }
  Object.assign(vars, extracted);
  let skip = (Array.isArray(vars.skip) ? vars.skip : [vars.skip]).map((u) => (u instanceof Unit ? u.value : u));
  skip = skip.filter((u): u is string => typeof u === 'string' && u !== '').map((u) => u.toLowerCase());
  let syntax = (vars.syntax ?? CONSTANTS.DIFF_ABSOLUTE) as number;
  const short = Boolean(vars.short);
  let parts = vars.parts as number;
  if (parts === CarbonInterval.NO_LIMIT) parts = Infinity;
  const options = (vars.options ?? FactoryImmutable.getInstance().getHumanDiffOptions()) as number;
  let joinRaw = vars.join as unknown;
  let defaultSep = String(listDefault);
  if (joinRaw === false) joinRaw = ' ';
  else if (joinRaw === true) joinRaw = [defaultSep, this.getTranslationMessage('list.1') ?? defaultSep];
  let altNumbers = vars.altNumbers as unknown;
  if (altNumbers && altNumbers !== true) {
    const code = this.locale().split(/[_-]/)[0];
    altNumbers = (Array.isArray(altNumbers) ? altNumbers : [altNumbers]).includes(code);
  }
  let join: (list: string[]) => string;
  if (Array.isArray(joinRaw)) {
    const [d, last] = joinRaw as [string, string];
    defaultSep = d;
    if (d !== ' ') optionalSpace = '';
    join = (list) => {
      if (list.length < 2) return list.join('');
      const copy = [...list];
      const end = copy.pop();
      return copy.join(d) + String(last) + String(end);
    };
  } else {
    const glue = String(joinRaw);
    if (glue !== ' ') optionalSpace = '';
    join = (list) => list.join(glue);
  }
  const interpolations: Params = { ':optional-space': optionalSpace };
  const translator = typeof vars.locale === 'string' ? Translator.get(vars.locale) : (vars.translator instanceof Translator ? vars.translator : null);
  const aUnit = Boolean(vars.aUnit);
  const minimumUnit = String(vars.minimumUnit);
  const alt = Boolean(altNumbers);

  // forHumans
  syntax = Math.trunc(Number(syntax ?? CONSTANTS.DIFF_ABSOLUTE));
  const absolute = syntax === CONSTANTS.DIFF_ABSOLUTE;
  const relativeToNow = syntax === CONSTANTS.DIFF_RELATIVE_TO_NOW;
  let count = 1;
  let unit = short ? 's' : 'second';
  let isFuture = this.inverted === 1;
  let transId = relativeToNow ? (isFuture ? 'from_now' : 'ago') : isFuture ? 'after' : 'before';
  let declensionMode: string | null = null;
  const tr = translator ?? this._translator();
  const handleDeclensions = (u: string, c: number, index = 0, totalParts = 1): string | null => {
    if (!absolute) {
      declensionMode ??= this.translate(`${transId}_mode`);
      if (declensionMode !== 'last' || index === totalParts - 1) {
        const key = `${u}_${transId}`;
        const result = this.translate(key, interpolations, c, tr, alt);
        if (result !== key) return result;
      }
    }
    const result = this.translate(u, interpolations, c, tr, alt);
    return result !== u ? result : null;
  };
  let values: CarbonInterval = this;
  const method = options & CONSTANTS.ROUND ? 'round' : options & CONSTANTS.CEIL ? 'ceil' : options & CONSTANTS.FLOOR ? 'floor' : null;
  if (method) {
    let previousCount = Infinity;
    let keys: string[];
    while (Object.keys(values.getNonZeroValues()).length > parts && (count = (keys = Object.keys(values.getValuesSequence())).length) > 1) {
      const index = Math.min(count, previousCount - 1) - 2;
      if (index < 0) break;
      values = this.copy().roundUnit(keys[index] as string, 1, method);
      previousCount = count;
    }
  }
  const diff = [
    { value: values.years(), unit: 'year', unitShort: 'y' },
    { value: values.months(), unit: 'month', unitShort: 'm' },
    { value: values.weeks(), unit: 'week', unitShort: 'w' },
    { value: values.daysExcludeWeeks(), unit: 'day', unitShort: 'd' },
    { value: values.hours(), unit: 'hour', unitShort: 'h' },
    { value: values.minutes(), unit: 'minute', unitShort: 'min' },
    { value: values.seconds(), unit: 'second', unitShort: 's' },
    { value: values.milliseconds(), unit: 'millisecond', unitShort: 'ms' },
    { value: values.microExcludeMilli(), unit: 'microsecond', unitShort: 'µs' },
  ];
  if (skip.length) {
    diff.forEach((u, index) => {
      const next = diff[index + 1];
      if (u.value && next && [u.unit, `${u.unit}s`, u.unitShort].some((x) => skip.includes(x))) {
        next.value += u.value * (CarbonInterval.getFactorWithDefault(next.unit, u.unit) ?? 0);
        u.value = 0;
      }
    });
  }
  const transChoice = (s: boolean, data: { value: number; unit: string; unitShort: string }, index: number, totalParts: number): string | null => {
    const c = data.value;
    if (s) {
      const r = handleDeclensions(data.unitShort, c, index, totalParts);
      if (r !== null) return r;
    } else if (aUnit) {
      const r = handleDeclensions(`a_${data.unit}`, c, index, totalParts);
      if (r !== null) return r;
    }
    if (!absolute) return handleDeclensions(data.unit, c, index, totalParts);
    return this.translate(data.unit, interpolations, c, tr, alt);
  };
  let fallbackUnit: [string, string] = ['second', 's'];
  const picked: Array<[boolean, { value: number; unit: string; unitShort: string }]> = [];
  for (const d of diff) {
    if (d.value > 0) {
      unit = short ? d.unitShort : d.unit;
      count = d.value;
      picked.push([short, d]);
    } else if (options & CONSTANTS.SEQUENTIAL_PARTS_ONLY && picked.length > 0) {
      break;
    }
    if (picked.length >= parts) break;
    if (minimumUnit === d.unit || minimumUnit === d.unitShort) {
      fallbackUnit = [d.unit, d.unitShort];
      break;
    }
  }
  const actualParts = picked.length;
  const interval: string[] = picked.map(([s, d], i) => String(transChoice(s, d, i, actualParts) ?? ''));
  if (interval.length === 0) {
    if (relativeToNow && options & CONSTANTS.JUST_NOW) {
      const t = this.translate('diff_now', interpolations, null, tr);
      if (t !== 'diff_now') return t;
    }
    count = options & CONSTANTS.NO_ZERO_DIFF ? 1 : 0;
    unit = fallbackUnit[short ? 1 : 0];
    interval.push(this.translate(unit, interpolations, count, tr, alt));
  }
  let time = join(interval);
  if (absolute) return time;
  isFuture = this.inverted === 1;
  transId = relativeToNow ? (isFuture ? 'from_now' : 'ago') : isFuture ? 'after' : 'before';
  if (parts === 1) {
    if (relativeToNow && unit === 'day') {
      const special = SPECIAL[count];
      if (special && options & special.option) {
        const key = isFuture ? special.future : special.past;
        const t = this.translate(key, interpolations, null, tr);
        if (t !== key) return t;
      }
    }
    const aTime = aUnit ? handleDeclensions(`a_${unit}`, count) : null;
    time = aTime || handleDeclensions(unit, count) || time;
  }
  return this.translate(transId, { ':time': time, ...interpolations }, null, tr);
};

// Carbon __toString(): forHumans() unless a toStringFormat is set
P.toString = function () {
  const format = this._local.toStringFormat ?? FactoryImmutable.getInstance().getSettings().toStringFormat ?? null;
  if (!format) return this.forHumans();
  if (typeof format === 'function') return (format as (i: CarbonInterval) => string)(this);
  return this.format(format);
};

P.translateTimeStringTo = function (timeString, to = null) {
  return (registry.CarbonImmutable as unknown as { translateTimeString(s: string, f: string, t: string | null): string }).translateTimeString(timeString, this.locale(), to);
};

// Carbon Options::settings(): "locale" goes through locale()
const baseSettings = P.settings;
P.settings = function (this: CarbonInterval, settings: Settings) {
  baseSettings.call(this, settings);
  if (settings.locale != null) {
    const locales = (Array.isArray(settings.locale) ? settings.locale : [settings.locale]) as string[];
    this.locale(locales[0] as string, ...locales.slice(1));
  }
  return this;
} as typeof P.settings;

installSharedStatics(CarbonInterval);
(CarbonInterval as unknown as { parseFromLocale(i: string, l?: string | null): CarbonInterval }).parseFromLocale = function (interval: string, locale: string | null = null) {
  const C = registry.CarbonImmutable as unknown as { translateTimeString(s: string, f: string, t: string, m: number): string; getLocale(): string };
  return CarbonInterval.fromString(C.translateTimeString(interval, locale || C.getLocale(), CONSTANTS.DEFAULT_LOCALE, CONSTANTS.TRANSLATE_UNITS));
};
