/**
 * Static API shared by Carbon and CarbonImmutable: creation (Traits/Creator.php, Timestamp.php),
 * static options (Traits/StaticOptions.php minus the deprecated setters, D-23) and test clock
 * (Traits/Test.php). Statics read/write the *active factory* (D-09).
 */
import { CarbonBase, type CarbonClass } from './CarbonBase.js';
import { InvalidDateError, InvalidFormatError, OutOfRangeError } from '../errors/index.js';
import { FactoryImmutable, type TestNowInput } from '../factory/Factory.js';
import { CarbonTimeZone, type TimeZoneInput } from '../timezone/CarbonTimeZone.js';
import { defaultTimezoneObject } from '../context/runtime.js';
import { EMPTY_LOCAL } from '../context/settings.js';
import { CONSTANTS, pluralUnit, singularUnit, isModifiableUnit, DAY_NAMES } from '../core/units/index.js';
import { Month } from '../enums/index.js';
import { createFromFormat as parseFromFormat, type LastErrors } from '../parsing/fromFormat.js';
import { constructFrom, nowFor, hasMockedNow, isDateObject, toZdt, tzOf, zdtFromTimestamp, integerAndDecimalParts } from '../parsing/construct.js';
import { fromEpochNs, wallOf, type Zdt } from '../core/wall.js';
import { scanHasRelative } from '../parsing/timelib/apply.js';
import { hasFormat, hasFormatWithModifiers } from '../parsing/hasFormat.js';
import * as L from './localeStatics.js';
import { mixinMacros, macroContext, type MacroFunction } from '../macros/core.js';
import { callStaticMacro } from './methods/macros.js';
import { dateFromSerialized } from '../serialization/index.js';
import { getTimeFormatByPrecision } from './methods/format.js';
import { Translator } from '../i18n/Translator.js';
import { Language } from '../i18n/Language.js';

let lastErrors: LastErrors | false = false;

type Static<R extends CarbonBase> = CarbonClass<R> & { new (time?: unknown, tz?: TimeZoneInput | null): R };

function setLastErrors(errors: LastErrors | false): void {
  lastErrors = errors && (errors.warning_count > 0 || errors.error_count > 0) ? errors : false;
}

function factory() {
  return FactoryImmutable.getInstance();
}

/** CarbonBase typed with Carbon's class constants as statics (attached at the end of this file). */
const CarbonBaseWithConstants = CarbonBase as unknown as (abstract new (...args: never[]) => CarbonBase) & typeof CarbonBase & { readonly [K in keyof typeof CONSTANTS]: (typeof CONSTANTS)[K] };

export abstract class CarbonStatics extends CarbonBaseWithConstants {
  // --- core creation -------------------------------------------------------------------------

  /** Get a Carbon instance for the current date and time. */
  static now<R extends CarbonBase>(this: Static<R>, timezone?: TimeZoneInput | null): R {
    return new this(null, timezone);
  }

  /** Create a Carbon instance for today (midnight). */
  static today<R extends CarbonBase>(this: Static<R>, timezone?: TimeZoneInput | null): R {
    return (this as unknown as typeof CarbonStatics).rawParse.call(this, 'today', timezone) as R;
  }

  /** Create a Carbon instance for tomorrow (midnight). */
  static tomorrow<R extends CarbonBase>(this: Static<R>, timezone?: TimeZoneInput | null): R {
    return (this as unknown as typeof CarbonStatics).rawParse.call(this, 'tomorrow', timezone) as R;
  }

  /** Create a Carbon instance for yesterday (midnight). */
  static yesterday<R extends CarbonBase>(this: Static<R>, timezone?: TimeZoneInput | null): R {
    return (this as unknown as typeof CarbonStatics).rawParse.call(this, 'yesterday', timezone) as R;
  }

  /**
   * Create a carbon instance from a string (PHP strtotime grammar, D-10), a date object or a
   * timestamp number.
   */
  static parse<R extends CarbonBase>(this: Static<R>, time?: unknown, timezone?: TimeZoneInput | null): R {
    return (this as unknown as typeof CarbonStatics).rawParse.call(this, time, timezone) as R;
  }

