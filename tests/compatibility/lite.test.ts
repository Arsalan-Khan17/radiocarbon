/**
 * radiocarbon/lite against the results of real PHP Carbon 3.16.1 (the fixtures of runner.test.ts).
 *
 * A case runs when lite has every method, argument and input form it uses. The others are counted by
 * reason, and the counts are pinned below: a method that disappears from lite fails the test.
 * Lite keeps milliseconds, so expected dates are cut to milliseconds before they are compared.
 */
import { describe, expect, it } from 'vitest';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { known, stableKey } from './known.js';
import { Carbon, CarbonImmutable, setDefaultTimezone } from '../../src/lite/index.js';

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
interface Case { class?: string; defaultTz?: string; testNow?: string | null; locale?: string; date?: [string, string | null]; settings?: unknown; receiver?: Json[]; call?: Json[]; chain?: Json[][]; static?: Json[]; expected?: Json; expectedError?: unknown }

/** Cases that run, by area. They only go down when lite loses something. */
const AREAS = { arithmetic: 1795, boundaries: 240, comparison: 195, creation: 33, difference: 442, format: 60, getters: 49, locale: 13616, members: 198, parse: 16, 'parse-corpus': 34, 'parse-random': 33, timezone: 5342 };
const CLASSES = { Carbon, CarbonImmutable } as Record<string, typeof CarbonImmutable>;
class Skip extends Error {}
const skip = (reason: string): never => { throw new Skip(reason); };
const subMillisecond = (text: string) => /\.\d{3}(?!000)\d{1,6}/.test(text);
const HUMAN_OPTIONS = ['other', 'syntax', 'short', 'parts', 'join', 'aUnit'];

function decode(arg: Json, cls: typeof CarbonImmutable, method: string): unknown {
  if (arg === null || typeof arg !== 'object') return arg;
  if (Array.isArray(arg)) return arg.map((x) => decode(x, cls, method));
  if ('$date' in arg) return cls.parse(arg.$date as string, arg.tz as string | null);
  const key = Object.keys(arg).find((k) => k.startsWith('$'));
  if (key) return skip(`argument ${key}`);
  if (method === 'diffForHumans') for (const k of Object.keys(arg)) if (!HUMAN_OPTIONS.includes(k)) skip(`diffForHumans option ${k}`);
  return Object.fromEntries(Object.entries(arg).map(([k, v]) => [k, decode(v, cls, method)]));
}

const encode = (v: unknown): Json => (v instanceof Carbon || v instanceof CarbonImmutable
  ? { $date: v.format('Y-m-d\\TH:i:s.vP'), tz: v.tzName(), class: v.constructor.name }
  : ((v ?? null) as Json));

function same(a: Json, b: Json): boolean {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
  if (a && b && typeof a === 'object' && typeof b === 'object') return Object.keys({ ...a, ...b }).every((k) => same((a as never)[k] ?? null, (b as never)[k] ?? null));
  return a === b;
}

/** isoFormat fixtures join many tokens with "|": the ones lite refuses are taken out on both sides. */
const REFUSED = /^(N+|y+|yo|g+|G+|YYYYY|YYYYYY|z)$/;

