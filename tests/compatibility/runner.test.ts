/**
 * PHP Carbon compatibility runner (spec §20, TECHNICAL-DECISIONS D-21).
 *
 * Replays tests/fixtures/expected/*.json — inputs written by us, expected values produced by real
 * PHP Carbon 3.16.1 — against radiocarbon. A case passes when the encoded result is identical
 * (floats: |Δ| ≤ 1e-9·max(1,|x|), D-11). Every mismatch is written to
 * tests/compatibility/.report/<area>.json. Mismatches listed in known-divergences.json (each with
 * a documented reason) do not fail the suite; all others do.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { Carbon, CarbonImmutable, CarbonBase, CarbonInterval, CarbonPeriod, CarbonPeriodImmutable, OverflowMode, CarbonTimeZone, setDefaultTimezone, WeekDay, Month, Unit, CarbonError, Translator, Language, FactoryImmutable, MessageCatalogue } from '../../src/index.js';

const ROOT = join(__dirname, '..', '..');
const EXPECTED = join(ROOT, 'tests/fixtures/expected');
const REPORT = join(ROOT, 'tests/compatibility/.report');
const known: Record<string, string> = existsSync(join(__dirname, 'known-divergences.json'))
  ? JSON.parse(readFileSync(join(__dirname, 'known-divergences.json'), 'utf8')).cases
  : {};

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
const CLASSES: Record<string, unknown> = { Carbon, CarbonImmutable, CarbonInterval, CarbonPeriod, CarbonPeriodImmutable, CarbonTimeZone, WeekDay, Month, Unit, FactoryImmutable, Translator, Language };

function decodeArg(arg: Json, dateClass: string): unknown {
  if (arg !== null && typeof arg === 'object' && !Array.isArray(arg)) {
    if ('$date' in arg) {
      const cls = CLASSES[(arg.class as string) ?? dateClass] as typeof CarbonImmutable;
      return cls.parse(arg.$date as string, (arg.tz as string | null) ?? null);
    }
    if ('$tz' in arg) return new CarbonTimeZone(arg.$tz as string);
    if ('$interval' in arg) return CarbonInterval.make(arg.$interval);
    if ('$intervalStatic' in arg) {
      const [m, ...a] = arg.$intervalStatic as [string, ...Json[]];
      return (CarbonInterval as unknown as Record<string, (...x: unknown[]) => unknown>)[m]!(...a);
    }
    if ('$enum' in arg) {
      const [e, c] = (arg.$enum as string).split('::') as [string, string];
      return ({ WeekDay, Month, Unit, OverflowMode } as unknown as Record<string, Record<string, unknown>>)[e]?.[c];
    }
    return Object.fromEntries(Object.entries(arg).map(([k, v]) => [k, decodeArg(v, dateClass)]));
  }
  if (Array.isArray(arg)) return arg.map((a) => decodeArg(a, dateClass));
  return arg;
}

function encode(value: unknown): Json {
  if (value instanceof CarbonBase) {
    return { $date: value.rawFormat('Y-m-d\\TH:i:s.uP'), tz: value.getTimezone().getName(), class: value.constructor.name };
  }
  if (value instanceof CarbonTimeZone) return { $tz: value.getName() };
  if (value instanceof CarbonPeriod) {
    // first 20 dates, iterated lazily (as the PHP side)
    const dates: Json[] = [];
    for (const d of value) {
      dates.push(encode(d));
      if (dates.length >= 20) break;
    }
    return {
      $period: {
        start: encode(value.getStartDate()), end: encode(value.getEndDate()), interval: encode(value.getDateInterval()),
        recurrences: value.getRecurrences(), options: value.getOptions(),
        dates,
      },
    };
  }
  if (value instanceof Translator) return { $object: 'Carbon\\Translator', locale: value.getLocale() };
  if (value instanceof FactoryImmutable) return { $object: 'Carbon\\FactoryImmutable' };
  if (value instanceof MessageCatalogue) return { $object: 'Symfony\\Component\\Translation\\MessageCatalogue' };
  if (value instanceof Language) return { $object: 'Carbon\\Language', id: value.getId() };
  // a class returned by getDateClass() & co: PHP returns its class name
  if (typeof value === 'function' && [Carbon, CarbonImmutable, CarbonInterval, CarbonPeriod, CarbonPeriodImmutable].includes(value as never)) {
    return `Carbon\\${(value as { name: string }).name}`;
  }
  if (value instanceof CarbonInterval) {
    return { $interval: { y: value.y, m: value.m, d: value.d, h: value.h, i: value.i, s: value.s, f: value.f, invert: value.inverted, days: value.daysTotal } };
  }
  if (value instanceof WeekDay || value instanceof Month || value instanceof Unit) return { $enum: `${value.constructor.name}::${value.name}` };
  if (typeof value === 'number' && !Number.isFinite(value)) return { $float: Number.isNaN(value) ? 'NaN' : value > 0 ? 'INF' : '-INF' };
  if (typeof value === 'function') return { $object: 'Closure' };
  if (Array.isArray(value)) return value.map(encode);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, encode(v)]));
  }
  return (value ?? null) as Json;
}

/** A case's identity that survives regeneration (sequential ids shift when cases are added). */
function stableKey(area: string, caseInput: object): string {
  const c = caseInput as Record<string, unknown>;
  const input = ['class', 'date', 'receiver', 'call', 'chain', 'static', 'settings', 'locale', 'testNow', 'defaultTz'].map((k) => c[k] ?? null);
  return `${area}:${createHash('sha1').update(JSON.stringify(input)).digest('hex').slice(0, 16)}`;
}