  /** parse() without the custom parse function hook. */
  static rawParse<R extends CarbonBase>(this: Static<R>, time?: unknown, timezone?: TimeZoneInput | null): R {
    if (time !== null && time !== undefined && typeof time === 'object' && isDateObject(time)) {
      return (this as unknown as typeof CarbonStatics).instance.call(this, time) as R;
    }
    try {
      return new this(time, timezone);
    } catch (e) {
      if (e instanceof InvalidFormatError) throw new InvalidFormatError(`Could not parse '${String(time)}': ${e.message}`, { cause: e });
      throw e;
    }
  }

  /**
   * Create a Carbon instance from a date object (Carbon, JS Date, Temporal), keeping its
   * timezone and (for Carbon sources) its settings.
   */
  static instance<R extends CarbonBase>(this: Static<R>, date: unknown): R {
    if (date instanceof CarbonBase) {
      return this._wrap(date._z, date._tz, date._local, date._factory);
    }
    const tz = tzOf(date, defaultTimezoneObject());
    const z = toZdt(date, tz);
    return this._wrap(z, tz, EMPTY_LOCAL, FactoryImmutable.getCurrentClock());
  }

  /** Alias of instance() for any accepted date object (Carbon: createFromInterface). */
  static createFromInterface<R extends CarbonBase>(this: Static<R>, date: unknown): R {
    return (this as unknown as typeof CarbonStatics).instance.call(this, date) as R;
  }

  /**
   * Carbon make(): instance for date objects, parse for non-empty strings, null otherwise.
   */
  static make<R extends CarbonBase>(this: Static<R>, value: unknown, timezone: TimeZoneInput | null = null): R | null {
    if (value !== null && typeof value === 'object' && isDateObject(value)) {
      return (this as unknown as typeof CarbonStatics).instance.call(this, value) as R;
    }
    if (typeof value === 'string') {
      const v = value.trim();
      if (!/^P[\dT]/.test(v) && !/^R\d/.test(v) && /[a-z\d]/i.test(v)) {
        return (this as unknown as typeof CarbonStatics).parse.call(this, v, timezone) as R;
      }
    }
    return null;
  }

  /**
   * Create a new instance from a specific date and time. Unset (null) parts default to "now";
   * out-of-range values overflow like PHP (strict mode bounds 0..99 for month/day/hour/minute/second).
   */
  static create<R extends CarbonBase>(
    this: Static<R>,
    year: number | string | CarbonBase | Date | null = 0,
    month: number | Month | string | null = 1,
    day: number | null = 1,
    hour: number | null = 0,
    minute: number | null = 0,
    second: number | null = 0,
    timezone: TimeZoneInput | null = null,
  ): R | null {
    let mo: number | string | null = month instanceof Month ? month.value : month;
    if ((typeof year === 'string' && !/^\s*[+-]?\d+(\.\d+)?\s*$/.test(year)) || (year !== null && typeof year === 'object')) {
      const tz = timezone ?? (typeof mo === 'string' ? mo : null);
      return (this as unknown as typeof CarbonStatics).parse.call(this, year, tz) as R;
    }
    let defaults: ReturnType<typeof wallOf> | null = null;
    const tzObj = CarbonTimeZone.instance(timezone);
    const getDefault = () => (defaults ??= wallOf(nowFor(tzObj ?? defaultTimezoneObject())));
    const y = year === null ? getDefault().year : Number(year);
    mo = mo === null ? getDefault().month : Number(mo);
    const d = day === null ? getDefault().day : day;
    const h = hour === null ? getDefault().hour : hour;
    const i = minute === null ? getDefault().minute : minute;
    const s = second === null ? getDefault().second + getDefault().microsecond / 1e6 : Number(second);
    const strict = factory().isStrictModeEnabled();
    const assertBetween = (unit: string, value: number, min: number, max: number) => {
      if (strict && (value < min || value > max)) {
        throw new OutOfRangeError(`${unit} must be between ${min} and ${max}, ${value} given`);
      }
    };
    assertBetween('month', mo, 0, 99);
    assertBetween('day', d, 0, 99);
    assertBetween('hour', h, 0, 99);
    assertBetween('minute', i, 0, 99);
    assertBetween('second', s, 0, 99);
    let fixYear: number | null = null;
    let yy = y;
    if (yy < 0) {
      fixYear = yy;
      yy = 0;
    } else if (yy > 9999) {
      fixYear = yy - 9999;
      yy = 9999;
    }
    const secondStr = `${s < 10 ? '0' : ''}${s.toFixed(6)}`;
    const text = `${yy}-${mo}-${d} ${h}:${String(i).padStart(2, '0')}:${secondStr.padStart(2, '0')}`;
    let instance = (this as unknown as typeof CarbonStatics).rawCreateFromFormat.call(this, '!Y-n-j G:i:s.u', text, timezone) as R | null;
    if (instance && fixYear !== null) {
      instance = (instance as unknown as { addYears(n: number): R }).addYears(fixYear);
    }
    return instance;
  }

