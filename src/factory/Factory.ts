/**
 * Factory / FactoryImmutable (spec §3.6, Carbon 3.16.1 Factory.php / FactoryImmutable.php,
 * TECHNICAL-DECISIONS D-09).
 *
 * A factory owns settings, a test clock, weekend days and the target class. Static Carbon
 * methods delegate to the *active* factory: the one currently executing a creation call
 * (Carbon's "current clock"), else the module default (`FactoryImmutable.getDefaultInstance()`).
 *
 * PHP routes creation methods through `Factory::__call`; here they are real methods that run the
 * class's static method with this factory active, inject the factory timezone setting into the
 * method's timezone parameter, then apply the remaining settings to the result.
 */
import { macroHooks } from '../macros/core.js';
import { registry } from '../carbon/registry.js';
import type { MacroFunction, Settings } from '../context/settings.js';
import { CONSTANTS } from '../core/units/index.js';
import type { TimeZoneInput } from '../timezone/CarbonTimeZone.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DateClass = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DateLike = any;
export type TestNowInput = DateLike | ((now: DateLike) => DateLike) | string | null | undefined;

/** Index of the timezone parameter of each creation method (from the Reflection dump). */
const TZ_PARAM_INDEX: Record<string, number> = {
  now: 0, today: 0, tomorrow: 0, yesterday: 0,
  parse: 1, rawParse: 1, parseFromLocale: 2,
  create: 6, createSafe: 6, createStrict: 6,
  createFromDate: 3, createMidnightDate: 3, createFromTime: 3, createFromTimeString: 1,
  createFromFormat: 2, rawCreateFromFormat: 2, createFromIsoFormat: 2,
  createFromLocaleFormat: 3, createFromLocaleIsoFormat: 3,
  createFromTimestamp: 1, createFromTimestampMs: 1,
};

export class Factory {
  protected _className: DateClass | null;
  protected _settings: Settings;
  protected _testNow: TestNowInput = null;
  protected _weekendDays: number[] = [CONSTANTS.SATURDAY, CONSTANTS.SUNDAY];
  protected _translator: unknown = null;

  constructor(settings: Settings = {}, className: DateClass | null = null) {
    this._settings = { ...settings };
    this._className = className;
  }

  /** Class created by this factory (Factory → Carbon; FactoryImmutable → CarbonImmutable). */
  getClassName(): DateClass {
    return this._className ?? registry.Carbon;
  }

  setClassName(className: DateClass): this {
    this._className = className;
    return this;
  }

  className(): DateClass;
  className(className: DateClass): this;
  className(className?: DateClass): DateClass | this {
    return className === undefined ? this.getClassName() : this.setClassName(className);
  }

  getSettings(): Settings {
    return this._settings;
  }

  setSettings(settings: Settings): this {
    this._settings = { ...settings };
    return this;
  }

  settings(): Settings;
  settings(settings: Settings): this;
  settings(settings?: Settings): Settings | this {
    return settings === undefined ? this.getSettings() : this.setSettings(settings);
  }

  mergeSettings(settings: Settings): this {
    this._settings = { ...this._settings, ...settings };
    return this;
  }

  // --- options (Factory instance methods are NOT deprecated in Carbon 3.16.1) -------------

  setHumanDiffOptions(humanDiffOptions: number): void {
    this.mergeSettings({ humanDiffOptions });
  }

  enableHumanDiffOption(humanDiffOption: number): void {
    this.setHumanDiffOptions(this.getHumanDiffOptions() | humanDiffOption);
  }

  disableHumanDiffOption(humanDiffOption: number): void {
    this.setHumanDiffOptions(this.getHumanDiffOptions() & ~humanDiffOption);
  }

  getHumanDiffOptions(): number {
    return Number(this._settings.humanDiffOptions ?? 0);
  }

  resetToStringFormat(): void {
    this.setToStringFormat(null);
  }

  setToStringFormat(format: Settings['toStringFormat']): void {
    this.mergeSettings({ toStringFormat: format ?? null });
  }

  serializeUsing(format: Settings['toJsonFormat']): void {
    this.mergeSettings({ toJsonFormat: format ?? null });
  }