function same(a: Json, b: Json): boolean {
  if (typeof a === 'number' && typeof b === 'number') {
    if (Number.isInteger(a) && Number.isInteger(b)) return a === b;
    return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
  }
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i] as Json));
  // PHP encodes an empty array as [] whether it is a list or a map
  const isEmpty = (x: Json) => x !== null && typeof x === 'object' && Object.keys(x).length === 0;
  if (isEmpty(a) && isEmpty(b)) return true;
  if (a !== null && b !== null && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    const ka = Object.keys(a).sort();
    const kb = Object.keys(b).sort();
    return ka.length === kb.length && ka.every((k, i) => k === kb[i] && same(a[k] as Json, b[k] as Json));
  }
  return a === b;
}

const METHOD_ALIASES: Record<string, string> = { __toString: 'toString' };

interface Case {
  id: string;
  class?: string;
  defaultTz?: string;
  testNow?: string | null;
  locale?: string;
  date?: [string, string | null];
  settings?: Record<string, unknown>;
  call?: Json[];
  chain?: Json[][];
  static?: Json[];
  receiver?: Json[];
  expected?: Json;
  expectedError?: { class: string; message: string };
}

function run(c: Case, defaults: Record<string, unknown>): { actual?: Json; error?: { class: string; message: string } } {
  const clsName = c.class ?? (defaults.class as string) ?? 'CarbonImmutable';
  const cls = CLASSES[clsName] as typeof CarbonImmutable;
  setDefaultTimezone(c.defaultTz ?? (defaults.defaultTz as string) ?? 'UTC');
  const testNow = c.testNow ?? (defaults.testNow as string | null) ?? null;
  CarbonImmutable.setTestNow(testNow === null ? null : CarbonImmutable.parse(testNow, 'UTC'));
  Carbon.setLocale(c.locale ?? (defaults.locale as string) ?? 'en');
  try {
    let result: unknown;
    if (c.receiver) {
      const [method, ...args] = c.receiver as [string, ...Json[]];
      const decoded = args.map((a) => decodeArg(a, clsName));
      let r: unknown = method === '__new'
        ? new (cls as unknown as new (...a: unknown[]) => unknown)(...decoded)
        : (cls as unknown as Record<string, (...a: unknown[]) => unknown>)[method]!(...decoded);
      const chain = c.chain ?? (c.call ? [c.call] : []);
      for (const call of chain) {
        const [m, ...a] = call as [string, ...Json[]];
        const target = r as Record<string, (...x: unknown[]) => unknown>;
        if (typeof target[m] !== 'function') throw new Error(`NOT_IMPLEMENTED: ${m}`);
        r = target[m]!(...a.map((x) => decodeArg(x, 'CarbonImmutable')));
      }
      result = r;
    } else if (c.static) {
      const [method, ...args] = c.static as [string, ...Json[]];
      result = (cls as unknown as Record<string, (...a: unknown[]) => unknown>)[method]!(...args.map((a) => decodeArg(a, clsName)));
    } else {
      const [time, tz] = c.date as [string, string | null];
      let receiver: CarbonBase = cls.parse(time, tz);
      if (c.settings) receiver = (receiver as unknown as { settings(s: unknown): CarbonBase }).settings(c.settings);
      result = receiver;
      const chain = c.chain ?? (c.call ? [c.call] : []);
      for (const call of chain) {
        const [m, ...args] = call as [string, ...Json[]];
        const method = Object.hasOwn(METHOD_ALIASES, m) ? (METHOD_ALIASES[m] as string) : m;
        const target = result as Record<string, (...a: unknown[]) => unknown>;
        if (typeof target[method] !== 'function') throw new Error(`NOT_IMPLEMENTED: ${method}`);
        result = target[method]!(...args.map((a) => decodeArg(a, clsName)));
      }
    }
    return { actual: encode(result) };
  } catch (e) {
    const err = e as Error & { carbonExceptionName?: string };
    return { error: { class: err instanceof CarbonError ? (err.carbonExceptionName as string) : err.message.startsWith('NOT_IMPLEMENTED') ? 'NOT_IMPLEMENTED' : err.constructor.name, message: err.message } };
  } finally {
    CarbonImmutable.setTestNow(null);
  }
}

