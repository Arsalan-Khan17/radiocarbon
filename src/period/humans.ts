/** Localized CarbonPeriod::toString() (Carbon CarbonPeriod.php toString, ported). */
import { CarbonPeriod } from './CarbonPeriod.js';
import { translateWith } from '../carbon/methods/localization.js';
import { activeTranslator } from '../carbon/localeStatics.js';
import { FactoryImmutable } from '../factory/Factory.js';
import type { CarbonInterval } from '../interval/CarbonInterval.js';
import { Translator } from '../i18n/Translator.js';
import type { Language } from '../i18n/Language.js';
import { translationMessageWith } from '../carbon/methods/localization.js';
import { installSharedStatics } from '../i18n/sharedStatics.js';
import type { CarbonPeriodMacros } from '../macros/core.js';
import { CarbonPeriodImmutable } from './CarbonPeriod.js';
import { CONSTANTS } from '../core/units/index.js';
import type { Settings } from '../context/settings.js';

type Params = Record<string, unknown>;

declare module './CarbonPeriod.js' {
  interface CarbonPeriod extends CarbonPeriodMacros {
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
    translateTimeStringTo(timeString: string, to?: string | null): string;
  }
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace CarbonPeriod {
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
  }
}

const P = CarbonPeriod.prototype;
type Local = { translator?: unknown; locale?: string | null };
const localOf = (p: CarbonPeriod) => p._local as unknown as Local;

P._translator = function () {
  const t = localOf(this).translator;
  return t instanceof Translator ? t : activeTranslator();
};
P.hasLocalTranslator = function () { return localOf(this).translator instanceof Translator; };
P.getLocalTranslator = function () { return this._translator(); };
P.setLocalTranslator = function (translator) {
  const self = (this as unknown as { _copyIfImmutable(): CarbonPeriod })._copyIfImmutable();
  self._local = Object.freeze({ ...self._local, translator }) as never;
  return self as never;
};
// Carbon mutates even CarbonPeriodImmutable here; radiocarbon returns a copy for the immutable class (D-24 #7)
P.locale = function (this: CarbonPeriod, locale?: string | null, ...fallbacks: string[]) {
  if (locale === undefined || locale === null) return this._translator().getLocale();
  const local = localOf(this).translator;
  if (local instanceof Translator && local.getLocale() === locale) return this;
  const translator = Translator.get(locale);
  if (fallbacks.length) {
    translator.setFallbackLocales(fallbacks);
    for (const fb of fallbacks) {
      const messages = Translator.get(fb).getMessages();
      if (messages[fb]) translator.setMessages(fb, messages[fb]);
    }
  }
  const self = (this as unknown as { _copyIfImmutable(): CarbonPeriod })._copyIfImmutable();
  self._local = Object.freeze({ ...self._local, translator, locale: translator.getLocale() }) as never;
  return self;
} as CarbonPeriod['locale'];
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
P.translateTimeStringTo = function (timeString, to = null) {
  return (CarbonPeriod as unknown as { translateTimeString(s: string, f: string, t: string | null, m: number): string }).translateTimeString(timeString, this.locale(), to, CONSTANTS.TRANSLATE_ALL);
};

// Carbon Options::settings(): "locale" goes through locale()
const baseSettings = P.settings;
P.settings = function (this: CarbonPeriod, settings: Settings) {
  const self = baseSettings.call(this, settings) as CarbonPeriod;
  if (settings.locale != null) {
    const locales = (Array.isArray(settings.locale) ? settings.locale : [settings.locale]) as string[];
    return self.locale(locales[0] as string, ...locales.slice(1));
  }
  return self;
} as typeof P.settings;

installSharedStatics(CarbonPeriod);
installSharedStatics(CarbonPeriodImmutable);

CarbonPeriod.prototype.toString = function (this: CarbonPeriod): string {
  const format = this._local.toStringFormat ?? FactoryImmutable.getInstance().getSettings().toStringFormat ?? null;
  if (typeof format === 'function') return (format as (p: CarbonPeriod) => string)(this);
  const translator = activeTranslator();
  const start = this.getStartDate();
  const end = this.getEndDate();
  const fmt = (format as string | null) ?? (!start.isStartOfDay() || (end && !end.isStartOfDay()) ? 'Y-m-d H:i:s' : 'Y-m-d');
  const parts: string[] = [];
  if (this._recurrences !== null) parts.push(translateWith(translator, 'period_recurrences', {}, this._recurrences));
  parts.push(translateWith(translator, 'period_interval', { ':interval': (this.getDateInterval() as CarbonInterval).forHumans({ join: true }) }));
  parts.push(translateWith(translator, 'period_start_date', { ':date': start.rawFormat(fmt) }));
  if (end !== null) parts.push(translateWith(translator, 'period_end_date', { ':date': end.rawFormat(fmt) }));
  const result = parts.join(' ');
  const first = String.fromCodePoint(result.codePointAt(0) ?? 0);
  return result ? first.toUpperCase() + result.slice(first.length) : result;
};