  useStrictMode(strictModeEnabled = true): void {
    this.mergeSettings({ strictMode: strictModeEnabled });
  }

  isStrictModeEnabled(): boolean {
    return this._settings.strictMode ?? true;
  }

  useMonthsOverflow(monthsOverflow = true): void {
    this.mergeSettings({ monthOverflow: monthsOverflow });
  }

  resetMonthsOverflow(): void {
    this.useMonthsOverflow();
  }

  shouldOverflowMonths(): boolean {
    return this._settings.monthOverflow ?? true;
  }

  useYearsOverflow(yearsOverflow = true): void {
    this.mergeSettings({ yearOverflow: yearsOverflow });
  }

  resetYearsOverflow(): void {
    this.useYearsOverflow();
  }

  shouldOverflowYears(): boolean {
    return this._settings.yearOverflow ?? true;
  }

  getWeekendDays(): number[] {
    return [...this._weekendDays];
  }

  setWeekendDays(days: number[]): void {
    this._weekendDays = [...days];
  }

  // --- macros ---------------------------------------------------------------------------------

  macro(name: string, macro: MacroFunction | null): void {
    if (macro !== null) macroHooks.installDateMacro?.(name);
    const macros = { ...(this._settings.macros ?? {}) };
    macros[name] = macro;
    this.mergeSettings({ macros });
  }

  resetMacros(): void {
    this.mergeSettings({ macros: null, genericMacros: null });
  }

  /** Carbon Factory::__call → the class's static mixin() (which registers on the default factory). */
  mixin(mixin: object): void {
    this._call('mixin', [mixin]);
  }

  /** Generic macros run in descending priority order (Carbon krsort), then registration order. */
  genericMacro(macro: MacroFunction, priority = 0): void {
    const generic: Record<number, MacroFunction[]> = { ...((this._settings.genericMacros as Record<number, MacroFunction[]> | null) ?? {}) };
    generic[priority] = [...(generic[priority] ?? []), macro];
    this.mergeSettings({ genericMacros: generic });
  }

  hasMacro(name: string): boolean {
    return this._settings.macros?.[name] != null;
  }

  getMacro(name: string): MacroFunction | null {
    return this._settings.macros?.[name] ?? null;
  }

  // --- translator (full implementation in Milestone 4) ---------------------------------------

  setTranslator(translator: unknown): void {
    this._translator = translator;
  }

  getTranslator(): unknown {
    return this._translator;
  }

  // --- test clock -----------------------------------------------------------------------------

  setTestNow(testNow: TestNowInput = null): void {
    this._testNow = typeof testNow === 'function' || testNow == null ? testNow ?? null : this.make(testNow);
  }

  /** Carbon getTestNow(): falls back to the default factory's test now. */
  getTestNow(): TestNowInput {
    if (this._testNow == null) {
      const def = FactoryImmutable.getDefaultInstance();
      if (def !== this) return def.getTestNow();
    }
    return this._testNow ?? null;
  }

  hasTestNow(): boolean {
    return this.getTestNow() != null;
  }

  /** Runs `callback` with a temporary test now; restores the previous one even on throw. */
  withTestNow<R>(testNow: TestNowInput, callback: () => R): R {
    const previous = this._testNow;
    this.setTestNow(testNow);
    let isAsync = false;
    try {
      const result = callback();
      if (result instanceof Promise) {
        isAsync = true;
        return result.finally(() => {
          this._testNow = previous;
        }) as R;
      }
      return result;
    } finally {
      if (!isAsync) this._testNow = previous;
    }
  }

  /** Returns a copy of this factory with the timezone setting replaced. */
  withTimeZone(timezone: TimeZoneInput | null): this {
    const copy = Object.create(Object.getPrototypeOf(this)) as this;
    Object.assign(copy, this);
    copy._settings = { ...this._settings, timezone };
    return copy;
  }

  // --- creation -------------------------------------------------------------------------------

