/**
 * Static localization helpers (Carbon Traits/Localization.php statics, Traits/Creator.php
 * createFromIsoFormat / createFromLocaleFormat / createFromLocaleIsoFormat / parseFromLocale).
 */
import { CONSTANTS } from '../core/units/index.js';
import { InvalidFormatError } from '../errors/index.js';
import { FactoryImmutable } from '../factory/Factory.js';
import { Translator } from '../i18n/Translator.js';
import { pcreSourceToJs } from '../i18n/pcre.js';
import { factoryTranslator, translateWith, translationMessageWith, ISO_UNITS, FORMATS_TO_ISO } from './methods/localization.js';
import type { CarbonBase } from './CarbonBase.js';

export function activeTranslator(): Translator {
  return factoryTranslator(FactoryImmutable.getInstance());
}

export function getLocale(): string {
  return activeTranslator().getLocale();
}

export function setLocale(locale: string): void {
  activeTranslator().setLocale(locale);
}

export function setFallbackLocale(locale: string): void {
  const t = activeTranslator();
  if (t.getFallbackLocales().length === 1 && t.getFallbackLocales()[0] === locale) return;
  t.setFallbackLocales([locale]);
  const preferredLocale = t.getLocale();
  const preferred = t.getMessages(preferredLocale);
  const fallbackMessages: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(Translator.get(locale).getMessages(locale))) {
    const m = /^(?:a_)?(.+)_(?:standalone|ago|from_now|before|after|short|min)$/.exec(key);
    if (m && preferred[m[1] as string] !== undefined) continue;
    fallbackMessages[key] = value;
  }
  t.setMessages(preferredLocale, { ...(t.getMessages(locale) ?? {}), ...fallbackMessages, ...preferred } as never);
}

export function getFallbackLocale(): string | null {
  return activeTranslator().getFallbackLocales()[0] ?? null;
}

export function executeWithLocale<R>(locale: string, fn: (newLocale: string | false, translator: Translator) => R): R {
  const current = getLocale();
  setLocale(locale);
  const newLocale = getLocale();
  try {
    return fn(newLocale === 'en' && locale.slice(0, 2).toLowerCase() !== 'en' ? false : newLocale, activeTranslator());
  } finally {
    setLocale(current);
  }
}

export function localeHasShortUnits(locale: string): boolean {
  return executeWithLocale(locale, (newLocale, t) => {
    const y = translateWith(t, 'y');
    if (newLocale && y !== 'y' && y !== translateWith(t, 'year')) return true;
    const d = translateWith(t, 'd');
    if (d !== 'd' && d !== translateWith(t, 'day')) return true;
    const h = translateWith(t, 'h');
    return h !== 'h' && h !== translateWith(t, 'hour');
  });
}

export function localeHasDiffSyntax(locale: string): boolean {
  return executeWithLocale(locale, (newLocale, t) => {
    if (!newLocale) return false;
    for (const key of ['ago', 'from_now', 'before', 'after']) {
      if (typeof t.getFromCatalogue(newLocale, key) === 'function') continue;
      if (t.trans(key) === key) return false;
    }
    return true;
  });
}

const hasAll = (keys: string[]) => (locale: string) => executeWithLocale(locale, (newLocale, t) => Boolean(newLocale) && keys.every((k) => t.trans(k) !== k));
export const localeHasDiffOneDayWords = hasAll(['diff_now', 'diff_yesterday', 'diff_tomorrow']);
export const localeHasDiffTwoDayWords = hasAll(['diff_before_yesterday', 'diff_after_tomorrow']);
export const localeHasPeriodSyntax = hasAll(['period_recurrences', 'period_interval', 'period_start_date', 'period_end_date']);

// --- translateTimeString (Localization::translateTimeString, ported) ---------------------------------

const FILLER = '>>DO NOT REPLACE<<';
// preg_quote() for a JS 'u' RegExp: only JS syntax characters may be escaped in unicode mode
const quote = (s: string) => s.replace(/[.\\+*?[^\]$(){}|/]/g, '\\$&');

function cleanWord(word: string): string {
  let w = word.replace(/:count|%count|:time|:optional-space/g, '').split('’').join("'");
  w = w.replace(/\{(?:-?\d+(?:\.\d+)?|-?Inf)(?:,(?:-?\d+|-?Inf))?}|[[\]](?:-?\d+(?:\.\d+)?|-?Inf)(?:,(?:-?\d+|-?Inf))?[[\]]/g, '');
  return w.trim();
}

function wordsByKeys(keys: string[], messages: Record<string, unknown>, side: 'from' | 'to'): string[] {
  return keys.map((k) => {
    const message = side === 'from' && messages[`${k}_regexp`] !== undefined ? messages[`${k}_regexp`] : messages[k];
    if (!message || typeof message !== 'string') return FILLER;
    const parts = message.split('|');
    return side === 'to' || parts.length === 1 ? cleanWord(parts[parts.length - 1] as string) : `(?:${parts.map(cleanWord).join('|')})`;
  });
}