  /**
   * Like create() but throws InvalidDateError for any component outside its valid range
   * (or returns null when strict mode is disabled).
   */
  static createSafe<R extends CarbonBase>(
    this: Static<R>,
    year: number | null = null, month: number | Month | null = null, day: number | null = null,
    hour: number | null = null, minute: number | null = null, second: number | null = null,
    timezone: TimeZoneInput | null = null,
  ): R | null {
    const mo = month instanceof Month ? month.value : month;
    const fields: Array<[string, number | null, number, number]> = [
      // Carbon getRangesByUnit() (Traits/Date.php)
      ['year', year, 1, 9999], ['month', mo, 1, 12], ['day', day, 1, 31],
      ['hour', hour, 0, 23], ['minute', minute, 0, 59], ['second', second, 0, 59],
    ];
    const strict = factory().isStrictModeEnabled();
    for (const [field, value, min, max] of fields) {
      if (value !== null && (!Number.isInteger(value) || value < min || value > max)) {
        if (strict) throw new InvalidDateError(`${field} : ${value} is not a valid value.`);
        return null;
      }
    }
    const instance = (this as unknown as typeof CarbonStatics).create.call(this, year, mo, day, hour, minute, second, timezone) as R | null;
    if (instance === null) return null;
    const actual: Record<string, number> = {
      year: instance._z.year, month: instance._z.month, day: instance._z.day,
      hour: instance._z.hour, minute: instance._z.minute, second: instance._z.second,
    };
    for (const [field, value] of [...fields].reverse()) {
      if (value !== null && value !== actual[field]) {
        if (strict) throw new InvalidDateError(`${field} : ${value} is not a valid value.`);
        return null;
      }
    }
    return instance;
  }

  /** create() with strict mode forced on for the call. */
  static createStrict<R extends CarbonBase>(
    this: Static<R>, year: number | null = 0, month: number | null = 1, day: number | null = 1,
    hour: number | null = 0, minute: number | null = 0, second: number | null = 0, timezone: TimeZoneInput | null = null,
  ): R {
    const f = factory();
    const initial = f.isStrictModeEnabled();
    f.useStrictMode(true);
    try {
      return (this as unknown as typeof CarbonStatics).create.call(this, year, month, day, hour, minute, second, timezone) as R;
    } finally {
      f.useStrictMode(initial);
    }
  }

  static createFromDate<R extends CarbonBase>(this: Static<R>, year: number | null = null, month: number | Month | null = null, day: number | null = null, timezone: TimeZoneInput | null = null): R {
    return (this as unknown as typeof CarbonStatics).create.call(this, year, month, day, null, null, null, timezone) as R;
  }

  static createMidnightDate<R extends CarbonBase>(this: Static<R>, year: number | null = null, month: number | Month | null = null, day: number | null = null, timezone: TimeZoneInput | null = null): R {
    return (this as unknown as typeof CarbonStatics).create.call(this, year, month, day, 0, 0, 0, timezone) as R;
  }

