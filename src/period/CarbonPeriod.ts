/**
 * CarbonPeriod / CarbonPeriodImmutable (spec §3.4, §14; Carbon 3.16.1 CarbonPeriod.php).
 *
 * Iterable (`for…of`, spread) through a lazy generator, plus PHP's iterator API
 * (current/key/next/rewind/valid). CarbonPeriod mutates and returns itself; CarbonPeriodImmutable
 * returns modified copies (measured). Endless periods throw EndlessPeriodError on eager use
 * (toArray/count/last), as Carbon throws EndLessPeriodException (D-16).
 *
 * Deprecated public properties ($start, $end, …) are not provided (D-23): use the getters.
 */
import { pinClassName } from '../core/classNames.js';
import { CarbonBase } from '../carbon/CarbonBase.js';
import { assertMacroName, bindMacroContext, installShim, mixinMacros, type MacroFunction } from '../macros/core.js';
import { registry } from '../carbon/registry.js';
import { currentClock } from '../context/clock.js';
import { CarbonInterval, type IntervalStepFn } from '../interval/CarbonInterval.js';
import {
  EndlessPeriodError, InvalidCastError, InvalidIntervalError, InvalidPeriodDateError, InvalidPeriodParameterError,
  NotACarbonClassError, NotAPeriodError, UnknownGetterError, UnknownMethodError, UnreachableError,
} from '../errors/index.js';
import { Month, OverflowMode, Unit, WeekDay } from '../enums/index.js';
import { CarbonTimeZone, type TimeZoneInput } from '../timezone/CarbonTimeZone.js';
import type { LocalSettings, Settings } from '../context/settings.js';
import { EMPTY_LOCAL } from '../context/settings.js';
import { isDateObject } from '../parsing/construct.js';

type DateClass = { make(v: unknown, tz?: unknown): CarbonBase | null; parse(v: unknown, tz?: unknown): CarbonBase; now(tz?: unknown): CarbonBase; isMutable(): boolean; prototype: CarbonBase; new (...a: never[]): CarbonBase };

/** Return value of a filter that stops the iteration (Carbon CarbonPeriod::END_ITERATION). */
export const END_ITERATION: unique symbol = Symbol('CarbonPeriod.END_ITERATION');
const RECURRENCES_FILTER: unique symbol = Symbol('CarbonPeriod.RECURRENCES_FILTER');
const END_DATE_FILTER: unique symbol = Symbol('CarbonPeriod.END_DATE_FILTER');

export type PeriodFilter = (date: CarbonBase, key: number, period: CarbonPeriod) => boolean | typeof END_ITERATION | unknown;
type FilterRef = PeriodFilter | typeof RECURRENCES_FILTER | typeof END_DATE_FILTER;
type FilterTuple = [FilterRef, string | null];

const macros: Record<string, MacroFunction | null> = {};

const isInfiniteNumber = (n: unknown) => n === Infinity;

export class CarbonPeriod implements Iterable<CarbonBase> {
  static readonly RECURRENCES_FILTER = RECURRENCES_FILTER;
  static readonly END_DATE_FILTER = END_DATE_FILTER;
  static readonly END_ITERATION = END_ITERATION;
  static readonly EXCLUDE_START_DATE = 1;
  static readonly EXCLUDE_END_DATE = 8;
  static readonly IMMUTABLE = 4;
  static readonly NEXT_MAX_ATTEMPTS = 1000;
  static readonly END_MAX_ATTEMPTS = 10000;
  /** TS extension (D-16): guard for eager operations on very long finite periods. */
  static maxIterations = 1_000_000;

  /** @internal */ _dateClass: DateClass;
  /** @internal */ _interval: CarbonInterval | null = null;
  /** @internal */ _constructed = false;
  /** @internal */ _isDefaultInterval = false;
  /** @internal */ _filters: FilterTuple[] = [];
  /** @internal */ _start: CarbonBase | null = null;
  /** @internal */ _end: CarbonBase | null = null;
  /** @internal */ _recurrences: number | null = null;
  /** @internal */ _options: number | null = null;
  /** @internal */ _key = 0;
  /** @internal */ _current: CarbonBase | null = null;
  /** @internal */ _timezone: CarbonTimeZone | null = null;
  /** @internal */ _validation: boolean | typeof END_ITERATION | null = null;
  /** @internal */ _tzSetting: TimeZoneInput | null = null;
  /** @internal Carbon LocalFactory: the factory active when this object was created. */
  _clock: unknown = currentClock();
  /** @internal */ _local: LocalSettings = EMPTY_LOCAL;

  protected static _defaultDateClass(): DateClass {
    return registry.Carbon as DateClass;
  }

  constructor(...input: unknown[]) {
    let args = input;
    const ctor = this.constructor as typeof CarbonPeriod;
    this._dateClass = ctor._defaultDateClass();
    const raw = args.length === 1 && args[0] !== null && typeof args[0] === 'object' && 'raw' in (args[0] as object) && Array.isArray((args[0] as { raw: unknown }).raw)
      ? (args[0] as { raw: unknown[]; isDefaultInterval?: boolean; dateClass?: DateClass })
      : null;
    if (raw) {
      this._isDefaultInterval = raw.isDefaultInterval ?? false;
      if (raw.dateClass) this._dateClass = raw.dateClass;
      args = raw.raw;
    }
    if (args.length && ctor._isIso8601(args[0])) {
      args = [...ctor._parseIso8601(args[0] as string, this._dateClass), ...args.slice(1)];
    }
    if (args.length === 1 && args[0] instanceof CarbonPeriod) {
      const p = args[0];
      args = [p.getStartDate(), p.getEndDate() ?? p.getRecurrences(), p.getDateInterval(), p.getOptions()];
    }
    if (!this._dateClass.isMutable()) this._options = CarbonPeriod.IMMUTABLE;
    let optionsSet = false;
    const original: Record<string, unknown> = {};
    let sorted: Record<string, unknown> = {};
    for (const argument of args) {
      let parsedDate: CarbonBase | null = null;
      let parsedInterval: CarbonInterval | null = null;
      if (argument instanceof CarbonTimeZone) {
        sorted = this._configureTimezone(argument, sorted, original);
      } else if (
        !('interval' in sorted) &&
        ((typeof argument === 'string' && /^(-?\d(\d(?![/-])|[^\d/-]([/-])?)*|P[T\d].*|(?:[ \t]*\d+(?:\.\d+)?[ \t]*[a-z]+)+)$/i.test(argument)) ||
          argument instanceof CarbonInterval || typeof argument === 'function' || argument instanceof Unit) &&
        (parsedInterval = makeInterval(argument)) !== null
      ) {
        sorted.interval = parsedInterval;
      } else if (!('start' in sorted) && (parsedDate = this._makeDateTime(argument)) !== null) {
        sorted.start = parsedDate;
        original.start = argument;
      } else if (!('end' in sorted) && (parsedDate ??= this._makeDateTime(argument)) !== null) {
        sorted.end = parsedDate;
        original.end = argument;
      } else if (!('recurrences' in sorted) && !('end' in sorted) && typeof argument === 'number' && argument >= 0) {
        sorted.recurrences = argument;
      } else if (!optionsSet && ((typeof argument === 'number' && Number.isInteger(argument)) || argument === null || argument === undefined)) {
        optionsSet = true;
        sorted.options = (this._options ?? 0) | Number(argument ?? 0);
      } else {
        const tz = makeTimezone(argument);
        if (tz) sorted = this._configureTimezone(tz, sorted, original);
        else throw new InvalidPeriodParameterError('Invalid constructor parameters.');
      }
    }
    this._setFromAssociative(sorted);
    if (this._start === null) this.setStartDate(this._dateClass.now());
    if (this._interval === null) {
      this.setDateInterval(CarbonInterval.day());
      this._isDefaultInterval = true;
    }
    if (this._options === null) this.setOptions(0);
    this._constructed = true;
  }