function list(messages: Record<string, unknown>, key: string, length: number, timeString: string, now: () => CarbonBase): string[] {
  const out: string[] = [];
  const fn = messages[key];
  if (typeof fn === 'function') {
    for (let i = 0; i < length; i++) out.push(String((fn as (...a: unknown[]) => unknown)(now(), timeString, i) ?? FILLER));
    return out;
  }
  for (let i = 0; i < length; i++) {
    const v = messages[`${key}.${i}`];
    out.push(v === undefined ? FILLER : String(v));
  }
  return out;
}

export function translateTimeString(timeStringIn: string, fromIn: string | null, toIn: string | null, mode: number, now: () => CarbonBase): string {
  const from = fromIn || getLocale();
  const to = toIn || CONSTANTS.DEFAULT_LOCALE;
  if (from === to) return timeStringIn;
  let timeString = timeStringIn.split('’').join("'");
  const translations: Record<string, string[]> = {};
  let monthTranslations: string[] = [];
  for (const side of ['from', 'to'] as const) {
    const language = side === 'from' ? from : to;
    const t = Translator.get(language);
    const messages = t.getMessages(language);
    if (!Object.keys(messages).length) return timeString;
    const ordinalWords: Record<string, string> = {};
    for (const [k, v] of Object.entries(messages)) if (k.startsWith('ordinal_words.')) ordinalWords[k.slice(14)] = String(v);
    if (Object.keys(ordinalWords).length) {
      const map = side === 'from' ? Object.fromEntries(Object.entries(ordinalWords).map(([a, b]) => [b, a])) : ordinalWords;
      timeString = timeString.replace(/(?<![\p{L}]|[\p{L}]-)\p{L}+(?!-?[\p{L}])/gu, (w) => map[w.toLowerCase()] ?? w);
    }
    const months = list(messages, 'months', 12, timeString, now);
    const weekdays = list(messages, 'weekdays', 7, timeString, now);
    const monthsShort = list(messages, 'months_short', 12, timeString, now);
    const weekdaysShort = list(messages, 'weekdays_short', 7, timeString, now);
    if (side === 'from') {
      for (const [names, key] of [[months, 'months'], [weekdays, 'weekdays']] as const) {
        const standalone = messages[`${key}_standalone.0`] !== undefined ? list(messages, `${key}_standalone`, names.length, timeString, now) : null;
        if (standalone) names.forEach((n, i) => (names[i] = `${n}|${standalone[i]}`));
      }
    }
    const process = (l: string[]) => (side === 'from' ? l.map((words) => words.split('|').map(quote).join('|')) : l);
    const meridiemFn = messages.meridiem;
    const meridiem = (hour: number) => {
      if (typeof meridiemFn === 'function') return String((meridiemFn as (...a: unknown[]) => unknown)(hour, 0, false));
      const m0 = messages['meridiem.0'] ?? 'AM';
      const m1 = messages['meridiem.1'] ?? 'PM';
      return String(hour < 12 ? m0 : m1);
    };
    const mt = [...(mode & CONSTANTS.TRANSLATE_MONTHS ? process(months) : []), ...(mode & CONSTANTS.TRANSLATE_MONTHS ? process(monthsShort) : [])];
    if (side === 'from' || side === 'to') monthTranslations = mt;
    translations[side] = [
      ...mt,
      ...(mode & CONSTANTS.TRANSLATE_DAYS ? process(weekdays) : []),
      ...(mode & CONSTANTS.TRANSLATE_DAYS ? process(weekdaysShort) : []),
      ...(mode & CONSTANTS.TRANSLATE_DIFF ? wordsByKeys(['diff_now', 'diff_today', 'diff_yesterday', 'diff_tomorrow', 'diff_before_yesterday', 'diff_after_tomorrow'], messages, side) : []),
      ...(mode & CONSTANTS.TRANSLATE_UNITS ? wordsByKeys(['year', 'month', 'week', 'day', 'hour', 'minute', 'second'], messages, side) : []),
      ...(mode & CONSTANTS.TRANSLATE_MERIDIEM ? process(Array.from({ length: 24 }, (_, h) => meridiem(h))) : []),
    ];
  }
  const fromT = (translations.from as string[]).map((w) => pcreSourceToJs(w.split('\\.').join('\\.?').split('’').join("'")));
  const toT = translations.to as string[];
  const monthNameCount = monthTranslations.length;
  const dayNameCount = mode & CONSTANTS.TRANSLATE_DAYS ? 14 : 0;
  const names = fromT.slice(0, monthNameCount + dayNameCount);
  const len = (n: string) => n.split('\\.?').join('').length;
  names.sort((a, b) => len(b) - len(a));
  const words = [...names, ...fromT.slice(names.length)];
  const subject = ` ${timeString} `;
  const re = new RegExp(`(?<=[\\d\\s+./,_-])(${words.join('|')})(?=[\\d\\s+./,_-])`, 'giu');
  const out = subject.replace(re, (chunk: string, _g: string, offset: number) => {
    let indexes = fromT.reduce<number[]>((acc, w, i) => (w === chunk ? [...acc, i] : acc), []);
    if (!indexes.length) {
      fromT.forEach((w, i) => {
        try {
          if (new RegExp(`^${w}$`, 'iu').test(chunk)) indexes.push(i);
        } catch {
          // ignore invalid fragments
        }
      });
    }
    if (indexes.length && /\d/.test(subject[offset - 1] ?? '')) {
      indexes = indexes.filter((i) => i < monthNameCount || i >= monthNameCount + dayNameCount);
      if (!indexes.length) return chunk;
    }
    if (indexes.length) {
      const isMonthName = /(?<![\w:./-])\d{1,2}(?:[\s.,/-]+|\s+(?:of|de)\s+)$/i.test(subject.slice(0, offset));
      const best = indexes.length > 1 && !isMonthName ? indexes.filter((i) => i >= monthNameCount) : [];
      const index = best[0] ?? (indexes[0] as number);
      return toT[index] ?? '';
    }
    return chunk;
  });
  return out.slice(1, -1);
}

