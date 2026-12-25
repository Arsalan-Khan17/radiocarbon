/**
 * Serialization (TECHNICAL-DECISIONS D-14; Carbon Traits/Serialization.php).
 *
 * PHP's native serialize() has no JS equivalent, so `serialize()` returns a versioned JSON envelope
 * holding what Carbon's __serialize() keeps (wall date with µs, timezone type and name, the locale when
 * the instance has its own translator), plus `epochNs` so that restoring is exact (also for an
 * ambiguous wall time in a DST overlap, which PHP restores by re-parsing).
 * `fromSerialized()` reads that envelope, and also PHP's own serialize() output for Carbon /
 * CarbonImmutable objects (e.g. values cached by a Laravel application).
 * Settings are not serialized (Carbon does not serialize them either); functions cannot be.
 */
import { CarbonBase } from '../carbon/CarbonBase.js';
import { registry } from '../carbon/registry.js';
import { CarbonInterval } from '../interval/CarbonInterval.js';
import { CarbonPeriod } from '../period/CarbonPeriod.js';
import { CarbonTimeZone } from '../timezone/CarbonTimeZone.js';
import { InvalidArgumentError, InvalidFormatError } from '../errors/index.js';
import { EMPTY_LOCAL } from '../context/settings.js';
import { fromEpochNs } from '../core/wall.js';
import { Translator } from '../i18n/Translator.js';

export const ENVELOPE_VERSION = 1;

export interface DateEnvelope {
  $carbon: 1;
  type: 'date';
  class: string;
  date: string;
  timezone_type: number;
  timezone: string;
  epochNs: string;
  locale?: string;
}
export interface IntervalEnvelope {
  $carbon: 1;
  type: 'interval';
  class: string;
  y: number; m: number; d: number; h: number; i: number; s: number; f: number;
  invert: 0 | 1;
  days: number | false;
  locale?: string;
}
type FilterEnvelope = { builtin: 'end' | 'recurrences'; name: string | null } | { method: string; name: string | null };
export interface PeriodEnvelope {
  $carbon: 1;
  type: 'period';
  class: string;
  dateClass: string;
  start: DateEnvelope | null;
  end: DateEnvelope | null;
  interval: IntervalEnvelope;
  isDefaultInterval: boolean;
  recurrences: number | null;
  options: number | null;
  filters: FilterEnvelope[];
  timezone: string | null;
  locale?: string;
}
export interface TimeZoneEnvelope {
  $carbon: 1;
  type: 'timezone';
  timezone: string;
}

/** Marks filters created from a method name (`filter('isWeekday')`) so periods can be serialized. */
export const FILTER_METHOD = Symbol.for('radiocarbon.filterMethod');

const localeOf = (local: { translator?: unknown }): string | undefined =>
  local.translator instanceof Translator ? local.translator.getLocale() : undefined;

// ---------------------------------------------------------------- dates

export function dateEnvelope(d: CarbonBase): DateEnvelope {
  const env: DateEnvelope = {
    $carbon: ENVELOPE_VERSION,
    type: 'date',
    class: d.constructor.name,
    date: d.rawFormat('Y-m-d H:i:s.u'),
    timezone_type: d.getTimezone().getType(),
    timezone: d.getTimezone().getName(),
    epochNs: d._z.epochNanoseconds.toString(),
  };
  const locale = localeOf(d._local);
  if (locale !== undefined) env.locale = locale;
  return env;
}

type DateClassLike = { name: string; prototype: CarbonBase; _wrap(z: unknown, tz: CarbonTimeZone, local: unknown, clock: unknown): CarbonBase };

function dateClassByName(name: string): DateClassLike | null {
  const C = registry.Carbon as DateClassLike | null;
  const I = registry.CarbonImmutable as DateClassLike | null;
  return [C, I].find((c) => c?.name === name) ?? null;
}

function restoreDate(env: DateEnvelope, cls: DateClassLike): CarbonBase {
  const tz = new CarbonTimeZone(env.timezone);
  let d = cls._wrap(fromEpochNs(BigInt(env.epochNs), tz), tz, EMPTY_LOCAL, null);
  if (env.locale) d = d.locale(env.locale);
  return d;
}