  // --- static factories -------------------------------------------------------------------------

  static create<P extends CarbonPeriod>(this: new (...a: unknown[]) => P, ...params: unknown[]): P {
    return new this(...params);
  }

  static createFromArray<P extends CarbonPeriod>(this: new (...a: unknown[]) => P, params: unknown[]): P {
    return new this(...params);
  }

  static make<P extends CarbonPeriod>(this: (new (...a: unknown[]) => P) & typeof CarbonPeriod, value: unknown): P {
    try {
      return this.instance(value) as P;
    } catch (e) {
      if (!(e instanceof NotAPeriodError)) throw e;
      return new this(value);
    }
  }

  static instance<P extends CarbonPeriod>(this: new (...a: unknown[]) => P, period: unknown): P {
    if (period instanceof this) return (period as P).copy() as P;
    if (period instanceof CarbonPeriod) return new this(period.getStartDate(), period.getEndDate() ?? period.getRecurrences(), period.getDateInterval(), period.getOptions());
    throw new NotAPeriodError(`Argument 1 passed to CarbonPeriod::instance() must be an instance of DatePeriod or CarbonPeriod, ${typeof period} given.`);
  }

  static createFromIso<P extends CarbonPeriod>(this: (new (...a: unknown[]) => P) & typeof CarbonPeriod, iso: string, options: number | null = null): P {
    const params = this._parseIso8601(iso, this._defaultDateClass());
    const instance = new this(...params);
    instance._options = (instance instanceof CarbonPeriodImmutable ? CarbonPeriod.IMMUTABLE : 0) | (options ?? 0);
    instance._handleChangedParameters();
    return instance;
  }

  static createFromISO8601String<P extends CarbonPeriod>(this: (new (...a: unknown[]) => P) & typeof CarbonPeriod, iso: string, options: number | null = null): P {
    return (this as unknown as typeof CarbonPeriod).createFromIso.call(this, iso, options) as P;
  }

  static monthly<P extends CarbonPeriod>(this: new (...a: unknown[]) => P, start: unknown = null, end: unknown = null, recurrences: number | null = null, anchorDay: number | null = null, mode: OverflowMode = OverflowMode.AnchorDay, options: number | null = null): P {
    const [s, e] = cycleStartEnd(start, end, recurrences, anchorDay, mode);
    return new this(s, monthInterval(s, anchorDay, mode), e ?? recurrences).setOptions(options ?? CarbonPeriod.IMMUTABLE) as P;
  }

  static quarterly<P extends CarbonPeriod>(this: new (...a: unknown[]) => P, start: unknown = null, end: unknown = null, recurrences: number | null = null, anchorDay: number | null = null, mode: OverflowMode = OverflowMode.AnchorDay, options: number | null = null): P {
    const [s, e] = cycleStartEnd(start, end, recurrences, anchorDay, mode);
    const interval = monthInterval(s, anchorDay, mode);
    const step: IntervalStepFn = (date, negated) => {
      let d = date;
      for (let i = 0; i < 3; i++) d = negated ? d.sub(interval) : d.add(interval);
      return d;
    };
    return new this(s, step, e ?? recurrences).setOptions(options ?? CarbonPeriod.IMMUTABLE) as P;
  }

  static yearly<P extends CarbonPeriod>(this: new (...a: unknown[]) => P, start: unknown = null, end: unknown = null, recurrences: number | null = null, anchorDay: number | null = null, mode: OverflowMode = OverflowMode.AnchorDay, options: number | null = null): P {
    const [s, e] = cycleStartEnd(start, end, recurrences, anchorDay, mode);
    const interval = mode === OverflowMode.AnchorDay ? CarbonInterval.yearWithAnchorDay(anchorDay ?? s._z.day) : mode === OverflowMode.NoOverflow ? CarbonInterval.yearNoOverflow() : CarbonInterval.year();
    return new this(s, interval, e ?? recurrences).setOptions(options ?? CarbonPeriod.IMMUTABLE) as P;
  }

  /** @internal */
  static _isIso8601(value: unknown): boolean {
    if (typeof value !== 'string') return false;
    const part = '[a-z]+(?:[_-][a-z]+)*';
    const m = new RegExp(`\\b${part}/${part}\\b|(/)`, 'i').exec(value);
    return m?.[1] !== undefined;
  }

  /** @internal */
  static _parseIso8601(iso: string, dateClass: DateClass): unknown[] {
    const result: unknown[] = [];
    let interval: string | null = null;
    let start: string | null = null;
    let end: string | null = null;
    iso.split('/').forEach((part, key) => {
      let parsed: unknown;
      const r = /^R(\d*|INF)$/.exec(part);
      if (key === 0 && r) {
        parsed = (r[1] as string).length ? (r[1] !== 'INF' ? Number(r[1]) : Infinity) : null;
      } else if (interval === null && (parsed = makeInterval(part)) !== null) {
        interval = part;
      } else if (start === null && (parsed = safeMake(dateClass, part)) !== null) {
        start = part;
      } else if (end === null && (parsed = safeMake(dateClass, addMissingParts(start ?? '', part))) !== null) {
        end = part;
      } else {
        throw new InvalidPeriodParameterError(`Invalid ISO 8601 specification: ${iso}.`);
      }
      result.push(parsed);
    });
    return result;
  }

  // --- macros (per-class registry shared with CarbonPeriodImmutable, like Carbon's static $macros) --------