  static createFromTime<R extends CarbonBase>(this: Static<R>, hour: number | null = 0, minute: number | null = 0, second: number | null = 0, timezone: TimeZoneInput | null = null): R {
    return (this as unknown as typeof CarbonStatics).create.call(this, null, null, null, hour, minute, second, timezone) as R;
  }

  static createFromTimeString<R extends CarbonBase>(this: Static<R>, time: string, timezone: TimeZoneInput | null = null): R {
    const today = (this as unknown as typeof CarbonStatics).today.call(this, timezone) as unknown as { setTimeFromTimeString(t: string): R };
    return today.setTimeFromTimeString(time);
  }

  // --- createFromFormat -------------------------------------------------------------------

  /** PHP createFromFormat() grammar; returns null on failure when strict mode is off. */
  static createFromFormat<R extends CarbonBase>(this: Static<R>, format: string, time: string | number, timezone: TimeZoneInput | null = null): R | null {
    return (this as unknown as typeof CarbonStatics).rawCreateFromFormat.call(this, format, String(time), timezone) as R | null;
  }

  static rawCreateFromFormat<R extends CarbonBase>(this: Static<R>, format: string, time: string, timezone: TimeZoneInput | null = null): R | null {
    let fmt = format;
    let txt = time;
    // Work-around for https://bugs.php.net/bug.php?id=80141 (Carbon): expand "c"
    if (fmt.includes('c')) fmt = fmt.replace(/(?<!\\)((?:\\{2})*)c/g, '$1Y-m-d\\TH:i:sP');
    // Carbon moves a meridiem placed before the hour to after it
    const aMatch = /(?<!\\)(?:\\{2})*(a|A)/.exec(fmt);
    const hMatch = /(?<!\\)(?:\\{2})*(h|g|H|G)/.exec(fmt);
    const mMatch = /am|pm|AM|PM/.exec(txt);
    if (aMatch && hMatch && mMatch) {
      const aIdx = aMatch.index + aMatch[0].length - 1;
      const hIdx = hMatch.index + hMatch[0].length - 1;
      if (aIdx < hIdx) {
        fmt = `${fmt.slice(0, aIdx)}${fmt.slice(aIdx + 1)} ${fmt[aIdx]}`;
        txt = `${txt.slice(0, mMatch.index)}${txt.slice(mMatch.index + mMatch[0].length)} ${mMatch[0]}`;
      }
    }
    let tz = CarbonTimeZone.instance(timezone);
    // Carbon first parses the unmodified format (error messages and lastErrors come from this attempt);
    // only a successful parse is redone on top of the mocked "now".
    const mocked = hasMockedNow();
    const first = mocked ? parseFromFormat(fmt, txt, tz, defaultTimezoneObject(), nowFor, false) : null;
    if (first && first.zdt === null) {
      setLastErrors(first.lastErrors);
      if (factory().isStrictModeEnabled()) throw new InvalidFormatError(Object.values(first.lastErrors.errors).join('\n'));
      return null;
    }
    // With a test clock and no timezone given (neither argument nor in the format), Carbon uses the mock's timezone.
    if (tz === null && hasMockedNow()) {
      const nonIgnored = fmt.replace(/^.*(?<!\\)(?:\\{2})*!/s, '');
      if (!/(?<!\\)(?:\\{2})*[eOPT]/.test(nonIgnored)) {
        const mock = nowFor(defaultTimezoneObject());
        tz = tzOfMock() ?? new CarbonTimeZone(mock.timeZoneId);
      }
    }
    const result = parseFromFormat(fmt, txt, tz, defaultTimezoneObject(), nowFor, mocked);
    setLastErrors(first ? first.lastErrors : result.lastErrors);
    if (result.zdt !== null && result.tz !== null) {
      return this._wrap(result.zdt, result.tz, EMPTY_LOCAL, FactoryImmutable.getCurrentClock());
    }
    if (factory().isStrictModeEnabled()) {
      throw new InvalidFormatError(Object.values(result.lastErrors.errors).join('\n'));
    }
    return null;
  }

