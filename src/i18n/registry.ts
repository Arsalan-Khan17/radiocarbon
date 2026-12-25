/**
 * Locale data registry (TECHNICAL-DECISIONS D-13).
 *
 * Locale data = Carbon's locale file converted to JSON by tools/locales/convert.php, with closure
 * references {"$fn": "<locale>:<line>"} resolved to the hand-ported functions.
 * - "en" is bundled.
 * - Other locales: registerLocale(data), `import 'radiocarbon/locales/fr'` (bundlers / browsers; the
 *   module stores its data in a globalThis registry shared by every copy of the library), or
 *   on Node the JSON files are read synchronously on first use (process.getBuiltinModule('node:fs')).
 * - setLocaleLoader(fn) installs a custom synchronous loader.
 */
import enData from '../locales/data/en.json' with { type: 'json' };
import indexData from '../locales/index.json' with { type: 'json' };
import { LOCALE_FUNCTIONS } from '../locales/functions/index.js';
import { normalizeLocale, type MessageValue } from './Translator.js';

export type Messages = Record<string, MessageValue>;

export interface LocaleData {
  locale: string;
  messages: Record<string, unknown>;
}

const resolved = new Map<string, Messages>();
/** Shared by every copy of the library (ESM/CJS builds, native entry); locale modules write here. */
const GLOBAL_KEY = Symbol.for('radiocarbon.localeData');
const shared = (): Map<string, LocaleData> => {
  const g = globalThis as unknown as Record<symbol, Map<string, LocaleData> | undefined>;
  return (g[GLOBAL_KEY] ??= new Map());
};
const KNOWN = new Set<string>((indexData as { locales: string[] }).locales);
const SHIPPED = new Set<string>(KNOWN);
let customLoader: ((locale: string) => LocaleData | null) | null = null;

function resolveFns(messages: Record<string, unknown>): Messages {
  const out: Messages = {};
  for (const [k, v] of Object.entries(messages)) {
    if (v !== null && typeof v === 'object' && '$fn' in (v as object)) {
      const id = (v as { $fn: string }).$fn;
      const fn = LOCALE_FUNCTIONS[id];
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

function nodeLoad(locale: string): LocaleData | null {
  const proc = (globalThis as { process?: { getBuiltinModule?: (m: string) => unknown } }).process;
  const fs = proc?.getBuiltinModule?.('node:fs') as { readFileSync(p: string | URL, e: string): string; existsSync(p: string | URL): boolean } | undefined;
  if (!fs) return null;
  const candidates: Array<string | URL> = [];
  try {
    candidates.push(new URL(`../locales/data/${locale}.json`, import.meta.url));
    candidates.push(new URL(`./locales/data/${locale}.json`, import.meta.url));
  } catch {
    // import.meta.url unavailable (CJS): try relative to cwd-independent __dirname
  }
  const dirname = (globalThis as { __dirname?: string }).__dirname;
  if (dirname) candidates.push(`${dirname}/locales/data/${locale}.json`);
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return JSON.parse(fs.readFileSync(c, 'utf8')) as LocaleData;
    } catch {
      // try next
    }
  }
  return null;
}

registerLocale(enData as unknown as LocaleData);

/** Messages of a locale (registering it on demand when a loader can provide it), or null. */
export function getLocaleMessages(locale: string): Messages | null {
  const have = resolved.get(locale);
  if (have) return have;
  if (!/^[A-Za-z0-9_@-]+$/.test(locale)) return null;
  const data = shared().get(locale) ?? customLoader?.(locale) ?? (KNOWN.has(locale) ? nodeLoad(locale) : null);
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