  static macro(name: string, macro: MacroFunction | null): void {
    if (macro !== null) installPeriodMacro(name);
    macros[name] = macro;
  }
  static hasMacro(name: string): boolean { return macros[name] != null; }
  static getMacro(name: string): MacroFunction | null { return macros[name] ?? null; }
  static resetMacros(): void { for (const k of Object.keys(macros)) delete macros[k]; }
  /** Registers the callables returned by each method of `mixin` (Carbon Mixin::mixin). */
  static mixin(mixin: object): void {
    for (const [name, macro] of mixinMacros(mixin)) CarbonPeriod.macro(name, macro);
  }
  /** Static macro call (Carbon __callStatic): the macro runs on a new default period. */
  static callMacro<P extends CarbonPeriod>(this: new (...a: unknown[]) => P, name: string, ...args: unknown[]): unknown {
    const period = new this();
    const m = macros[name];
    if (!m) throw new UnknownMethodError(`Method ${name} does not exist.`);
    return bindMacroContext(null, () => m.apply(period, args));
  }
  /** Calls a registered macro on this period (Carbon __call → callMacro). */
  callMacro(name: string, ...args: unknown[]): unknown {
    const m = macros[name];
    if (!m) throw new UnknownMethodError(`Method ${name} does not exist.`);
    return bindMacroContext(this, () => m.apply(this, args));
  }

  // --- copy / mutability hook ----------------------------------------------------------------------

  copy(): this {
    const c = Object.create(Object.getPrototypeOf(this)) as this;
    Object.assign(c, this);
    c._filters = [...this._filters];
    c._interval = this._interval ? this._interval.copy() : null;
    return c;
  }

  clone(): this { return this.copy(); }

  /** @internal CarbonPeriod mutates itself; CarbonPeriodImmutable overrides to copy. */
  protected _copyIfImmutable(): this {
    return this;
  }

  // --- getters ------------------------------------------------------------------------------------

  get(name: string): unknown {
    switch (name.replace(/[A-Z]/g, (c) => `_${c}`).toLowerCase()) {
      case 'start': case 'start_date': return this.getStartDate();
      case 'end': case 'end_date': return this.getEndDate();
      case 'interval': case 'date_interval': return this.getDateInterval();
      case 'recurrences': return this.getRecurrences();
      case 'include_start_date': return this.isStartIncluded();
      case 'include_end_date': return this.isEndIncluded();
      case 'current': return this.current();
      case 'locale': return (this as unknown as { locale(): string }).locale();
      case 'tzname': case 'tz_name':
        return this._tzSetting === null ? null : (CarbonTimeZone.instance(this._tzSetting) as CarbonTimeZone).getName();
      default: throw new UnknownGetterError(`Unknown getter '${name}'`);
    }
  }

  getDateClass(): DateClass { return this._dateClass; }

  setDateClass(dateClass: DateClass): this {
    if (typeof dateClass?.make !== 'function' || !(dateClass.prototype instanceof CarbonBase)) {
      throw new NotACarbonClassError('Given class does not implement CarbonInterface');
    }
    const self = this._copyIfImmutable();
    self._dateClass = dateClass;
    self._options = dateClass.isMutable() ? (self._options ?? 0) & ~CarbonPeriod.IMMUTABLE : (self._options ?? 0) | CarbonPeriod.IMMUTABLE;
    return self;
  }

  getDateInterval(): CarbonInterval { return (this._interval as CarbonInterval).copy(); }

  getStartDate(rounding: 'round' | 'floor' | 'ceil' | null = null): CarbonBase {
    const date = (this._start as CarbonBase).avoidMutation();
    return rounding ? roundWithInterval(date, this.getDateInterval(), rounding) : date;
  }

  getEndDate(rounding: 'round' | 'floor' | 'ceil' | null = null): CarbonBase | null {
    if (!this._end) return null;
    const date = this._end.avoidMutation();
    return rounding ? roundWithInterval(date, this.getDateInterval(), rounding) : date;
  }

  getRecurrences(): number | null { return this._recurrences; }
  getOptions(): number { return this._options ?? 0; }
  isStartExcluded(): boolean { return (this.getOptions() & CarbonPeriod.EXCLUDE_START_DATE) !== 0; }
  isEndExcluded(): boolean { return (this.getOptions() & CarbonPeriod.EXCLUDE_END_DATE) !== 0; }
  isStartIncluded(): boolean { return !this.isStartExcluded(); }
  isEndIncluded(): boolean { return !this.isEndExcluded(); }

  getIncludedStartDate(): CarbonBase {
    const start = this.getStartDate();
    return this.isStartExcluded() ? start.add(this.getDateInterval()) : start;
  }

  getIncludedEndDate(): CarbonBase {
    const end = this.getEndDate();
    if (!end) return this.calculateEnd();
    return this.isEndExcluded() ? end.sub(this.getDateInterval()) : end;
  }

  getFilters(): FilterTuple[] { return [...this._filters]; }

  // --- setters (mutate CarbonPeriod, copy CarbonPeriodImmutable) ------------------------------------

  setDateInterval(interval: unknown, unit: Unit | string | null = null): this {
    const iv = makeCarbonInterval(interval instanceof Unit ? `1 ${interval.value}` : interval, unit instanceof Unit ? unit.value : unit);
    if (!iv) throw new InvalidIntervalError('Invalid interval.');
    if (iv.spec() === 'PT0S' && !iv.f && !iv.getStep()) throw new InvalidIntervalError('Empty interval is not accepted.');
    const self = this._copyIfImmutable();
    self._interval = iv;
    self._isDefaultInterval = false;
    self._handleChangedParameters();
    return self;
  }

  resetDateInterval(): this {
    const self = this._copyIfImmutable();
    const r = self.setDateInterval(CarbonInterval.day());
    r._isDefaultInterval = true;
    return r;
  }

  invertDateInterval(): this {
    return this.setDateInterval((this._interval as CarbonInterval).copy().invert());
  }

  setDates(start: unknown, end: unknown): this {
    return this.setStartDate(start).setEndDate(end);
  }

  setOptions(options: number | null): this {
    const self = this._copyIfImmutable();
    self._options = options ?? 0;
    self._handleChangedParameters();
    return self;
  }

  toggleOptions(options: number, state: boolean | null = null): this {
    const self = this._copyIfImmutable();
    const current = this.getOptions();
    const on = state ?? (current & options) !== options;
    return self.setOptions(on ? current | options : current & ~options);
  }

  excludeStartDate(state = true): this { return this.toggleOptions(CarbonPeriod.EXCLUDE_START_DATE, state); }
  excludeEndDate(state = true): this { return this.toggleOptions(CarbonPeriod.EXCLUDE_END_DATE, state); }
  includeStartDate(state = true): this { return this.excludeStartDate(!state); }
  includeEndDate(state = true): this { return this.excludeEndDate(!state); }