  /** Whether createFromFormat() would succeed for this input. */
  static canBeCreatedFromFormat(date: string | null, format: string): boolean {
    if (date === null) return false;
    try {
      if (parseFromFormat(format, date, null, defaultTimezoneObject(), nowFor).zdt === null) return false;
    } catch {
      return false;
    }
    return hasFormatWithModifiers(date, format);
  }

  /** Carbon hasFormat(): strict regex validation of `date` against PHP `format`. */
  static hasFormat(date: string, format: string): boolean {
    return hasFormat(date, format);
  }

  static hasFormatWithModifiers(date: string | null, format: string): boolean {
    return hasFormatWithModifiers(date, format);
  }

  /** PHP DateTime::getLastErrors() of the last createFromFormat() call. */
  static getLastErrors(): LastErrors | false {
    return lastErrors;
  }

  // --- timestamps -------------------------------------------------------------------------

  static createFromTimestampUTC<R extends CarbonBase>(this: Static<R>, timestamp: number | string): R {
    const { z, tz } = zdtFromTimestamp(timestamp);
    return this._wrap(z, tz, EMPTY_LOCAL, FactoryImmutable.getCurrentClock());
  }

  static createFromTimestamp<R extends CarbonBase>(this: Static<R>, timestamp: number | string, timezone: TimeZoneInput | null = null): R {
    const date = (this as unknown as typeof CarbonStatics).createFromTimestampUTC.call(this, timestamp) as unknown as { setTimezone(tz: TimeZoneInput): R } & R;
    return timezone === null || timezone === undefined ? date : date.setTimezone(timezone);
  }

  static createFromTimestampMsUTC<R extends CarbonBase>(this: Static<R>, timestamp: number | string): R {
    let [milliseconds, microseconds] = integerAndDecimalParts(timestamp, 3);
    const sign = milliseconds < 0 || (milliseconds === 0 && microseconds < 0) ? -1 : 1;
    milliseconds = Math.abs(milliseconds);
    microseconds = sign * (Math.abs(microseconds) + 1000 * (milliseconds % 1000));
    let seconds = sign * Math.floor(milliseconds / 1000);
    const delta = Math.floor(microseconds / 1_000_000);
    seconds = Math.trunc(seconds + delta);
    microseconds -= delta * 1_000_000;
    const tz = new CarbonTimeZone('+00:00');
    const z = fromEpochNs(BigInt(seconds) * 1_000_000_000n + BigInt(Math.trunc(microseconds)) * 1000n, tz);
    return this._wrap(z, tz, EMPTY_LOCAL, FactoryImmutable.getCurrentClock());
  }

  static createFromTimestampMs<R extends CarbonBase>(this: Static<R>, timestamp: number | string, timezone: TimeZoneInput | null = null): R {
    const date = (this as unknown as typeof CarbonStatics).createFromTimestampMsUTC.call(this, timestamp) as unknown as { setTimezone(tz: TimeZoneInput): R } & R;
    return timezone === null || timezone === undefined ? date : date.setTimezone(timezone);
  }

  // --- static options (read the active factory) -------------------------------------------

  static isStrictModeEnabled(): boolean {
    return factory().isStrictModeEnabled();
  }

  static shouldOverflowMonths(): boolean {
    return factory().shouldOverflowMonths();
  }

  static shouldOverflowYears(): boolean {
    return factory().shouldOverflowYears();
  }

  static getHumanDiffOptions(): number {
    return factory().getHumanDiffOptions();
  }

  static resetToStringFormat(): void {
    factory().resetToStringFormat();
  }

  static getWeekendDays(): number[] {
    return factory().getWeekendDays();
  }

  /** Carbon getMidDayAt(): 12 (the deprecated setter is not provided, D-23). */
  static getMidDayAt(): number {
    return 12;
  }

  static getDays(): string[] {
    return [...DAY_NAMES];
  }

  static singularUnit(unit: string): string {
    return singularUnit(unit);
  }

  static pluralUnit(unit: string): string {
    return pluralUnit(unit);
  }

