/**
 * Enum helpers that need the date/interval classes (Carbon WeekDay.php, Month.php, Unit.php).
 * Locale-aware forms (fromName($name, $locale), Unit::singular($locale), ::locale()) use the translator.
 */
import { Month, Unit, WeekDay } from './index.js';
import { registry } from '../carbon/registry.js';
import type { CarbonBase } from '../carbon/CarbonBase.js';
import { CarbonInterval } from '../interval/CarbonInterval.js';
import { pluralUnit } from '../core/units/index.js';
import { Translator } from '../i18n/Translator.js';
import { InvalidFormatError } from '../errors/index.js';

type Imm = { parse(s: string): CarbonBase; parseFromLocale(s: string, l: string | null): CarbonBase; create(y: number, m: number): CarbonBase; new (t: string): CarbonBase };
const Immutable = () => registry.CarbonImmutable as Imm;

declare module './index.js' {
  interface WeekDay {
    /** The next occurrence of this weekday (today counts), from `now` or the current time. */
    next(now?: CarbonBase | null): CarbonBase;
    /** next(now) with the given locale. */
    locale(locale: string, now?: CarbonBase | null): CarbonBase;
  }
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace WeekDay {
    /** Day name (in `locale`, else the current locale) → WeekDay. */
    function fromName(name: string, locale?: string | null): WeekDay;
  }
  interface Month {
    /** First day of this month in the year of `now` (or the given year number). */
    ofTheYear(now?: CarbonBase | number | null): CarbonBase;
    /** ofTheYear(now) with the given locale. */
    locale(locale: string, now?: CarbonBase | null): CarbonBase;
  }
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Month {
    /** Month name (in `locale`, else the current locale) → Month. */
    function fromName(name: string, locale?: string | null): Month;
  }
  interface Unit {
    singular(locale?: string | null): string;
    plural(locale?: string | null): string;
    interval(value?: number): CarbonInterval;
    locale(locale: string): CarbonInterval;
    toPeriod(...params: unknown[]): unknown;
    stepBy(interval: unknown, unit?: Unit | string | null): unknown;
  }
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Unit {
    function fromName(name: string, locale?: string | null): Unit;
  }
}

WeekDay.prototype.next = function (now = null) {
  return now ? now.modify(this.name) : new (Immutable())(this.name);
};
WeekDay.prototype.locale = function (locale, now = null) {
  return this.next(now).locale(locale);
};

/** Carbon: parseFromLocale(), retried with a trailing "." (short names) when a locale is given. */
function fromLocaleName<T>(text: (dot: string) => string, locale: string | null, pick: (d: CarbonBase) => T, name: string): T {
  try {
    return pick(Immutable().parseFromLocale(text(''), locale));
  } catch (e) {
    // PHP `!mb_strlen($name) < 4` is always true, so only the locale and the dot matter
    if (e instanceof InvalidFormatError && locale !== null && !name.endsWith('.')) {
      try {
        return pick(Immutable().parseFromLocale(text('.'), locale));
      } catch {
        // rethrow the first error
      }
    }
    throw e;
  }
}
(WeekDay as unknown as { fromName(n: string, l?: string | null): WeekDay }).fromName = (name: string, locale: string | null = null) =>
  fromLocaleName((dot) => `${name}${dot}`, locale, (d) => WeekDay.from(d.dayOfWeek()), name);

Month.prototype.ofTheYear = function (now = null) {
  if (typeof now === 'number') return Immutable().create(now, this.value);
  const modifier = `${this.name} 1st`;
  return now ? now.modify(modifier) : new (Immutable())(modifier);
};
Month.prototype.locale = function (locale, now = null) {
  return this.ofTheYear(now).locale(locale);
};
(Month as unknown as { fromName(n: string, l?: string | null): Month }).fromName = (name: string, locale: string | null = null) =>
  fromLocaleName((dot) => `${name}${dot} 1`, locale, (d) => Month.from(d.month()), name);

const phpTrim = (s: string, chars: string) => {
  let a = 0;
  let b = s.length;
  while (a < b && chars.includes(s[a] as string)) a++;
  while (b > a && chars.includes(s[b - 1] as string)) b--;
  return s.slice(a, b);
};
Unit.prototype.singular = function (locale = null) {
  if (locale !== null) return phpTrim(Translator.get(locale).trans(this.value, { '%count%': 1, ':count': 1 }), '1 \n\r\t\v\0');
  return this.value;
};
Unit.prototype.plural = function (locale = null) {
  if (locale !== null) return phpTrim(Translator.get(locale).trans(this.value, { '%count%': 9, ':count': 9 }), '9 \n\r\t\v\0');
  return pluralUnit(this.value);
};
Unit.prototype.locale = function (locale) {
  return this.interval().locale(locale);
};
Unit.prototype.interval = function (value = 1) {
  return CarbonInterval.fromString(`${value} ${this.name}`);
};
Unit.prototype.toPeriod = function (...params) {
  return this.interval().toPeriod(...params);
};
Unit.prototype.stepBy = function (interval, unit = null) {
  return this.interval().stepBy(interval, unit);
};
(Unit as unknown as { fromName(n: string, l?: string | null): Unit }).fromName = (name: string, locale: string | null = null) => {
  if (locale !== null) {
    const messages = Translator.get(locale).getMessages(locale);
    if (Object.keys(messages).length) {
      const lowerName = name.toLowerCase();
      for (const unit of Unit.cases()) {
        for (const suffix of ['', '_from_now', '_ago', '_after', '_before']) {
          const message = messages[`${unit.value}${suffix}`];
          if (typeof message !== 'string') continue;
          const words = message.split(':count').join('').replace(/[{[\]].+?[}[\]]/g, '').toLowerCase().split('|');
          if (words.some((w) => w.trim() === lowerName)) return unit;
        }
      }
    }
  }
  return englishUnit(name);
};
const englishUnit = (name: string) => Unit.from((name.toLowerCase().replace(/s+$/, '') === 'centurie' ? 'century' : name.toLowerCase().replace(/s+$/, '')) as never);