  addFilter(callback: PeriodFilter | string, name: string | null = null): this {
    const self = this._copyIfImmutable();
    self._filters = [...self._filters, self._createFilterTuple(callback, name)];
    self._handleChangedParameters();
    return self;
  }

  prependFilter(callback: PeriodFilter | string, name: string | null = null): this {
    const self = this._copyIfImmutable();
    self._filters = [self._createFilterTuple(callback, name), ...self._filters];
    self._handleChangedParameters();
    return self;
  }

  removeFilter(filter: FilterRef | string): this {
    const self = this._copyIfImmutable();
    const key = typeof filter === 'string' ? 1 : 0;
    self._filters = this._filters.filter((t) => t[key] !== filter);
    self._updateInternalState();
    self._handleChangedParameters();
    return self;
  }

  hasFilter(filter: FilterRef | string): boolean {
    const key = typeof filter === 'string' ? 1 : 0;
    return this._filters.some((t) => t[key] === filter);
  }

  setFilters(filters: FilterTuple[]): this {
    const self = this._copyIfImmutable();
    self._filters = [...filters];
    self._updateInternalState();
    self._handleChangedParameters();
    return self;
  }

  resetFilters(): this {
    const self = this._copyIfImmutable();
    self._filters = [];
    if (self._end !== null) self._filters.push([END_DATE_FILTER, null]);
    if (self._recurrences !== null) self._filters.push([RECURRENCES_FILTER, null]);
    self._handleChangedParameters();
    return self;
  }

  setRecurrences(recurrences: number | null): this {
    if (recurrences === null) return this.removeFilter(RECURRENCES_FILTER);
    if (recurrences < 0) throw new InvalidPeriodParameterError('Invalid number of recurrences.');
    const self = this._copyIfImmutable();
    self._recurrences = isInfiniteNumber(recurrences) ? Infinity : Math.trunc(recurrences);
    return addFilterOrHandle(self, RECURRENCES_FILTER);
  }

  setStartDate(date: unknown, inclusive: boolean | null = null): this {
    const d = this._makeOwnDate(date);
    if (!d) throw new InvalidPeriodDateError('Invalid start date.');
    let self = this._copyIfImmutable();
    self._start = d;
    if (inclusive !== null) self = self.toggleOptions(CarbonPeriod.EXCLUDE_START_DATE, !inclusive);
    return self;
  }

  setEndDate(date: unknown, inclusive: boolean | null = null): this {
    let d: CarbonBase | null = null;
    if (date !== null && date !== undefined) {
      d = this._makeOwnDate(date);
      if (!d) throw new InvalidPeriodDateError('Invalid end date.');
    }
    let self = this._copyIfImmutable();
    if (!d) return self.removeFilter(END_DATE_FILTER);
    self._end = d;
    if (self._start !== null && self._interval !== null && !self._interval.inverted && self._start._z.epochNanoseconds > d._z.epochNanoseconds) {
      self._interval = self._interval.copy();
      self._interval.inverted = 1;
    }
    if (inclusive !== null) self = self.toggleOptions(CarbonPeriod.EXCLUDE_END_DATE, !inclusive);
    return addFilterOrHandle(self, END_DATE_FILTER);
  }

  setTimezone(timezone: TimeZoneInput): this {
    let self = this._copyIfImmutable();
    self._tzSetting = timezone;
    self._timezone = CarbonTimeZone.instance(timezone);
    if (self._start) self = self.setStartDate(self._start.copy().setTimezone(timezone));
    if (self._end) self = self.setEndDate(self._end.copy().setTimezone(timezone));
    return self;
  }

  shiftTimezone(timezone: TimeZoneInput): this {
    let self = this._copyIfImmutable();
    self._tzSetting = timezone;
    self._timezone = CarbonTimeZone.instance(timezone);
    if (self._start) self = self.setStartDate(self._start.copy().shiftTimezone(timezone));
    if (self._end) self = self.setEndDate(self._end.copy().shiftTimezone(timezone));
    return self;
  }

  settings(settings: Settings): this {
    const self = this._copyIfImmutable();
    self._local = Object.freeze({ ...self._local, strictMode: settings.strictMode ?? null, locale: (Array.isArray(settings.locale) ? settings.locale[0] : settings.locale) ?? self._local.locale ?? null, toStringFormat: settings.toStringFormat ?? null });
    return self;
  }

  getSettings(): Settings {
    const out: Settings = {};
    if (this._local.strictMode != null) out.strictMode = this._local.strictMode;
    if (this._local.locale != null) out.locale = this._local.locale;
    if (this._tzSetting != null) out.timezone = this._tzSetting;
    return out;
  }

  // --- Carbon __call aliases --------------------------------------------------------------------