  static isModifiableUnit(unit: string): boolean {
    return isModifiableUnit(unit);
  }

  /** Carbon hasRelativeKeywords(): whether the time string contains relative parts. */
  static hasRelativeKeywords(time: string | null): boolean {
    if (!time || time.trim() === '') return false;
    if (/^\d{4}-\d{2}-\d{2}(\s|T|$)/.test(time.trim())) {
      // Carbon fast path: an ISO date never has relative keywords unless followed by text
      return scanHasRelative(time);
    }
    try {
      return scanHasRelative(time);
    } catch {
      return false;
    }
  }

  /** Carbon getTimeFormatByPrecision(): 'H:i', 'H:i:s', 'H:i:s.v' or 'H:i:s.u'. */
  static getTimeFormatByPrecision(unitPrecision: string): string {
    return getTimeFormatByPrecision(unitPrecision);
  }

  /** First day of the week (0 = Sunday) of the locale (default: the current one). */
  static getWeekStartsAt(locale: string | null = null): number {
    const translator = locale ? Translator.get(locale) : L.activeTranslator();
    return Math.trunc(Number(L.translationMessageWith(translator, 'first_day_of_week')));
  }

  /** Last day of the week (0 = Sunday) of the locale. */
  static getWeekEndsAt(locale: string | null = null): number {
    const start = (this as unknown as typeof CarbonStatics).getWeekStartsAt(locale);
    return (7 + (-1 % 7) + start) % 7;
  }

  // --- serialization (D-14) ----------------------------------------------------------------

  /** Restores a value from serialize() (JSON envelope) or from PHP serialize() of a Carbon object. */
  static fromSerialized<R extends CarbonBase>(this: Static<R>, value: string): R {
    return dateFromSerialized(this as never, value) as R;
  }

  // --- macros (Carbon Traits/Macro.php: registration on the default factory, lookups on the current one) ---

  static macro(name: string, macro: MacroFunction | null): void {
    FactoryImmutable.getDefaultInstance().macro(name, macro);
  }

  static hasMacro(name: string): boolean {
    return factory().hasMacro(name);
  }

  static getMacro(name: string): MacroFunction | null {
    return factory().getMacro(name);
  }

  static resetMacros(): void {
    FactoryImmutable.getDefaultInstance().resetMacros();
  }

  static genericMacro(macro: MacroFunction, priority = 0): void {
    FactoryImmutable.getDefaultInstance().genericMacro(macro, priority);
  }

  /** Registers the callables returned by each method of `mixin` as macros (Carbon Mixin::mixin). */
  static mixin(mixin: object): void {
    for (const [name, macro] of mixinMacros(mixin)) (this as unknown as typeof CarbonStatics).macro(name, macro);
  }

  /** Static macro call (Carbon __callStatic): `this` inside the macro is the class. */
  static callMacro(name: string, ...args: unknown[]): unknown {
    return callStaticMacro(this, name, args);
  }

  /** Carbon Mixin::context(): the instance the running macro was called on, null in a static call. */
  static context<R extends CarbonBase>(this: Static<R>): R | null {
    return macroContext() as R | null;
  }

  /** Carbon Mixin::this(): the macro's instance, or a new "now" instance in a static call. */
  static this<R extends CarbonBase>(this: Static<R>): R {
    return (macroContext() as R | null) ?? (this as unknown as typeof CarbonStatics).now.call(this) as R;
  }

  // --- test clock ---------------------------------------------------------------------------

  /**
   * Set a test now (value, closure or null). Applies to the default factory; for isolated
   * tests prefer `factory.setTestNow()` or `withTestNow()` (D-15).
   */
  static setTestNow(testNow: TestNowInput = null): void {
    FactoryImmutable.getDefaultInstance().setTestNow(testNow);
  }

  static getTestNow(): TestNowInput {
    return factory().getTestNow();
  }

  static hasTestNow(): boolean {
    return factory().hasTestNow();
  }

  /** Run callback with a temporary test now (restored afterwards, also on throw/reject). */
  static withTestNow<T>(testNow: TestNowInput, callback: () => T): T {
    return FactoryImmutable.getDefaultInstance().withTestNow(testNow, callback);
  }