  /** Executes a static creation method of the target class with this factory active. */
  protected _create(name: string, args: unknown[]): DateLike {
    const settings: Settings = { ...this._settings };
    const cls = this.getClassName();
    const index = TZ_PARAM_INDEX[name];
    if (settings.timezone != null) {
      if (args[0] != null && ['instance', 'make', 'create', 'parse'].includes(name) && typeof args[0] === 'object' && !(typeof args[0] === 'string')) {
        settings.innerTimezone = settings.timezone;
      }
      if (index !== undefined) {
        if (args[index] == null) {
          while (args.length < index) args.push(undefined);
          args[index] = settings.timezone;
        }
        delete settings.timezone;
      }
    }
    const result = FactoryImmutable._withCurrentClock(this, () => cls[name](...args));
    if (this._translator !== null) settings.translator = this._translator;
    const hasSettings = Object.keys(settings).some((k) => (settings as Record<string, unknown>)[k] !== undefined);
    return result !== null && typeof result === 'object' && typeof result.settings === 'function' && hasSettings
      ? result.settings(settings)
      : result;
  }

  now(timezone?: TimeZoneInput | null): DateLike { return this._create('now', [timezone]); }
  today(timezone?: TimeZoneInput | null): DateLike { return this._create('today', [timezone]); }
  tomorrow(timezone?: TimeZoneInput | null): DateLike { return this._create('tomorrow', [timezone]); }
  yesterday(timezone?: TimeZoneInput | null): DateLike { return this._create('yesterday', [timezone]); }
  parse(time?: unknown, timezone?: TimeZoneInput | null): DateLike { return this._create('parse', [time, timezone]); }
  rawParse(time?: unknown, timezone?: TimeZoneInput | null): DateLike { return this._create('rawParse', [time, timezone]); }
  make(value: unknown): DateLike { return this._create('make', [value]); }
  instance(date: unknown): DateLike { return this._create('instance', [date]); }
  create(...args: unknown[]): DateLike { return this._create('create', args); }
  createSafe(...args: unknown[]): DateLike { return this._create('createSafe', args); }
  createStrict(...args: unknown[]): DateLike { return this._create('createStrict', args); }
  createFromDate(...args: unknown[]): DateLike { return this._create('createFromDate', args); }
  createMidnightDate(...args: unknown[]): DateLike { return this._create('createMidnightDate', args); }
  createFromTime(...args: unknown[]): DateLike { return this._create('createFromTime', args); }
  createFromTimeString(...args: unknown[]): DateLike { return this._create('createFromTimeString', args); }
  createFromFormat(...args: unknown[]): DateLike { return this._create('createFromFormat', args); }
  rawCreateFromFormat(...args: unknown[]): DateLike { return this._create('rawCreateFromFormat', args); }
  createFromTimestamp(...args: unknown[]): DateLike { return this._create('createFromTimestamp', args); }
  createFromTimestampMs(...args: unknown[]): DateLike { return this._create('createFromTimestampMs', args); }
  createFromTimestampUTC(...args: unknown[]): DateLike { return this._create('createFromTimestampUTC', args); }
  createFromTimestampMsUTC(...args: unknown[]): DateLike { return this._create('createFromTimestampMsUTC', args); }
  canBeCreatedFromFormat(...args: unknown[]): boolean { return this._create('canBeCreatedFromFormat', args) as boolean; }
  createFromIsoFormat(...args: unknown[]): DateLike { return this._create('createFromIsoFormat', args); }
  createFromLocaleFormat(...args: unknown[]): DateLike { return this._create('createFromLocaleFormat', args); }
  createFromLocaleIsoFormat(...args: unknown[]): DateLike { return this._create('createFromLocaleIsoFormat', args); }
  parseFromLocale(...args: unknown[]): DateLike { return this._create('parseFromLocale', args); }

  /** Carbon Factory::__call for non-creating statics: run the class static with this factory active. */
  protected _call<T = unknown>(name: string, args: unknown[]): T {
    const cls = this.getClassName();
    return FactoryImmutable._withCurrentClock(this, () => cls[name](...args)) as T;
  }

