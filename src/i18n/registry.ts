/**
 * Locale data registry (TECHNICAL-DECISIONS D-13).
 *
 * Locale data = Carbon's locale file converted to JSON by tools/locales/convert.php, with closure
 * references {"$fn": "<locale>:<line>"} resolved to the hand-ported functions.
 * - "en" is bundled.
 * - Other locales: registerLocale(data), `import 'radiocarbon/locales/fr'` (bundlers / browsers; the
 *   module stores its data in a globalThis registry shared by every copy of the library), or
 *   on Node the same module is loaded synchronously on first use. The module also carries the
 *   locale's ported functions, so an application bundle only contains those of the locales it uses.
 * - setLocaleLoader(fn) installs a custom synchronous loader.
 */
import enData from '../locales/data/en.json' with { type: 'json' };
import indexData from '../data/locale-index.json' with { type: 'json' };
import { fns as enFunctions } from '../locales/functions/en.js';
import type { LocaleFunctions } from '../locales/functions/types.js';
import { requireBeside } from '../core/nodeRequire.js';
import { normalizeLocale, type MessageValue } from './Translator.js';

export type Messages = Record<string, MessageValue>;

export interface LocaleData {
  locale: string;
  messages: Record<string, unknown>;
}

const resolved = new Map<string, Messages>();
/** A shipped locale as its module stores it: lists and groups are nested (tools/locales/pack.mjs). */
interface PackedLocale { packed: Record<string, unknown> }
/**
 * Shared by every copy of the library (ESM/CJS builds, native entry); locale modules write here.
 * The key names the format: versions up to 1.0.1 use another one and cannot read packed data.
 */
const GLOBAL_KEY = Symbol.for('radiocarbon.locales.2');
const shared = (): Map<string, LocaleData | PackedLocale> => {
  const g = globalThis as unknown as Record<symbol, Map<string, LocaleData | PackedLocale> | undefined>;
  return (g[GLOBAL_KEY] ??= new Map());
};
/** months: [a, b] → months.0, months.1; formats: {LT} → formats.LT. References ({$fn}, {$float}) stay. */
export function unpackMessages(packed: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(packed)) {
    if (value === null || typeof value !== 'object' || '$fn' in value || '$float' in value) out[key] = value;
    else for (const [k, v] of Object.entries(value)) out[`${key}.${k}`] = v;
  }
  return out;
}
/** Ported closures by "<locale>:<line>". Only English is bundled; each locale module adds its own. */
const FUNCTIONS_KEY = Symbol.for('radiocarbon.localeFunctions');
const localeFunctions = (): LocaleFunctions => {
  const g = globalThis as unknown as Record<symbol, LocaleFunctions | undefined>;
  return (g[FUNCTIONS_KEY] ??= {});
};
Object.assign(localeFunctions(), enFunctions);
const KNOWN = new Set<string>(indexData.locales.split(' '));
const SHIPPED = new Set<string>(KNOWN);
let customLoader: ((locale: string) => LocaleData | null) | null = null;

function resolveFns(messages: Record<string, unknown>): Messages {
  const out: Messages = {};
  for (const [k, v] of Object.entries(messages)) {
    if (v !== null && typeof v === 'object' && '$fn' in (v as object)) {
      const id = (v as { $fn: string }).$fn;
      const fn = localeFunctions()[id];
      if (fn) out[k] = fn as MessageValue;
      // a closure without a port is left out (key then falls back), never faked
    } else if (v !== null && typeof v === 'object' && '$float' in (v as object)) {
      out[k] = (v as { $float: string }).$float === 'INF' ? Infinity : -Infinity;
    } else {
      out[k] = v as MessageValue;
    }
  }
  return out;
}

/** Registers locale data (e.g. from `radiocarbon/locales/<id>` modules or custom locales). */
export function registerLocale(input: LocaleData): void {
  // custom ids are stored the way setLocale()/locale() will ask for them (xx_TEST → xx_Test, fr-ch → fr_CH);
  // Carbon's own ids are kept verbatim (some, like en_US_POSIX, do not survive normalisation)
  const id = SHIPPED.has(input.locale) ? input.locale : normalizeLocale(input.locale);
  const data = id === input.locale ? input : { ...input, locale: id };
  resolved.set(id, resolveFns(data.messages));
  KNOWN.add(id);
  shared().set(id, data);
}

/** Installs a synchronous loader used for locales not registered yet. */
export function setLocaleLoader(loader: ((locale: string) => LocaleData | null) | null): void {
  customLoader = loader;
}

function fromStore(locale: string): LocaleData | null {
  const data = shared().get(locale);
  if (!data) return null;
  return 'packed' in data ? { locale, messages: unpackMessages(data.packed) } : data;
}

function nodeLoad(locale: string): LocaleData | null {
  return requireBeside('./locales/load.cjs', locale) ? fromStore(locale) : null;
}

registerLocale(enData as unknown as LocaleData);

/** Messages of a locale (registering it on demand when a loader can provide it), or null. */
export function getLocaleMessages(locale: string): Messages | null {
  const have = resolved.get(locale);
  if (have) return have;
  if (!/^[A-Za-z0-9_@-]+$/.test(locale)) return null;
  const data = fromStore(locale) ?? customLoader?.(locale) ?? (KNOWN.has(locale) ? nodeLoad(locale) : null);
  if (!data) return null;
  registerLocale(data);
  return resolved.get(locale) ?? null;
}

/** Carbon getInternallySupportedLocales(): the locale files shipped with Carbon 3.16.1. */
export function isShippedLocale(locale: string): boolean {
  return SHIPPED.has(locale);
}

/** Whether data for the locale exists (registered or shipped). */
export function hasLocale(locale: string): boolean {
  const has = (id: string) => resolved.has(id) || KNOWN.has(id) || shared().has(id);
  return has(locale) || has(normalizeLocale(locale));
}

/** Locales shipped with the package or registered, filtered by prefix. */
export function availableLocales(prefix = ''): string[] {
  return [...new Set([...KNOWN, ...shared().keys()])].filter((l) => l.startsWith(prefix)).sort();
}