  start(): CarbonBase;
  start(date: unknown, inclusive?: boolean | null): this;
  start(...a: unknown[]): CarbonBase | this { return a.length === 0 ? this.getStartDate() : this.setStartDate(a[0], (a[1] as boolean | null) ?? null); }
  since(): CarbonBase;
  since(date: unknown, inclusive?: boolean | null): this;
  since(...a: unknown[]): CarbonBase | this { return a.length === 0 ? this.getStartDate() : this.setStartDate(a[0], (a[1] as boolean | null) ?? null); }
  /** TS alias of since() (spec §14). */
  from(date: unknown, inclusive: boolean | null = null): this { return this.setStartDate(date, inclusive); }
  sinceNow(inclusive: boolean | null = null): this { return this.setStartDate((registry.Carbon as DateClass).now(), inclusive); }
  end(): CarbonBase | null;
  end(date: unknown, inclusive?: boolean | null): this;
  end(...a: unknown[]): CarbonBase | null | this { return a.length === 0 ? this.getEndDate() : this.setEndDate(a[0], (a[1] as boolean | null) ?? null); }
  until(): CarbonBase | null;
  until(date: unknown, inclusive?: boolean | null): this;
  until(...a: unknown[]): CarbonBase | null | this { return a.length === 0 ? this.getEndDate() : this.setEndDate(a[0], (a[1] as boolean | null) ?? null); }
  /** TS alias of until() (spec §14). */
  to(date: unknown, inclusive: boolean | null = null): this { return this.setEndDate(date, inclusive); }
  untilNow(inclusive: boolean | null = null): this { return this.setEndDate((registry.Carbon as DateClass).now(), inclusive); }
  dates(start: unknown = null, end: unknown = null): this { return this.setDates(start, end); }
  between(start: unknown = null, end: unknown = null): this { return this.setDates(start, end); }
  recurrences(): number | null;
  recurrences(value: number | null): this;
  recurrences(...a: unknown[]): number | null | this { return a.length === 0 ? this.getRecurrences() : this.setRecurrences(a[0] as number | null); }
  times(): number | null;
  times(value: number | null): this;
  times(...a: unknown[]): number | null | this { return a.length === 0 ? this.getRecurrences() : this.setRecurrences(a[0] as number | null); }
  options(): number;
  options(value: number | null): this;
  options(...a: unknown[]): number | this { return a.length === 0 ? this.getOptions() : this.setOptions(a[0] as number | null); }
  toggle(options: number, state: boolean | null = null): this { return this.toggleOptions(options, state); }
  filter(callback: PeriodFilter | string, name: string | null = null): this { return this.addFilter(callback, name); }
  push(callback: PeriodFilter | string, name: string | null = null): this { return this.addFilter(callback, name); }
  prepend(callback: PeriodFilter | string, name: string | null = null): this { return this.prependFilter(callback, name); }
  filters(): FilterTuple[];
  filters(value: FilterTuple[]): this;
  filters(...a: unknown[]): FilterTuple[] | this { return a.length === 0 ? this.getFilters() : this.setFilters(a[0] as FilterTuple[]); }
  interval(): CarbonInterval;
  interval(value: unknown, unit?: Unit | string | null): this;
  interval(...a: unknown[]): CarbonInterval | this { return a.length === 0 ? this.getDateInterval() : this.setDateInterval(a[0], (a[1] as string | null) ?? null); }
  each(): CarbonInterval;
  each(value: unknown, unit?: Unit | string | null): this;
  each(...a: unknown[]): CarbonInterval | this { return a.length === 0 ? this.getDateInterval() : this.setDateInterval(a[0], (a[1] as string | null) ?? null); }
  every(): CarbonInterval;
  every(value: unknown, unit?: Unit | string | null): this;
  every(...a: unknown[]): CarbonInterval | this { return a.length === 0 ? this.getDateInterval() : this.setDateInterval(a[0], (a[1] as string | null) ?? null); }
  step(): CarbonInterval;
  step(value: unknown, unit?: Unit | string | null): this;
  step(...a: unknown[]): CarbonInterval | this { return a.length === 0 ? this.getDateInterval() : this.setDateInterval(a[0], (a[1] as string | null) ?? null); }
  stepBy(): CarbonInterval;
  stepBy(value: unknown, unit?: Unit | string | null): this;
  stepBy(...a: unknown[]): CarbonInterval | this { return a.length === 0 ? this.getDateInterval() : this.setDateInterval(a[0], (a[1] as string | null) ?? null); }
  invert(): this { return this.invertDateInterval(); }

  // --- iteration ----------------------------------------------------------------------------------

  /** @internal */
  _validateCurrentDate(): boolean | typeof END_ITERATION {
    if (this._current === null) this.rewind();
    return this._validation ?? (this._validation = this._checkFilters());
  }

  valid(): boolean { return this._validateCurrentDate() === true; }
  key(): number | null { return this.valid() ? this._key : null; }
  current(): CarbonBase | null { return this.valid() ? this._prepareForReturn(this._current as CarbonBase) : null; }

  next(): void {
    if (this._current === null) this.rewind();
    if (this._validation !== END_ITERATION) {
      this._key++;
      this._incrementUntilValid();
    }
  }

  rewind(): void {
    this._key = 0;
    let current = (this._dateClass.make(this._start) as CarbonBase);
    if (this._local.locale != null) current = current.settings({ locale: this._local.locale });
    const iv = this._interval as CarbonInterval;
    this._timezone = iv.h || iv.i || iv.s || iv.f ? current.getTimezone() : null;
    if (this._timezone) current = current.utc();
    this._current = current;
    this._validation = null;
    if (this.isStartExcluded() || this._validateCurrentDate() === false) this._incrementUntilValid();
  }

  skip(count = 1): boolean {
    for (let i = count; this.valid() && i > 0; i--) this.next();
    return this.valid();
  }

  /** @internal Carbon getIterator(). */
  *getIterator(): Generator<CarbonBase, void, undefined> {
    this.rewind();
    let guard = 0;
    while (this.valid()) {
      yield this.current() as CarbonBase;
      this.next();
      if (++guard > Number.MAX_SAFE_INTEGER) break;
    }
  }

  [Symbol.iterator](): Iterator<CarbonBase> {
    // iterate a snapshot so nested/concurrent iterations do not share the cursor
    return this.copy().getIterator();
  }

  isUnfilteredAndEndLess(): boolean {
    for (const [ref] of this._filters) {
      if (ref === RECURRENCES_FILTER) {
        if (this._recurrences !== null && Number.isFinite(this._recurrences)) return false;
      } else if (ref === END_DATE_FILTER) {
        if (this._end !== null && !this._end.isEndOfTime()) return false;
      } else {
        return false;
      }
    }
    return true;
  }

  toArray(): CarbonBase[] {
    if (this.isUnfilteredAndEndLess()) throw new EndlessPeriodError("Endless period can't be converted to array nor counted.");
    const out: CarbonBase[] = [];
    for (const d of this) {
      out.push(d);
      if (out.length > CarbonPeriod.maxIterations) throw new EndlessPeriodError(`Period exceeds maxIterations (${CarbonPeriod.maxIterations}).`);
    }
    return out;
  }

  count(): number { return this.toArray().length; }

  first(): CarbonBase | null {
    if (this.isUnfilteredAndEndLess()) {
      for (const d of this) return d;
      return null;
    }
    return this.toArray()[0] ?? null;
  }

  last(): CarbonBase | null {
    const arr = this.toArray();
    return arr.length ? (arr[arr.length - 1] as CarbonBase) : null;
  }

  forEach(callback: (date: CarbonBase) => void): void {
    for (const d of this) callback(d);
  }

  *map<R>(callback: (date: CarbonBase) => R): Generator<R, void, undefined> {
    for (const d of this) yield callback(d);
  }

  toJSON(): CarbonBase[] { return this.toArray(); }
  jsonSerialize(): CarbonBase[] { return this.toArray(); }

  calculateEnd(rounding: 'round' | 'floor' | 'ceil' | null = null): CarbonBase {
    const end = this.getEndDate(rounding);
    if (end) return end;
    if ((this._interval as CarbonInterval).isEmpty()) return this.getStartDate(rounding);
    let date = this._endFromRecurrences() ?? this._iterateUntilEnd();
    if (date && rounding) date = roundWithInterval(date.avoidMutation(), this.getDateInterval(), rounding);
    return date as CarbonBase;
  }

  private _endFromRecurrences(): CarbonBase | null {
    if (this._recurrences === null) throw new UnreachableError("Could not calculate period end without either explicit end or recurrences.\nIf you're looking for a forever-period, use ->setRecurrences(INF).");
    if (this._recurrences === Infinity) throw new UnreachableError('Endless period has no end date.');
    if (this._filters.length === 1 && this._filters[0]?.[0] === RECURRENCES_FILTER) {
      return this.getStartDate().avoidMutation().add(this.getDateInterval().times(this._recurrences - (this.isStartExcluded() ? 0 : 1)));
    }
    return null;
  }