/** PHP unserialize() subset: the values Carbon objects contain (s, i, d, b, N, nested O/a). */
function parsePhpSerialized(input: string): unknown {
  const bytes = new TextEncoder().encode(input);
  const dec = new TextDecoder();
  let p = 0;
  const readUntil = (ch: string) => {
    const code = ch.charCodeAt(0);
    const start = p;
    while (p < bytes.length && bytes[p] !== code) p++;
    if (p >= bytes.length) throw new Error('truncated');
    const s = dec.decode(bytes.subarray(start, p));
    p++;
    return s;
  };
  const expect = (ch: string) => {
    if (bytes[p] !== ch.charCodeAt(0)) throw new Error(`expected ${ch}`);
    p++;
  };
  const value = (): unknown => {
    const t = String.fromCharCode(bytes[p] as number);
    p++;
    if (t === 'N') { expect(';'); return null; }
    expect(':');
    switch (t) {
      case 'b': return readUntil(';') === '1';
      case 'i': return Number(readUntil(';'));
      case 'd': { const v = readUntil(';'); return v === 'INF' ? Infinity : v === '-INF' ? -Infinity : v === 'NAN' ? NaN : Number(v); }
      case 's': {
        const len = Number(readUntil(':'));
        expect('"');
        const s = dec.decode(bytes.subarray(p, p + len));
        p += len;
        expect('"');
        expect(';');
        return s;
      }
      case 'a':
      case 'O': {
        let cls: string | null = null;
        if (t === 'O') {
          const len = Number(readUntil(':'));
          expect('"');
          cls = dec.decode(bytes.subarray(p, p + len));
          p += len;
          expect('"');
          expect(':');
        }
        const n = Number(readUntil(':'));
        expect('{');
        const props: Record<string, unknown> = {};
        for (let k = 0; k < n; k++) {
          const key = value();
          props[String(key).replace(/^\0[^\0]*\0/, '')] = value();
        }
        expect('}');
        return cls === null ? props : { __class: cls, ...props };
      }
      default:
        throw new Error(`unsupported type ${t}`);
    }
  };
  const result = value();
  if (p !== bytes.length) throw new Error('trailing data');
  return result;
}

function invalid(value: unknown): never {
  throw new InvalidFormatError(`Invalid serialized value: ${String(value)}`);
}

/** Carbon fromSerialized(): the restored object must be an instance of the calling class. */
export function dateFromSerialized(cls: DateClassLike, value: unknown): CarbonBase {
  const text = String(value);
  let env: DateEnvelope | null = null;
  if (text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text) as DateEnvelope;
      if (parsed?.$carbon === ENVELOPE_VERSION && parsed.type === 'date') env = parsed;
    } catch {
      // not JSON: invalid below
    }
  } else if (text.startsWith('O:')) {
    try {
      const o = parsePhpSerialized(text) as Record<string, unknown> & { __class?: string };
      const name = o.__class?.replace(/^Carbon\\/, '') ?? '';
      const target = dateClassByName(name);
      if (target && typeof o.date === 'string' && typeof o.timezone === 'string') {
        // PHP __unserialize: new static($date, $timezone), then the locale
        const C = target as unknown as { parse(t: string, tz: string): CarbonBase };
        const restored = C.parse(o.date, o.timezone);
        const date = dateEnvelope(restored);
        env = { ...date, class: name };
        if (typeof o.dumpLocale === 'string') env.locale = o.dumpLocale;
      }
    } catch {
      // invalid below
    }
  }
  if (!env) return invalid(value);
  const target = dateClassByName(env.class);
  if (!target || !(target.prototype instanceof (cls as unknown as typeof CarbonBase) || target === (cls as unknown))) return invalid(value);
  return restoreDate(env, target);
}

// ---------------------------------------------------------------- intervals

export function intervalEnvelope(iv: CarbonInterval): IntervalEnvelope {
  if (iv._step !== null) {
    throw new InvalidArgumentError('Cannot serialize a stepped CarbonInterval: its step is a function (PHP cannot serialize closures either).');
  }
  const env: IntervalEnvelope = {
    $carbon: ENVELOPE_VERSION,
    type: 'interval',
    class: iv.constructor.name,
    y: iv.y, m: iv.m, d: iv.d, h: iv.h, i: iv.i, s: iv.s, f: iv.f,
    invert: iv.inverted ? 1 : 0,
    days: iv.daysTotal,
  };
  const locale = localeOf(iv._local);
  if (locale !== undefined) env.locale = locale;
  return env;
}

function restoreInterval(env: IntervalEnvelope): CarbonInterval {
  const iv = new CarbonInterval(0);
  iv.y = env.y; iv.m = env.m; iv.d = env.d; iv.h = env.h; iv.i = env.i; iv.s = env.s; iv.f = env.f;
  iv.inverted = env.invert ? 1 : 0;
  iv.daysTotal = env.days;
  if (env.locale) iv.locale(env.locale);
  return iv;
}

function parseEnvelope<T extends { type: string }>(value: unknown, type: T['type']): T {
  try {
    const parsed = JSON.parse(String(value)) as T & { $carbon?: number };
    if (parsed?.$carbon === ENVELOPE_VERSION && parsed.type === type) return parsed;
  } catch {
    // invalid below
  }
  return invalid(value);
}

// ---------------------------------------------------------------- periods