/** PHP exception classes considered equivalent to the TS error (Carbon wraps some natives). */
function sameError(php: string, ts: string): boolean {
  if (php === ts) return true;
  const equivalent: Record<string, string[]> = {
    DateMalformedStringException: ['InvalidFormatException'],
    InvalidArgumentException: ['InvalidArgumentException', 'InvalidFormatException', 'InvalidDateException', 'OutOfRangeException', 'UnitException', 'UnknownUnitException', 'BadComparisonUnitException', 'InvalidTimeZoneException', 'UnknownGetterException', 'UnknownSetterException', 'InvalidIntervalException'],
  };
  return equivalent[php]?.includes(ts) ?? false;
}

const files = existsSync(EXPECTED) ? readdirSync(EXPECTED).filter((f) => f.endsWith('.json') && f !== 'locale-closures.json') : [];
mkdirSync(REPORT, { recursive: true });

describe('PHP Carbon 3.16.1 compatibility fixtures', () => {
  for (const file of files) {
    const spec = JSON.parse(readFileSync(join(EXPECTED, file), 'utf8')) as { area: string; defaults: Record<string, unknown>; cases: Case[]; tzdb_version: string };
    it(`${spec.area} (${spec.cases.length} cases, tzdb ${spec.tzdb_version})`, () => {
      const mismatches: unknown[] = [];
      let pass = 0;
      for (const c of spec.cases) {
        const r = run(c, spec.defaults);
        let ok: boolean;
        if (c.expectedError) ok = !!r.error && sameError(c.expectedError.class, r.error.class);
        else ok = !r.error && same(r.actual as Json, c.expected as Json);
        if (ok) {
          pass++;
        } else {
          mismatches.push({ id: c.id, key: stableKey(spec.area, c), input: c.static ? { class: c.class, static: c.static } : { class: c.class, date: c.date, receiver: c.receiver, call: c.call ?? c.chain, settings: c.settings, locale: c.locale, testNow: c.testNow }, expected: c.expectedError ?? c.expected, actual: r.error ?? r.actual, known: known[stableKey(spec.area, c)] ?? null });
        }
      }
      writeFileSync(join(REPORT, `${spec.area}.json`), JSON.stringify({ pass, total: spec.cases.length, mismatches }, null, 1));
      const unexplained = mismatches.filter((m) => !(m as { known: string | null }).known);
      expect(unexplained.length, `${unexplained.length} unexplained mismatches (see tests/compatibility/.report/${spec.area}.json); first: ${JSON.stringify(unexplained[0])}`).toBe(0);
    }, 300_000);
  }
});