  private _iterateUntilEnd(): CarbonBase | null {
    let attempts = 0;
    let date: CarbonBase | null = null;
    for (const d of this) {
      if (++attempts > CarbonPeriod.END_MAX_ATTEMPTS) throw new UnreachableError(`Could not calculate period end after iterating ${CarbonPeriod.END_MAX_ATTEMPTS} times.`);
      date = d;
    }
    return date;
  }

  // --- output ---------------------------------------------------------------------------------------

  toIso8601String(): string {
    const parts: string[] = [];
    if (this._recurrences !== null) parts.push(`R${this._recurrences === Infinity ? 'INF' : this._recurrences}`);
    parts.push((this._start as CarbonBase).toIso8601String());
    if (!this._isDefaultInterval) parts.push((this._interval as CarbonInterval).spec());
    if (this._end !== null) parts.push(this._end.toIso8601String());
    return parts.join('/');
  }

  spec(): string { return this.toIso8601String(); }

  /** Replaced by the localized form in src/period/humans.ts (installed with the package entry). */
  toString(): string {
    const format = this._local.toStringFormat ?? null;
    if (typeof format === 'function') return (format as (p: CarbonPeriod) => string)(this);
    return this.toIso8601String();
  }

  toDatePeriod(): this { return this.copy(); }

  /** The factory this object was created through (Carbon getClock()), or null. */
  getClock(): unknown {
    return this._clock;
  }

  cast<C>(ctor: { instance(p: CarbonPeriod): C }): C {
    if (typeof ctor?.instance !== 'function') throw new InvalidCastError('The given class has not the instance() method needed to cast the period.');
    return ctor.instance(this);
  }

  // --- comparison --------------------------------------------------------------------------------------

  private _resolveCarbon(date: unknown = null): CarbonBase {
    const now = this.getStartDate().nowWithSameTz();
    if (date === null || date === undefined) return now;
    return now._resolveCarbon(date);
  }

  private _resolvePeriod(period: unknown, args: unknown[]): CarbonPeriod {
    if (period instanceof CarbonPeriod) return period;
    return (this.constructor as typeof CarbonPeriod).create(period, ...args);
  }

  overlaps(rangeOrStart: unknown, rangeEnd: unknown = null): boolean {
    let range = rangeEnd ? (this.constructor as typeof CarbonPeriod).create(rangeOrStart, rangeEnd) : rangeOrStart;
    if (!(range instanceof CarbonPeriod)) range = (this.constructor as typeof CarbonPeriod).create(range);
    const [start, end] = orderCouple(this.getStartDate(), this.calculateEnd());
    const r = range as CarbonPeriod;
    const [rs, re] = orderCouple(r.getStartDate(), r.calculateEnd());
    return end._z.epochNanoseconds > rs._z.epochNanoseconds && re._z.epochNanoseconds > start._z.epochNanoseconds;
  }

  equalTo(period: unknown): boolean {
    const other = period instanceof CarbonPeriod ? period : (this.constructor as typeof CarbonPeriod).make(period);
    const end = this.getEndDate();
    return other !== null
      && this.getDateInterval().eq(other.getDateInterval())
      && this.getStartDate().eq(other.getStartDate())
      && (end ? end.eq(other.getEndDate()) : this.getRecurrences() === other.getRecurrences())
      && (this.getOptions() & ~CarbonPeriod.IMMUTABLE) === (other.getOptions() & ~CarbonPeriod.IMMUTABLE);
  }
  eq(period: unknown): boolean { return this.equalTo(period); }
  notEqualTo(period: unknown): boolean { return !this.eq(period); }
  ne(period: unknown): boolean { return this.notEqualTo(period); }
  startsBefore(date: unknown = null): boolean { return this.getStartDate().lessThan(this._resolveCarbon(date)); }
  startsBeforeOrAt(date: unknown = null): boolean { return this.getStartDate().lessThanOrEqualTo(this._resolveCarbon(date)); }
  startsAfter(date: unknown = null): boolean { return this.getStartDate().greaterThan(this._resolveCarbon(date)); }
  startsAfterOrAt(date: unknown = null): boolean { return this.getStartDate().greaterThanOrEqualTo(this._resolveCarbon(date)); }
  startsAt(date: unknown = null): boolean { return this.getStartDate().equalTo(this._resolveCarbon(date)); }
  endsBefore(date: unknown = null): boolean { return this.calculateEnd().lessThan(this._resolveCarbon(date)); }
  endsBeforeOrAt(date: unknown = null): boolean { return this.calculateEnd().lessThanOrEqualTo(this._resolveCarbon(date)); }
  endsAfter(date: unknown = null): boolean { return this.calculateEnd().greaterThan(this._resolveCarbon(date)); }
  endsAfterOrAt(date: unknown = null): boolean { return this.calculateEnd().greaterThanOrEqualTo(this._resolveCarbon(date)); }
  endsAt(date: unknown = null): boolean { return this.calculateEnd().equalTo(this._resolveCarbon(date)); }
  isStarted(): boolean { return this.startsBeforeOrAt(); }
  isEnded(): boolean { return this.endsBeforeOrAt(); }
  isInProgress(): boolean { return this.isStarted() && !this.isEnded(); }

  contains(date: unknown = null): boolean {
    const startOk = this.isStartIncluded() ? this.startsBeforeOrAt(date) : this.startsBefore(date);
    const endOk = this.isEndIncluded() ? this.endsAfterOrAt(date) : this.endsAfter(date);
    return startOk && endOk;
  }

  follows(period: unknown, ...args: unknown[]): boolean {
    const p = this._resolvePeriod(period, args);
    return this.getIncludedStartDate().equalTo(p.getIncludedEndDate().add(p.getDateInterval()));
  }

  isFollowedBy(period: unknown, ...args: unknown[]): boolean {
    return this._resolvePeriod(period, args).follows(this);
  }

  isConsecutiveWith(period: unknown, ...args: unknown[]): boolean {
    return this.follows(period, ...args) || this.isFollowedBy(period, ...args);
  }

  // --- rounding ----------------------------------------------------------------------------------------