  // localization statics (Traits/Localization.php) — read this factory's translator
  getLocale(): string { return this._call('getLocale', []); }
  setLocale(locale: string): void { this._call('setLocale', [locale]); }
  getFallbackLocale(): string | null { return this._call('getFallbackLocale', []); }
  setFallbackLocale(locale: string): void { this._call('setFallbackLocale', [locale]); }
  executeWithLocale<T>(locale: string, fn: (newLocale: string | false, translator: unknown) => T): T { return this._call('executeWithLocale', [locale, fn]); }
  getAvailableLocales(): string[] { return this._call('getAvailableLocales', []); }
  getAvailableLocalesInfo(): Record<string, unknown> { return this._call('getAvailableLocalesInfo', []); }
  localeHasShortUnits(locale: string): boolean { return this._call('localeHasShortUnits', [locale]); }
  localeHasDiffSyntax(locale: string): boolean { return this._call('localeHasDiffSyntax', [locale]); }
  localeHasDiffOneDayWords(locale: string): boolean { return this._call('localeHasDiffOneDayWords', [locale]); }
  localeHasDiffTwoDayWords(locale: string): boolean { return this._call('localeHasDiffTwoDayWords', [locale]); }
  localeHasPeriodSyntax(locale: string): boolean { return this._call('localeHasPeriodSyntax', [locale]); }
  translateWith(...args: unknown[]): string { return this._call('translateWith', args); }
  getTranslationMessageWith(...args: unknown[]): unknown { return this._call('getTranslationMessageWith', args); }
  translateTimeString(...args: unknown[]): string { return this._call('translateTimeString', args); }
  getIsoUnits(): Record<string, unknown> { return this._call('getIsoUnits', []); }
  getFormatsToIsoReplacements(): Record<string, unknown> { return this._call('getFormatsToIsoReplacements', []); }

  // other class statics reachable through Carbon's Factory::__call
  getDays(): string[] { return this._call('getDays', []); }
  getLastErrors(): unknown { return this._call('getLastErrors', []); }
  getMidDayAt(): number { return this._call('getMidDayAt', []); }
  hasFormat(date: string, format: string): boolean { return this._call('hasFormat', [date, format]); }
  hasFormatWithModifiers(date: string | null, format: string): boolean { return this._call('hasFormatWithModifiers', [date, format]); }
  hasRelativeKeywords(time: string | null): boolean { return this._call('hasRelativeKeywords', [time]); }
  isImmutable(): boolean { return this._call('isImmutable', []); }
  isMutable(): boolean { return this._call('isMutable', []); }
  isModifiableUnit(unit: string): boolean { return this._call('isModifiableUnit', [unit]); }
  pluralUnit(unit: string): string { return this._call('pluralUnit', [unit]); }
  singularUnit(unit: string): string { return this._call('singularUnit', [unit]); }
  sleep(seconds: number): void { this._call('sleep', [seconds]); }
}

export class FactoryImmutable extends Factory {
  static #defaultInstance: FactoryImmutable | null = null;
  static #currentClock: Factory | null = null;

  constructor(settings: Settings = {}, className: DateClass | null = null) {
    super(settings, className);
  }

  override getClassName(): DateClass {
    return this._className ?? registry.CarbonImmutable;
  }

  /** The module-level default factory (Carbon: FactoryImmutable::getDefaultInstance()). */
  static getDefaultInstance(): FactoryImmutable {
    FactoryImmutable.#defaultInstance ??= new FactoryImmutable();
    return FactoryImmutable.#defaultInstance;
  }

  /** The active factory: the one running a creation call, else the default instance. */
  static getInstance(): Factory {
    return FactoryImmutable.#currentClock ?? FactoryImmutable.getDefaultInstance();
  }

  static getCurrentClock(): Factory | null {
    return FactoryImmutable.#currentClock;
  }

  static setCurrentClock(clock: Factory | null): void {
    FactoryImmutable.#currentClock = clock;
  }

  /** @internal Runs fn with `factory` as the active factory (restored in finally). */
  static _withCurrentClock<R>(factory: Factory, fn: () => R): R {
    const previous = FactoryImmutable.#currentClock;
    FactoryImmutable.#currentClock = factory;
    try {
      return fn();
    } finally {
      FactoryImmutable.#currentClock = previous;
    }
  }

  /** TS extension: replaces the default factory (useful for test isolation). */
  static setDefaultInstance(factory: FactoryImmutable | null): void {
    FactoryImmutable.#defaultInstance = factory;
  }
}