  /**
   * Sets a test now and makes its timezone the default one (Carbon setTestNowAndTimezone); null
   * restores the default timezone that was in place before.
   */
  static setTestNowAndTimezone(...args: [testNow?: TestNowInput, timezone?: TimeZoneInput | null]): void {
    FactoryImmutable.getDefaultInstance().setTestNowAndTimezone(...args);
  }

  /** Async in JS (D-15): advances the test clock when one is set, else waits. */
  static async sleep(seconds: number): Promise<void> {
    const f = factory();
    const testNow = f.getTestNow();
    if (testNow != null && typeof testNow !== 'function') {
      f.setTestNow((testNow as { avoidMutation(): { addSeconds(s: number): unknown } }).avoidMutation().addSeconds(seconds));
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
  }

  // --- localization (Traits/Localization.php statics) ------------------------------------------

  static getTranslator(): Translator { return L.activeTranslator(); }
  /** Carbon StaticLocalization: sets the default factory's translator (getTranslator reads the current one). */
  static setTranslator(translator: Translator): void { FactoryImmutable.getDefaultInstance().setTranslator(translator); }
  static getLocale(): string { return L.getLocale(); }
  static setLocale(locale: string): void { L.setLocale(locale); }
  static setFallbackLocale(locale: string): void { L.setFallbackLocale(locale); }
  static getFallbackLocale(): string | null { return L.getFallbackLocale(); }
  static executeWithLocale<T>(locale: string, fn: (newLocale: string | false, translator: Translator) => T): T { return L.executeWithLocale(locale, fn); }
  static localeHasShortUnits(locale: string): boolean { return L.localeHasShortUnits(locale); }
  static localeHasDiffSyntax(locale: string): boolean { return L.localeHasDiffSyntax(locale); }
  static localeHasDiffOneDayWords(locale: string): boolean { return L.localeHasDiffOneDayWords(locale); }
  static localeHasDiffTwoDayWords(locale: string): boolean { return L.localeHasDiffTwoDayWords(locale); }
  static localeHasPeriodSyntax(locale: string): boolean { return L.localeHasPeriodSyntax(locale); }
  static getAvailableLocales(): string[] { return L.activeTranslator().getAvailableLocales(); }
  static getAvailableLocalesInfo(): Record<string, Language> {
    return Object.fromEntries(this.getAvailableLocales().map((id) => [id, new Language(id)]));
  }
  static translateWith(translator: Translator, key: string, parameters: Record<string, unknown> = {}, number: number | string | null = null): string {
    return L.translateWith(translator, key, parameters, number);
  }
  static getTranslationMessageWith(translator: Translator, key: string, locale: string | null = null, defaultValue: unknown = null): unknown {
    return L.translationMessageWith(translator, key, locale, defaultValue);
  }
  static translateTimeString(timeString: string, from: string | null = null, to: string | null = null, mode: number = CONSTANTS.TRANSLATE_ALL): string {
    return L.translateTimeString(timeString, from, to, mode, () => (registryNow() as CarbonBase));
  }
  static getIsoUnits(): Record<string, unknown> { return { ...L.ISO_UNITS }; }
  static getFormatsToIsoReplacements(): Record<string, unknown> { return { ...L.FORMATS_TO_ISO }; }

  /** Create from a moment-style (ISO) format; locale formats (L, LT…) expanded with `locale`. */
  static createFromIsoFormat<R extends CarbonBase>(this: Static<R>, format: string, time: string, timezone: TimeZoneInput | null = null, locale: string | null = CONSTANTS.DEFAULT_LOCALE): R | null {
    const expanded = L.expandIsoLocaleFormats(format, locale);
    const { format: php, dayOfYearUsed } = L.isoToPhpFormat(expanded);
    let date = (this as unknown as typeof CarbonStatics).rawCreateFromFormat.call(this, php, time, timezone) as R | null;
    if (dayOfYearUsed && date) date = (date as unknown as { subDay(): R }).subDay();
    return date;
  }

  /** createFromFormat() with month/day names in the given locale. */
  static createFromLocaleFormat<R extends CarbonBase>(this: Static<R>, format: string, locale: string, time: string, timezone: TimeZoneInput | null = null): R | null {
    const fmt = format.replace(/(?:\\[a-zA-Z]|[bfkqCEJKQRV]){2,}/g, (m) => {
      const word = m.split('\\').join('');
      const translated = L.translateTimeString(word, locale, CONSTANTS.DEFAULT_LOCALE, CONSTANTS.TRANSLATE_ALL, () => registryNow() as CarbonBase);
      return word === translated ? m : translated.replace(/[a-zA-Z]/g, '\\$&');
    });
    const mode = fmt.includes('\\') ? CONSTANTS.TRANSLATE_ALL : L.namesTranslationMode(fmt, /[MF]/, /[Dl]/);
    const translatedTime = L.translateTimeString(time, locale, CONSTANTS.DEFAULT_LOCALE, mode, () => registryNow() as CarbonBase);
    return (this as unknown as typeof CarbonStatics).rawCreateFromFormat.call(this, fmt, translatedTime, timezone) as R | null;
  }

  static createFromLocaleIsoFormat<R extends CarbonBase>(this: Static<R>, format: string, locale: string, time: string, timezone: TimeZoneInput | null = null): R | null {
    let fmt = L.expandIsoLocaleFormats(format, locale);
    const tokens = fmt.replace(/\\./gsu, '');
    const mode = L.namesTranslationMode(tokens, /M{3}/, /d{2}/);
    const now = () => registryNow() as CarbonBase;
    const translatedTime = L.translateTimeString(time, locale, CONSTANTS.DEFAULT_LOCALE, mode, now);
    fmt = fmt.replace(/(?:\\[a-zA-Z])+/g, (m) => L.translateTimeString(m.split('\\').join(''), locale, CONSTANTS.DEFAULT_LOCALE, mode, now).replace(/[a-zA-Z]/g, '\\$&'));
    try {
      return (this as unknown as typeof CarbonStatics).createFromIsoFormat.call(this, fmt, translatedTime, timezone, locale) as R | null;
    } catch (e) {
      if (e instanceof InvalidFormatError && translatedTime !== time && e.message.includes(`'${translatedTime}'`)) {
        throw new InvalidFormatError(e.message.split(`'${translatedTime}'`).join(`'${time}'`), { cause: e });
      }
      throw e;
    }
  }

  /** parse() with localized words (translated to English first, like Carbon). */
  static parseFromLocale<R extends CarbonBase>(this: Static<R>, time: string, locale: string | null = null, timezone: TimeZoneInput | null = null): R {
    let text = L.translateTimeString(time, locale, CONSTANTS.DEFAULT_LOCALE, CONSTANTS.TRANSLATE_ALL, () => registryNow() as CarbonBase);
    const month = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*';
    text = text.replace(new RegExp(`(?<=\\d) (?:of|de) (?=${month}\\b)|\\b(${month}) (?:of|de) (?=\\d{4}\\b)`, 'gi'), (_m, g1: string | undefined) => (g1 ? `${g1} ` : ' '));
    return (this as unknown as typeof CarbonStatics).rawParse.call(this, text.split("'").join(''), timezone) as R;
  }

  // --- constants ----------------------------------------------------------------------------
  static readonly CONSTANTS = CONSTANTS;
}

function registryNow(): unknown {
  return (FactoryImmutable.getInstance().getClassName() as { now(): unknown }).now();
}

function tzOfMock(): CarbonTimeZone | null {
  const testNow = FactoryImmutable.getInstance().getTestNow();
  if (testNow instanceof CarbonBase) return testNow._tz;
  return null;
}

// Attach Carbon's class constants (SUNDAY, ATOM, …) as static properties.
for (const [key, value] of Object.entries(CONSTANTS)) {
  Object.defineProperty(CarbonStatics, key, { value, enumerable: true });
}

export type { LastErrors, Zdt };
export { constructFrom };