  roundUnit(unit: string, precision: number | string = 1, fn: 'round' | 'floor' | 'ceil' = 'round'): this {
    let self = this._copyIfImmutable();
    self = self.setStartDate(self.getStartDate().roundUnit(unit, Number(precision), fn));
    if (self._end) self = self.setEndDate((self.getEndDate() as CarbonBase).roundUnit(unit, Number(precision), fn));
    return self.setDateInterval(self.getDateInterval().roundUnit(unit, precision, fn));
  }
  floorUnit(unit: string, precision: number | string = 1): this { return this.roundUnit(unit, precision, 'floor'); }
  ceilUnit(unit: string, precision: number | string = 1): this { return this.roundUnit(unit, precision, 'ceil'); }
  round(precision: number | string | null = null, fn: 'round' | 'floor' | 'ceil' = 'round'): this {
    const p = precision ?? intervalPrecision(this.getDateInterval());
    const m = /^\s*(\d+)?\s*(\w+)(\W.*)?$/.exec(String(p));
    if (typeof p === 'string' && m) return this.roundUnit(m[2] as string, Number(m[1] || 1), fn);
    return this.roundUnit('second', Number(p), fn);
  }
  floor(precision: number | string | null = null): this { return this.round(precision, 'floor'); }
  ceil(precision: number | string | null = null): this { return this.round(precision, 'ceil'); }

  // --- internals ----------------------------------------------------------------------------------------

  /** @internal also used by src/serialization */
  _createFilterTuple(callback: PeriodFilter | string, name: string | null): FilterTuple {
    if (typeof callback === 'string' && callback.startsWith('is')) {
      const method = callback;
      const fn = (date: CarbonBase) => (date as unknown as Record<string, () => unknown>)[method]!();
      // tagged so the period can be serialized (src/serialization)
      Object.defineProperty(fn, Symbol.for('radiocarbon.filterMethod'), { value: method });
      return [fn, method];
    }
    return [callback as PeriodFilter, name];
  }

  /** @internal */
  _updateInternalState(): void {
    if (!this.hasFilter(END_DATE_FILTER)) this._end = null;
    if (!this.hasFilter(RECURRENCES_FILTER)) this._recurrences = null;
  }

  /** @internal */
  _handleChangedParameters(): void {
    const immutable = (this.getOptions() & CarbonPeriod.IMMUTABLE) !== 0;
    if (immutable && this._dateClass === registry.Carbon) this._dateClass = registry.CarbonImmutable as DateClass;
    else if (!immutable && this._dateClass === registry.CarbonImmutable) this._dateClass = registry.Carbon as DateClass;
    this._validation = null;
  }

  private _checkFilters(): boolean | typeof END_ITERATION {
    const current = this._prepareForReturn(this._current as CarbonBase);
    for (const [ref] of this._filters) {
      let result: unknown;
      if (ref === RECURRENCES_FILTER) {
        result = this._key < (this._recurrences as number) ? true : END_ITERATION;
      } else if (ref === END_DATE_FILTER) {
        result = this._filterEndDate(current);
      } else {
        result = (ref as PeriodFilter)(current.avoidMutation(), this._key, this);
      }
      if (result === END_ITERATION) return END_ITERATION;
      if (!result) return false;
    }
    return true;
  }

  private _filterEndDate(current: CarbonBase): boolean | typeof END_ITERATION {
    const end = this._end as CarbonBase;
    const c = current._z.epochNanoseconds;
    const e = end._z.epochNanoseconds;
    if (!this.isEndExcluded() && c === e) return true;
    if ((this._interval as CarbonInterval).inverted ? c > e : c < e) return true;
    return END_ITERATION;
  }

  private _prepareForReturn(date: CarbonBase): CarbonBase {
    const d = this._dateClass.make(date) as CarbonBase;
    return this._timezone ? d.setTimezone(this._timezone) : d;
  }

  private _incrementUntilValid(): void {
    let attempts = 0;
    const iv = this._interval as CarbonInterval;
    do {
      this._current = (this._current as CarbonBase).copy().add(iv, iv.getStep() && iv.inverted ? -1 : 1);
      this._validation = null;
      if (++attempts > CarbonPeriod.NEXT_MAX_ATTEMPTS) throw new UnreachableError('Could not find next valid date.');
    } while (this._validateCurrentDate() === false);
  }

  /** @internal Carbon makeDateTime(): date objects, enums and date-like strings. */
  _makeDateTime(value: unknown): CarbonBase | null {
    if (value instanceof CarbonBase) return value;
    if (value !== null && typeof value === 'object' && isDateObject(value)) return this._dateClass.make(value);
    if (value instanceof WeekDay || value instanceof Month) return new (this._dateClass as unknown as new (...a: unknown[]) => CarbonBase)(value, this._tzSetting);
    if (typeof value === 'string') {
      const v = value.trim();
      if (!/^P[\dT]/.test(v) && !/^R\d/.test(v) && /[a-z\d]/i.test(v)) return this._dateClass.parse(v, this._tzSetting);
    }
    return null;
  }

  private _makeOwnDate(value: unknown): CarbonBase | null {
    if (value instanceof CarbonBase && (value.isEndOfTime() || value.isStartOfTime())) return value;
    return this._dateClass.make(value instanceof CarbonBase ? value : value, this._timezone);
  }

  private _setFromAssociative(p: Record<string, unknown>): void {
    if ('start' in p) this.setStartDate(p.start);
    if ('end' in p) this.setEndDate(p.end);
    if ('recurrences' in p) this.setRecurrences(p.recurrences as number);
    if ('interval' in p) this.setDateInterval(p.interval);
    if ('options' in p) this.setOptions(p.options as number);
  }

  private _configureTimezone(tz: CarbonTimeZone, sorted: Record<string, unknown>, original: Record<string, unknown>): Record<string, unknown> {
    this.setTimezone(tz);
    if (typeof original.start === 'string') sorted.start = this._makeDateTime(original.start);
    if (typeof original.end === 'string') sorted.end = this._makeDateTime(original.end);
    return sorted;
  }
}

/** CarbonPeriodImmutable: same API, every modification returns a copy; items are CarbonImmutable. */
export class CarbonPeriodImmutable extends CarbonPeriod {
  protected static override _defaultDateClass(): DateClass {
    return registry.CarbonImmutable as DateClass;
  }

  protected override _copyIfImmutable(): this {
    return this._constructed ? this.copy() : this;
  }
}

// --- helpers ---------------------------------------------------------------------------------------

function makeInterval(input: unknown): CarbonInterval | null {
  try {
    return CarbonInterval.make(input instanceof Unit ? `1 ${input.value}` : input);
  } catch {
    return null;
  }
}

function makeCarbonInterval(interval: unknown, unit: string | null): CarbonInterval | null {
  if (unit === null && interval instanceof CarbonInterval) return interval.copy();
  return CarbonInterval.make(interval, unit);
}

function makeTimezone(input: unknown): CarbonTimeZone | null {
  if (typeof input !== 'string') return null;
  try {
    return CarbonTimeZone.create(input);
  } catch {
    return null;
  }
}

function safeMake(cls: DateClass, value: string): CarbonBase | null {
  try {
    return cls.make(value);
  } catch {
    return null;
  }
}