// --- createFromIsoFormat helpers --------------------------------------------------------------------

const ISO_TO_PHP: Record<string, string> = {
  OD: 'd', OM: 'M', OY: 'Y', OH: 'G', Oh: 'g', Om: 'i', Os: 's', D: 'd', DD: 'd', Do: 'd', d: '!', dd: '!', ddd: 'D', dddd: 'D',
  DDD: 'z', DDDD: 'z', DDDo: 'z', e: '!', E: '!', H: 'G', HH: 'H', h: 'g', hh: 'h', k: 'G', kk: 'G', hmm: 'gi', hmmss: 'gis',
  Hmm: 'Gi', Hmmss: 'Gis', m: 'i', mm: 'i', a: 'a', A: 'a', s: 's', ss: 's', S: 'u', SS: 'u', SSS: 'v', SSSS: 'u', SSSSS: 'u',
  SSSSSS: 'u', SSSSSSS: 'u*', SSSSSSSS: 'u*', SSSSSSSSS: 'u*', M: 'm', MM: 'm', MMM: 'M', MMMM: 'M', Mo: 'm', Q: '!', Qo: '!',
  G: '!', GG: '!', GGG: '!', GGGG: '!', GGGGG: '!', g: '!', gg: '!', ggg: '!', gggg: '!', ggggg: '!', W: '!', WW: '!', Wo: '!',
  w: '!', ww: '!', wo: '!', x: 'U???', X: 'U', Y: 'Y', YY: 'y', YYYY: 'Y', YYYYY: 'Y', YYYYYY: 'Y', z: 'e', zz: 'e', Z: 'e', ZZ: 'e',
};

function escapeIsoFormatText(format: string): string {
  return format.replace(/\\.|\[((?:\\.|[^\]\\])*)]/gs, (m: string, inner: string | undefined) => (inner !== undefined ? inner.replace(/\\?(.)/gsu, '\\$1') : m));
}

export function expandIsoLocaleFormats(format: string, locale: string | null): string {
  const t = Translator.get(locale);
  const formats: Record<string, unknown> = {};
  for (const k of ['LT', 'LTS', 'L', 'LL', 'LLL', 'LLLL']) formats[k] = translationMessageWith(t, `formats.${k}`, locale);
  return escapeIsoFormatText(escapeIsoFormatText(format).replace(/(?<!\\)(\\{2})*(LTS|LT|[Ll]{1,4})/g, (m: string) => {
    const code = m.replace(/^\\+/, '');
    const v = formats[code];
    return v != null ? String(v) : String(formats[code.toUpperCase()] ?? '').replace(/MMMM|MM|DD|dddd/g, (c) => c.slice(1));
  }));
}

/** Converts an ISO (moment) format to a PHP createFromFormat format (Carbon createFromIsoFormat). */
export function isoToPhpFormat(isoFormat: string): { format: string; dayOfYearUsed: boolean } {
  let dayOfYearUsed = false;
  const re = new RegExp(`(?<!\\\\)(\\\\{2})*(${CONSTANTS.ISO_FORMAT_REGEXP}|[A-Za-z])`, 'g');
  const format = isoFormat.replace(re, (match: string) => {
    const code = match.replace(/^\\+/, '');
    if (code === 'DDD' || code === 'DDDD' || code === 'DDDo') dayOfYearUsed = true;
    const r = ISO_TO_PHP[code] ?? '?';
    if (r === '!') throw new InvalidFormatError(`Format ${code} not supported for creation.`);
    return match.slice(0, match.length - code.length) + r;
  });
  return { format, dayOfYearUsed };
}

export function namesTranslationMode(tokens: string, months: RegExp, days: RegExp): number {
  return (months.test(tokens) ? CONSTANTS.TRANSLATE_MONTHS : 0) | (days.test(tokens) ? CONSTANTS.TRANSLATE_DAYS : 0) | (/[aA]/.test(tokens) ? CONSTANTS.TRANSLATE_MERIDIEM : 0);
}

export { ISO_UNITS, FORMATS_TO_ISO, translateWith, translationMessageWith };