function run(area: string, c: Case, defaults: Case): { actual: Json; expected: Json } {
  if (c.settings) skip('settings()');
  // Carbon prints message keys for a language it does not have; lite prints English, like the full library in a browser
  if (/"(xx|\w\w_XX)"/.test(JSON.stringify([c.locale, c.chain, c.call]))) skip('language that does not exist');
  if (c.expectedError) skip('expects a PHP error');
  if (/"1900-.*"(EST|HST)"/.test(JSON.stringify([c.date, c.call]))) skip('history of EST and HST before 1950');
  if (c.receiver && c.receiver[0] === '__new') skip('constructor fixture');
  const cls = CLASSES[c.class ?? defaults.class ?? 'CarbonImmutable'] ?? skip('another class');
  const calls = c.chain ?? (c.call ? [c.call] : []);
  const target = cls as unknown as Record<string, unknown>;
  const first = c.static ?? c.receiver;
  if (first && typeof target[first[0] as string] !== 'function') skip('method not in lite');
  const names = calls.map(([m]) => (m === '__toString' ? 'toString' : (m as string)));
  for (const m of names) if (typeof (cls.prototype as unknown as Record<string, unknown>)[m] !== 'function') skip('method not in lite');
  let expected = c.expected as Json;
  if (subMillisecond(JSON.stringify([c.date, calls, first, /^(now)?$/.test(c.date?.[0] ?? '-') || calls.some((x) => x.length < 2) ? (c.testNow ?? defaults.testNow) : null])) && (typeof expected === 'number' || /^format$|Milliseconds?$/.test(names.at(-1) ?? ''))) skip('microseconds');
  if (typeof expected === 'string' && /^(toISOString|toJSON|toRfc3339String)$/.test(names.at(-1) ?? '')) expected = expected.replace(/\.(\d{3})\d{3}/, '.$1000');
  if (expected && typeof expected === 'object' && '$date' in expected) expected = { ...expected, $date: (expected.$date as string).replace(/\.(\d{3})\d{3}/, '.$1') };

  setDefaultTimezone(c.defaultTz ?? defaults.defaultTz ?? 'UTC');
  Carbon.setTestNow(null);
  const now = c.testNow === undefined ? defaults.testNow : c.testNow;
  if (now) Carbon.setTestNow(Carbon.parse(now, 'UTC'));
  Carbon.setLocale(c.locale ?? defaults.locale ?? 'en');
  const invoke = (on: unknown, m: string, args: Json[]) => (on as Record<string, (...a: unknown[]) => unknown>)[m]!(...args.map((a) => decode(a, cls, m)));
  try {
    let value: unknown = first ? invoke(cls, first[0] as string, first.slice(1)) : cls.parse(...c.date!);
    calls.forEach(([, ...args], k) => {
      // the timezone fixtures start with the abbreviation (T) and the DST flag (I), which lite refuses: the rest is compared
      if (area === 'timezone' && args[0] === 'T I e P') {
        args = ['e P'];
        expected = (expected as string).replace(/^\S+ \S+ /, '');
      }
      if (names[k] === 'isoFormat' && k === calls.length - 1 && typeof args[0] === 'string' && args[0].includes('|') && typeof expected === 'string') {
        const [tokens, results] = [args[0].split('|'), expected.split('|')];
        const keep = tokens.map((t) => !REFUSED.test(t));
        // the whole text is the context that chooses the grammatical case, so only refused tokens are emptied
        args = [tokens.map((t, i) => (keep[i] ? t : '[]')).join('|')];
        expected = results.map((r, i) => (keep[i] ? r : '')).join('|');
      }
      value = invoke(value, names[k]!, args);
    });
    return { actual: encode(value), expected };
  } catch (e) {
    if (/radiocarbon\/lite does not support/.test((e as Error).message)) skip('refused with a clear error');
    if (/Unknown or bad timezone/.test((e as Error).message)) skip('timezone that Intl does not have');
    throw e;
  }
}

describe('radiocarbon/lite against PHP Carbon 3.16.1', () => {
  const report: Record<string, { ran: number; known: number; failed: unknown[]; skipped: Record<string, number> }> = {};
  for (const [area, cases] of Object.entries(AREAS)) {
    it(area, () => {
      const spec = JSON.parse(readFileSync(join(import.meta.dirname, `../fixtures/expected/${area}.json`), 'utf8')) as { defaults: Case; cases: Case[] };
      const r = (report[area] = { ran: 0, known: 0, failed: [] as unknown[], skipped: {} as Record<string, number> });
      for (const c of spec.cases) {
        try {
          const { actual, expected } = run(area, c, spec.defaults);
          r.ran++;
          if (same(actual, expected)) continue;
          // the timezone database of the platform, or toString(): the full library differs from PHP here too
          if (known[stableKey(area, c)]) r.known++;
          else r.failed.push({ ...c, expected, actual });
        } catch (e) {
          if (e instanceof Skip) r.skipped[e.message] = (r.skipped[e.message] ?? 0) + 1;
          else { r.ran++; r.failed.push({ ...c, error: String(e) }); }
        }
      }
      mkdirSync(join(import.meta.dirname, '.report'), { recursive: true });
      writeFileSync(join(import.meta.dirname, `.report/lite-${area}.json`), JSON.stringify(r, null, 1));
      expect(r.failed.length, `first: ${JSON.stringify(r.failed[0])}`).toBe(0);
      expect(r.ran).toBeGreaterThanOrEqual(cases);
    }, 300_000);
  }
});