function addMissingParts(source: string, target: string): string {
  if (target.length > 255) return target;
  const pattern = new RegExp(`${target.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&').replace(/\d+/g, '[0-9]+')}$`);
  return pattern.test(source) ? source.replace(pattern, target) : target;
}

function addFilterOrHandle<P extends CarbonPeriod>(period: P, filter: FilterRef): P {
  if (!period.hasFilter(filter)) {
    const self = period as unknown as { _filters: FilterTuple[]; _handleChangedParameters(): void };
    self._filters = [...self._filters, [filter, null]];
    self._handleChangedParameters();
    return period;
  }
  period._handleChangedParameters();
  return period;
}

function orderCouple(a: CarbonBase, b: CarbonBase): [CarbonBase, CarbonBase] {
  return a._z.epochNanoseconds > b._z.epochNanoseconds ? [b, a] : [a, b];
}

function intervalPrecision(iv: CarbonInterval): string {
  const values = iv.getNonZeroValues();
  const [unit, value] = Object.entries(values)[0] ?? ['seconds', 1];
  return `${value} ${unit}`;
}

function roundWithInterval(date: CarbonBase, iv: CarbonInterval, fn: 'round' | 'floor' | 'ceil'): CarbonBase {
  return date.round(intervalPrecision(iv), fn);
}

function cycleStartEnd(start: unknown, end: unknown, recurrences: number | null, anchorDay: number | null, mode: OverflowMode): [CarbonBase, CarbonBase | null] {
  if (anchorDay !== null && mode !== OverflowMode.AnchorDay) {
    throw new InvalidPeriodParameterError(`$anchorDay parameter must not be set for $mode OverflowMode::${mode.name}`);
  }
  if (end !== null && recurrences !== null) throw new InvalidPeriodParameterError('You must specify $end or $recurrences but not both');
  const C = registry.CarbonImmutable as { createFromTimestamp(t: number): CarbonBase; parse(s: string): CarbonBase; now(): CarbonBase; instance(d: unknown): CarbonBase };
  let s: CarbonBase;
  if (typeof start === 'number') s = C.createFromTimestamp(start);
  else if (typeof start === 'string') s = C.parse(start);
  else if (start instanceof CarbonBase) s = start;
  else if (start == null) s = C.now();
  else s = C.instance(start);
  let e: CarbonBase | null = null;
  if (typeof end === 'number') e = C.createFromTimestamp(end);
  else if (end != null) e = end instanceof CarbonBase ? end : C.parse(String(end));
  return [s, e];
}

function monthInterval(start: CarbonBase, anchorDay: number | null, mode: OverflowMode): CarbonInterval {
  if (mode === OverflowMode.AnchorDay) return CarbonInterval.monthWithAnchorDay(anchorDay ?? start._z.day);
  if (mode === OverflowMode.NoOverflow) return CarbonInterval.monthNoOverflow();
  return CarbonInterval.month();
}

// --- static builders (Carbon __callStatic: new static() then the instance method) -------------------
type StaticFn = (...a: unknown[]) => unknown;
for (const name of ['start', 'since', 'sinceNow', 'end', 'until', 'untilNow', 'dates', 'between', 'recurrences', 'times', 'options', 'toggle', 'filter', 'push', 'prepend', 'filters', 'interval', 'each', 'every', 'step', 'stepBy', 'invert', 'from', 'to', 'years', 'year', 'months', 'month', 'weeks', 'week', 'days', 'dayz', 'day', 'hours', 'hour', 'minutes', 'minute', 'seconds', 'second', 'milliseconds', 'millisecond', 'microseconds', 'microsecond']) {
  for (const cls of [CarbonPeriod, CarbonPeriodImmutable]) {
    (cls as unknown as Record<string, StaticFn>)[name] = function (this: new () => CarbonPeriod, ...args: unknown[]) {
      const p = new this();
      return (p as unknown as Record<string, StaticFn>)[name]!(...args);
    };
  }
}
// interval-unit setters on instances (years(2) …): set the unit on a copy of the interval
for (const name of ['years', 'year', 'months', 'month', 'weeks', 'week', 'days', 'dayz', 'day', 'hours', 'hour', 'minutes', 'minute', 'seconds', 'second', 'milliseconds', 'millisecond', 'microseconds', 'microsecond']) {
  (CarbonPeriod.prototype as unknown as Record<string, StaticFn>)[name] = function (this: CarbonPeriod, ...args: unknown[]) {
    const base = this._isDefaultInterval ? new CarbonInterval('PT0S') : (this._interval as CarbonInterval).copy();
    const updated = (base as unknown as Record<string, StaticFn>)[name]!(...(args.length ? args : [1])) as CarbonInterval;
    return this.setDateInterval(updated);
  };
}
// rounding families (callRoundMethod)
for (const action of ['round', 'floor', 'ceil'] as const) {
  for (const unit of ['Millennium', 'Millennia', 'Century', 'Centuries', 'Decade', 'Decades', 'Year', 'Years', 'Quarter', 'Quarters', 'Month', 'Months', 'Week', 'Weeks', 'Day', 'Days', 'Hour', 'Hours', 'Minute', 'Minutes', 'Second', 'Seconds', 'Millisecond', 'Milliseconds', 'Microsecond', 'Microseconds']) {
    (CarbonPeriod.prototype as unknown as Record<string, StaticFn>)[`${action}${unit}`] = function (this: CarbonPeriod, precision: unknown = 1) {
      return this.roundUnit(unit, precision as number, action);
    };
  }
}

export interface CarbonPeriod {
  years(value?: number): this; months(value?: number): this; weeks(value?: number): this; days(value?: number): this;
  hours(value?: number): this; minutes(value?: number): this; seconds(value?: number): this;
  year(value?: number): this; month(value?: number): this; week(value?: number): this; day(value?: number): this;
  hour(value?: number): this; minute(value?: number): this; second(value?: number): this;
  roundDay(p?: number): this; floorDay(p?: number): this; ceilDay(p?: number): this;
  roundHour(p?: number): this; floorHour(p?: number): this; ceilHour(p?: number): this;
}

function installPeriodMacro(name: string): void {
  assertMacroName(name, [CarbonPeriod.prototype, CarbonPeriodImmutable.prototype, CarbonPeriod, CarbonPeriodImmutable], 'CarbonPeriod');
  installShim(CarbonPeriod.prototype, name, function (this: CarbonPeriod, ...args: unknown[]) {
    return this.callMacro(name, ...args);
  });
  installShim(CarbonPeriod, name, function (this: typeof CarbonPeriod, ...args: unknown[]) {
    return (this as unknown as { callMacro(n: string, ...a: unknown[]): unknown }).callMacro(name, ...args);
  });
}

pinClassName(CarbonPeriod, 'CarbonPeriod');
pinClassName(CarbonPeriodImmutable, 'CarbonPeriodImmutable');