export function periodEnvelope(p: CarbonPeriod): PeriodEnvelope {
  const filters: FilterEnvelope[] = p._filters.map(([ref, name]) => {
    if (ref === CarbonPeriod.END_DATE_FILTER) return { builtin: 'end', name };
    if (ref === CarbonPeriod.RECURRENCES_FILTER) return { builtin: 'recurrences', name };
    const method = (ref as unknown as Record<symbol, unknown>)[FILTER_METHOD];
    if (typeof method === 'string') return { method, name };
    throw new InvalidArgumentError('Cannot serialize a CarbonPeriod with a function filter (PHP cannot serialize closures either); string filters such as \'isWeekday\' are supported.');
  });
  const tz = p._tzSetting === null ? null : (CarbonTimeZone.instance(p._tzSetting) as CarbonTimeZone).getName();
  const env: PeriodEnvelope = {
    $carbon: ENVELOPE_VERSION,
    type: 'period',
    class: p.constructor.name,
    dateClass: (p._dateClass as { name: string }).name,
    start: p._start ? dateEnvelope(p._start) : null,
    end: p._end ? dateEnvelope(p._end) : null,
    interval: intervalEnvelope(p.getDateInterval()),
    isDefaultInterval: p._isDefaultInterval,
    recurrences: p._recurrences,
    options: p._options,
    filters,
    timezone: tz,
  };
  const locale = localeOf(p._local as { translator?: unknown });
  if (locale !== undefined) env.locale = locale;
  return env;
}

export function periodFromSerialized(cls: typeof CarbonPeriod, value: unknown): CarbonPeriod {
  const env = parseEnvelope<PeriodEnvelope>(value, 'period');
  if (env.class !== cls.name) return invalid(value);
  const dateClass = dateClassByName(env.dateClass);
  if (!dateClass) return invalid(value);
  const p = new cls();
  p._dateClass = dateClass as never;
  p._start = env.start ? restoreDate(env.start, dateClassByName(env.start.class) ?? dateClass) : null;
  p._end = env.end ? restoreDate(env.end, dateClassByName(env.end.class) ?? dateClass) : null;
  (p as unknown as { _interval: CarbonInterval })._interval = restoreInterval(env.interval);
  p._isDefaultInterval = env.isDefaultInterval;
  p._recurrences = env.recurrences;
  p._options = env.options;
  p._tzSetting = env.timezone;
  p._filters = env.filters.map((f) => {
    if ('builtin' in f) return [f.builtin === 'end' ? CarbonPeriod.END_DATE_FILTER : CarbonPeriod.RECURRENCES_FILTER, f.name] as never;
    return (p as unknown as { _createFilterTuple(c: string, n: string | null): unknown })._createFilterTuple(f.method, f.name) as never;
  });
  return env.locale ? p.locale(env.locale) : p;
}

// ---------------------------------------------------------------- install

declare module '../carbon/CarbonBase.js' {
  interface CarbonBase {
    /** Versioned JSON envelope (replaces PHP serialize(); D-14). */
    serialize(): string;
  }
}
declare module '../interval/CarbonInterval.js' {
  interface CarbonInterval {
    /** Versioned JSON envelope (replaces PHP serialize(); D-14). */
    serialize(): string;
  }
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace CarbonInterval {
    function fromSerialized(value: string): CarbonInterval;
  }
}
declare module '../period/CarbonPeriod.js' {
  interface CarbonPeriod {
    /** Versioned JSON envelope (replaces PHP serialize(); D-14). */
    serialize(): string;
  }
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace CarbonPeriod {
    function fromSerialized<P extends CarbonPeriod>(this: new (...a: unknown[]) => P, value: string): P;
  }
}
declare module '../timezone/CarbonTimeZone.js' {
  interface CarbonTimeZone {
    /** Versioned JSON envelope (replaces PHP serialize(); D-14). */
    serialize(): string;
  }
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace CarbonTimeZone {
    function fromSerialized(value: string): CarbonTimeZone;
  }
}

CarbonBase.prototype.serialize = function () {
  return JSON.stringify(dateEnvelope(this));
};
CarbonInterval.prototype.serialize = function () {
  return JSON.stringify(intervalEnvelope(this));
};
(CarbonInterval as unknown as { fromSerialized(v: string): CarbonInterval }).fromSerialized = (value: string) =>
  restoreInterval(parseEnvelope<IntervalEnvelope>(value, 'interval'));
CarbonPeriod.prototype.serialize = function () {
  return JSON.stringify(periodEnvelope(this));
};
(CarbonPeriod as unknown as { fromSerialized(this: typeof CarbonPeriod, v: string): CarbonPeriod }).fromSerialized = function (this: typeof CarbonPeriod, value: string) {
  return periodFromSerialized(this, value);
};
CarbonTimeZone.prototype.serialize = function () {
  const env: TimeZoneEnvelope = { $carbon: ENVELOPE_VERSION, type: 'timezone', timezone: this.getName() };
  return JSON.stringify(env);
};
(CarbonTimeZone as unknown as { fromSerialized(v: string): CarbonTimeZone }).fromSerialized = (value: string) =>
  new CarbonTimeZone(parseEnvelope<TimeZoneEnvelope>(value, 'timezone').timezone);
