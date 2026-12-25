/**
 * Translator (Carbon 3.16.1 AbstractTranslator / LazyTranslator + Symfony TranslatorTrait message
 * selection) — TECHNICAL-DECISIONS D-13.
 *
 * - Messages are Carbon's locale files converted to flat "dot" keys (Symfony ArrayLoader semantics);
 *   closures are hand-ported functions (src/locales/functions).
 * - trans(): a closure message is called with the parameter values; otherwise Symfony's selection:
 *   explicit intervals ({0}, [2,Inf[, ]1,19]…) then pipe-separated forms indexed by Symfony's legacy
 *   per-language plural rule (getPluralizationRule) — not Intl.PluralRules.
 * - Locale names are normalised like Carbon (fr-ca → fr_CA, zh-hant → zh_Hant); unknown regional
 *   variants fall back to their language when that exists, as Carbon's setLocale() does.
 */
import { pinClassName } from '../core/classNames.js';
import { getLocaleMessages, availableLocales, isShippedLocale, type Messages } from './registry.js';
import parentsData from '../data/locale-parents.json' with { type: 'json' };
import { InvalidArgumentError, UnsupportedOperationError } from '../errors/index.js';

const PARENTS = parentsData as unknown as Record<string, string>;
const ALIASES: Record<string, string> = { me: 'sr_Latn_ME', scr: 'sh' };
const REGION_CODE_LENGTH = 2;

/** Carbon AbstractTranslator::setLocale() normalisation. */
export function normalizeLocale(locale: string): string {
  const lower = locale.toLowerCase();
  return lower.replace(/[-_]([a-z]{2,}|\d{2,})/g, (_m, part: string) => {
    const upper = part.toUpperCase();
    if (upper === 'YUE' || upper === 'ISO' || upper.length <= REGION_CODE_LENGTH) return `_${upper}`;
    return `_${part[0]?.toUpperCase()}${part.slice(1)}`;
  });
}

export const BUILTIN_DIRECTORY = 'radiocarbon:builtin';

type NodeFs = { readFileSync(p: string, e: string): string; existsSync(p: string): boolean; readdirSync(p: string): string[]; statSync(p: string): { isDirectory(): boolean } };
function nodeFs(): NodeFs | null {
  const proc = (globalThis as { process?: { getBuiltinModule?: (m: string) => unknown } }).process;
  return (proc?.getBuiltinModule?.('node:fs') as NodeFs | undefined) ?? null;
}
function assertDirectory(dir: string): void {
  const fs = nodeFs();
  if (!fs) throw new UnsupportedOperationError('Locale directories are read from the file system (Node only); use registerLocale() or setLocaleLoader() instead.');
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) throw new InvalidArgumentError(`Locale directory not found: ${dir}`);
}
/** `<dir>/<locale>.json`: either {locale, messages} (radiocarbon locale data) or a messages object. */
function readLocaleFile(dir: string, locale: string): Messages | null {
  const fs = nodeFs();
  const file = `${dir.replace(/[\\/]+$/, '')}/${locale}.json`;
  if (!fs || !/^[A-Za-z0-9_@-]+$/.test(locale) || !fs.existsSync(file)) return null;
  const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
  const messages = parsed.messages && typeof parsed.messages === 'object' ? (parsed.messages as Record<string, unknown>) : parsed;
  return flattenMessages(messages);
}
function listLocaleFiles(dir: string, prefix: string): string[] {
  const fs = nodeFs();
  if (!fs || !fs.existsSync(dir)) return [];
  const base = dir.replace(/[\\/]+$/, '');
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json') && f.startsWith(prefix)).sort().map((f) => `${base}/${f}`);
}

/** Carbon setLocale('auto'): the runtime's default locale (PHP: setlocale(LC_TIME)), best Carbon match. */
function autoLocale(available: (prefix: string) => string[]): string {
  let complete = 'en';
  try {
    complete = new Intl.DateTimeFormat().resolvedOptions().locale.replace(/-/g, '_');
  } catch {
    // no Intl: English
  }
  const language = complete.replace(/^([^_.-]+).*$/, '$1');
  const chunks = complete.split(/[_.-]+/);
  const score = (candidate: string) => {
    const other = candidate.split(/[_.-]+/);
    let total = 0;
    chunks.forEach((chunk, i) => {
      if (other[i] === undefined) total++;
      else if (other[i]?.toLowerCase() === chunk.toLowerCase()) total += 10;
    });
    return total;
  };
  const locales = available(language).sort((a, b) => score(b) - score(a));
  return locales[0] ?? 'en';
}

/** Symfony TranslatorTrait::getPluralizationRule(). */
export function pluralizationRule(numberInput: number, localeInput: string): number {
  const n = Math.abs(numberInput);
  // Carbon MessageFormatterMapper strips "_Latn"/"@latin" style script/variant parts first
  const locale = localeInput.replace(/[_@][A-Za-z][a-z]{2,}/g, '');
  const key = locale !== 'pt_BR' && locale !== 'en_US_POSIX' && locale.length > 3 ? locale.slice(0, locale.lastIndexOf('_')) : locale;
  const mod = (a: number, b: number) => Math.trunc(a) % b; // PHP % on floats truncates to int
  switch (key) {
    case 'af': case 'bn': case 'bg': case 'ca': case 'da': case 'de': case 'el': case 'en': case 'en_US_POSIX':
    case 'eo': case 'es': case 'et': case 'eu': case 'fa': case 'fi': case 'fo': case 'fur': case 'fy': case 'gl':
    case 'gu': case 'ha': case 'he': case 'hu': case 'is': case 'it': case 'ku': case 'lb': case 'ml': case 'mn':
    case 'mr': case 'nah': case 'nb': case 'ne': case 'nl': case 'nn': case 'no': case 'oc': case 'om': case 'or':
    case 'pa': case 'pap': case 'ps': case 'pt': case 'so': case 'sq': case 'sv': case 'sw': case 'ta': case 'te':
    case 'tk': case 'ur': case 'zu':
      return n == 1 ? 0 : 1;
    case 'am': case 'bh': case 'fil': case 'fr': case 'gun': case 'hi': case 'hy': case 'ln': case 'mg': case 'nso':
    case 'pt_BR': case 'ti': case 'wa':
      return n < 2 ? 0 : 1;
    case 'be': case 'bs': case 'hr': case 'ru': case 'sh': case 'sr': case 'uk':
      return mod(n, 10) == 1 && mod(n, 100) != 11 ? 0 : mod(n, 10) >= 2 && mod(n, 10) <= 4 && (mod(n, 100) < 10 || mod(n, 100) >= 20) ? 1 : 2;
    case 'cs': case 'sk':
      return n == 1 ? 0 : n >= 2 && n <= 4 ? 1 : 2;
    case 'ga':
      return n == 1 ? 0 : n == 2 ? 1 : 2;
    case 'lt':
      return mod(n, 10) == 1 && mod(n, 100) != 11 ? 0 : mod(n, 10) >= 2 && (mod(n, 100) < 10 || mod(n, 100) >= 20) ? 1 : 2;
    case 'sl':
      return mod(n, 100) == 1 ? 0 : mod(n, 100) == 2 ? 1 : mod(n, 100) == 3 || mod(n, 100) == 4 ? 2 : 3;
    case 'mk':
      return mod(n, 10) == 1 ? 0 : 1;
    case 'mt':
      return n == 1 ? 0 : n == 0 || (mod(n, 100) > 1 && mod(n, 100) < 11) ? 1 : mod(n, 100) > 10 && mod(n, 100) < 20 ? 2 : 3;
    case 'lv':
      return n == 0 ? 0 : mod(n, 10) == 1 && mod(n, 100) != 11 ? 1 : 2;
    case 'pl':
      return n == 1 ? 0 : mod(n, 10) >= 2 && mod(n, 10) <= 4 && (mod(n, 100) < 12 || mod(n, 100) > 14) ? 1 : 2;
    case 'cy':
      return n == 1 ? 0 : n == 2 ? 1 : n == 8 || n == 11 ? 2 : 3;
    case 'ro':
      return n == 1 ? 0 : n == 0 || (mod(n, 100) > 0 && mod(n, 100) < 20) ? 1 : 2;
    case 'ar':
      return n == 0 ? 0 : n == 1 ? 1 : n == 2 ? 2 : mod(n, 100) >= 3 && mod(n, 100) <= 10 ? 3 : mod(n, 100) >= 11 && mod(n, 100) <= 99 ? 4 : 5;
    default:
      return 0;
  }
}

/** PHP strtr($str, $array): longest keys first, no re-replacement. */
export function strtr(str: string, pairs: Record<string, string>): string {
  const keys = Object.keys(pairs).filter((k) => k !== '').sort((a, b) => b.length - a.length);
  if (!keys.length) return str;
  let out = '';
  let i = 0;
  outer: while (i < str.length) {
    for (const k of keys) {
      if (str.startsWith(k, i)) {
        out += pairs[k];
        i += k.length;
        continue outer;
      }
    }
    out += str[i];
    i++;
  }
  return out;
}

const INTERVAL_RE = /^(?<interval>(\{\s*(-?\d+(\.\d+)?[\s*,\s*\-?\d+(.\d+)?]*)\s*\})|(?<left_delimiter>[[\]])\s*(?<left>-Inf|-?\d+(\.\d+)?)\s*,\s*(?<right>\+?Inf|-?\d+(\.\d+)?)\s*(?<right_delimiter>[[\]]))\s*(?<message>.*?)$/s;

function stringify(v: unknown): string {
  if (v === true) return '1';
  if (v === false || v === null || v === undefined) return '';
  return String(v);
}

/** Symfony TranslatorTrait::trans() (message selection + parameter replacement). */
export function selectMessage(id: string, parameters: Record<string, unknown>, locale: string): string {
  const params: Record<string, string> = {};
  for (const [k, v] of Object.entries(parameters)) params[k] = stringify(v);
  const countRaw = parameters['%count%'];
  const isNumeric = typeof countRaw === 'number' || (typeof countRaw === 'string' && /^\s*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?\s*$/.test(countRaw));
  if (countRaw === undefined || countRaw === null || !isNumeric) return strtr(id, params);
  const number = Number(countRaw);
  let parts: string[];
  if (/^\|+$/.test(id)) parts = id.split('|');
  else parts = id.match(/(?:\|\||[^|])+/g) ?? [];
  const standard: string[] = [];
  for (const raw of parts) {
    const part = raw.split('||').join('|').trim();
    const m = INTERVAL_RE.exec(part);
    if (m && m.groups) {
      if (m[2]) {
        for (const n of (m[3] as string).split(',')) {
          if (number == Number(n)) return strtr(m.groups.message as string, params);
        }
      } else {
        const left = m.groups.left === '-Inf' ? -Infinity : Number(m.groups.left);
        const right = /^[+-]?(\d+(\.\d+)?)$/.test(m.groups.right as string) ? Number(m.groups.right) : Infinity;
        if ((m.groups.left_delimiter === '[' ? number >= left : number > left) && (m.groups.right_delimiter === ']' ? number <= right : number < right)) {
          return strtr(m.groups.message as string, params);
        }
      }
    } else {
      const named = /^\w+:\s*(.*?)$/s.exec(part);
      standard.push(named ? (named[1] as string) : part);
    }
  }
  const position = pluralizationRule(number, locale);
  if (standard[position] === undefined) {
    if (parts.length === 1 && standard[0] !== undefined) return strtr(standard[0], params);
    throw new Error(`Unable to choose a translation for "${id}" with locale "${locale}" for value "${Math.trunc(number)}".`);
  }
  return strtr(standard[position] as string, params);
}

export type MessageValue = string | number | ((...args: unknown[]) => unknown);

const singletons = new Map<string, Translator>();

/** Read-only view of a translator's messages (Symfony MessageCatalogue, "messages" domain only). */
export class MessageCatalogue {
  constructor(
    readonly locale: string,
    private readonly messages: Messages,
    private readonly fallback: MessageCatalogue | null,
  ) {}
  getLocale(): string { return this.locale; }
  getDomains(): string[] { return ['messages']; }
  all(domain: string | null = null): Record<string, Messages> | Messages {
    return domain === null ? { messages: { ...this.messages } } : domain === 'messages' ? { ...this.messages } : {};
  }
  /** Defined here or in a fallback catalogue. */
  has(id: string, domain = 'messages'): boolean {
    return this.defines(id, domain) || (this.fallback?.has(id, domain) ?? false);
  }
  /** Defined in this catalogue itself. */
  defines(id: string, domain = 'messages'): boolean {
    return domain === 'messages' && Object.prototype.hasOwnProperty.call(this.messages, id);
  }
  get(id: string, domain = 'messages'): MessageValue | string {
    if (this.defines(id, domain)) return this.messages[id] as MessageValue;
    return this.fallback ? this.fallback.get(id, domain) : id;
  }
  getFallbackCatalogue(): MessageCatalogue | null { return this.fallback; }
}

export class Translator {
  static readonly REGION_CODE_LENGTH = REGION_CODE_LENGTH;
  #locale: string;
  #messages = new Map<string, Messages>();
  #fallbacks: string[] = [];
  #globalParameters: Record<string, unknown> = {};
  #catalogues = new Map<string, MessageCatalogue>();

  #initializing = false;

  /** Carbon AbstractTranslator::initialize(): raw locale first, then setLocale() in initializing mode. */
  constructor(locale = 'en') {
    this.#locale = locale;
    this.#initializing = true;
    this.setLocale(locale);
    this.#initializing = false;
  }

  /** Carbon Translator::get(): shared instance per locale. */
  static get(locale: string | null = null): Translator {
    const key = locale || 'en';
    // Carbon remembers only the last 10 translators created
    while (singletons.size > 10) singletons.delete(singletons.keys().next().value as string);
    let t = singletons.get(key);
    if (!t) {
      t = new Translator(key);
      singletons.set(key, t);
    }
    return t;
  }

  /** Locale sources in search order (Carbon "directories"): the built-in data, then JSON folders. */
  #directories: string[] = [BUILTIN_DIRECTORY];

  #load(locale: string): boolean {
    if (this.#messages.has(locale)) return true;
    for (const dir of this.#directories) {
      const data = dir === BUILTIN_DIRECTORY ? getLocaleMessages(locale) : readLocaleFile(dir, locale);
      if (data) {
        this.#messages.set(locale, { ...data });
        return true;
      }
    }
    return false;
  }

  /**
   * Carbon getDirectories(): where locales are looked up, in order. `radiocarbon:builtin` is the
   * package's own data; other entries are folders of `<locale>.json` files (Node only).
   */
  getDirectories(): string[] {
    return [...this.#directories];
  }

  setDirectories(directories: string[]): this {
    for (const d of directories) if (d !== BUILTIN_DIRECTORY) assertDirectory(d);
    this.#directories = [...directories];
    return this;
  }

  addDirectory(directory: string): this {
    if (directory !== BUILTIN_DIRECTORY) assertDirectory(directory);
    this.#directories.push(directory);
    return this;
  }

  removeDirectory(directory: string): this {
    this.#directories = this.#directories.filter((d) => d !== directory);
    return this;
  }

  /** Carbon getLocalesFiles(): the locale files of the directories (built-in ids as `radiocarbon:builtin/<id>`). */
  getLocalesFiles(prefix = ''): string[] {
    const out: string[] = [];
    for (const dir of this.#directories) {
      if (dir === BUILTIN_DIRECTORY) out.push(...availableLocales(prefix).map((id) => `${BUILTIN_DIRECTORY}/${id}`));
      else out.push(...listLocaleFiles(dir, prefix));
    }
    return out;
  }

  /** Symfony addResource('array', messages, locale): merges messages into a locale. */
  addResource(locale: string, messages: Record<string, unknown>): void {
    this.setMessages(locale, messages as Messages);
  }

  getLocale(): string {
    return this.#locale;
  }

  /** Carbon AbstractTranslator::setLocale(): normalisation, "auto", aliases, macro-language fallback. */
  setLocale(localeInput: string): void {
    const previous = this.#locale;
    if (previous === localeInput && this.#messages.has(localeInput)) return;
    let locale = normalizeLocale(localeInput);
    if (previous === locale && this.#messages.has(locale)) return;
    singletons.delete(previous);
    if (locale === 'auto') locale = autoLocale(this.getAvailableLocales.bind(this));
    if (ALIASES[locale]) locale = ALIASES[locale] as string;
    // a regional tag without a Carbon file (ex: en_XX) loads its macro language first, as a fallback
    if (locale.includes('_') && !isShippedLocale(locale)) {
      const macro = locale.replace(/^([^_]+).*$/, '$1');
      if (this.#load(macro)) this.#locale = macro;
    }
    if (!this.#load(locale) && !this.#initializing) return;
    this.#locale = locale;
  }

  getFallbackLocales(): string[] {
    return [...this.#fallbacks];
  }

  /**
   * Symfony Translator::setFallbackLocales(): only records the locales. Their messages are not
   * loaded (measured: a fallback contributes nothing until its messages are loaded, for example
   * through setLocale() or setMessages(); Carbon's locale(...fallbacks) and setFallbackLocale() copy them).
   */
  setFallbackLocales(locales: string[]): void {
    this.#fallbacks = [...locales];
  }

  /** Symfony LocaleFallbackProvider::computeFallbackLocales(). */
  computeFallbackLocales(locale: string): string[] {
    const out: string[] = [];
    let current: string | null = locale;
    while (current) {
      const parent: string | undefined = PARENTS[current];
      if (parent) current = parent !== 'root' ? parent : null;
      else {
        const i = Math.max(current.lastIndexOf('_'), current.lastIndexOf('-'));
        current = i > 0 ? current.slice(0, i) : null;
      }
      if (current !== null && !out.includes(current)) out.push(current);
    }
    for (const f of this.#fallbacks) if (f !== locale && !out.includes(f)) out.push(f);
    return out;
  }

  /**
   * Carbon LazyTranslator::getFromCatalogue(catalogue, id, domain): the message in the catalogue, then
   * in its fallback catalogues, else the id. TS extension: a locale (or null for the current one) in
   * place of the catalogue reads the live messages with the same fallback chain.
   */
  getFromCatalogue(catalogue: MessageCatalogue | string | null, id: string, domain = 'messages'): MessageValue | string {
    if (catalogue instanceof MessageCatalogue) return catalogue.get(id, domain);
    const loc = catalogue ?? this.#locale;
    const own = this.#messages.get(loc);
    if (own && Object.prototype.hasOwnProperty.call(own, id)) return own[id] as MessageValue;
    for (const fb of this.computeFallbackLocales(loc)) {
      const m = this.#messages.get(fb);
      if (m && Object.prototype.hasOwnProperty.call(m, id)) return m[id] as MessageValue;
    }
    return id;
  }

  /** Translate `id` (closure messages are called with the parameter values, like Carbon). */
  trans(id: string | null, parameters: Record<string, unknown> = {}, _domain: string | null = null, locale: string | null = null): string {
    if (id === null || id === '') return '';
    const loc = locale ?? this.#locale;
    const format = this.getFromCatalogue(loc, id);
    if (typeof format === 'function') {
      // Carbon AbstractTranslator::translate(): values in order, padded with null up to the required count
      const values = Object.values(parameters);
      return stringify(format(...values, ...Array.from({ length: Math.max(0, format.length - values.length) }, () => null)));
    }
    // Symfony Translator::trans(): `$parameters += $globalParameters`
    const merged = { ...parameters };
    for (const [k, v] of Object.entries(this.#globalParameters)) if (!(k in merged)) merged[k] = v;
    return selectMessage(typeof format === 'string' ? format : String(format), merged, loc);
  }

  addGlobalParameter(id: string, value: string | number): void {
    this.#globalParameters[id] = value;
  }

  getGlobalParameters(): Record<string, unknown> {
    return { ...this.#globalParameters };
  }

  /** Catalogue of a locale with its fallback chain (Symfony: one catalogue per fallback, empty when not loaded). */
  getCatalogue(locale: string | null = null): MessageCatalogue {
    const loc = locale || this.#locale;
    let fallback: MessageCatalogue | null = null;
    for (const fb of this.computeFallbackLocales(loc).reverse()) {
      fallback = new MessageCatalogue(fb, this.#messages.get(fb) ?? {}, fallback);
    }
    const catalogue = new MessageCatalogue(loc, this.#messages.get(loc) ?? {}, fallback);
    this.#catalogues.set(loc, catalogue);
    return catalogue;
  }

  getCatalogues(): MessageCatalogue[] {
    return [...this.#catalogues.values()];
  }

  getMessages(): Record<string, Messages>;
  getMessages(locale: string): Messages;
  getMessages(locale?: string): Record<string, Messages> | Messages {
    if (locale === undefined) return Object.fromEntries(this.#messages);
    return this.#messages.get(locale) ?? {};
  }

  setMessages(locale: string, messages: Messages): this {
    this.#load(locale);
    this.#messages.set(locale, { ...this.#messages.get(locale), ...flattenMessages(messages) });
    return this;
  }

  setTranslations(messages: Messages): this {
    return this.setMessages(this.#locale, messages);
  }

  resetMessages(locale: string | null = null): boolean {
    if (locale === null) {
      this.#messages.clear();
      return true;
    }
    this.#messages.delete(locale);
    return this.#load(locale);
  }

  getAvailableLocales(prefix = ''): string[] {
    const fromFiles = this.getLocalesFiles(prefix).map((f) => f.slice(f.lastIndexOf('/') + 1).replace(/\.json$/, ''));
    return [...new Set([...fromFiles, ...[...this.#messages.keys()].filter((l) => l.startsWith(prefix))])];
  }
}

/** Flattens nested message objects with "." like Symfony's ArrayLoader (arrays become .0, .1 …). */
export function flattenMessages(messages: Record<string, unknown>, prefix = ''): Messages {
  const out: Messages = {};
  for (const [k, v] of Object.entries(messages)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === 'object' && !(typeof v === 'function')) Object.assign(out, flattenMessages(v as Record<string, unknown>, key));
    else if (v !== null && v !== undefined) out[key] = v as MessageValue;
  }
  return out;
}

pinClassName(Translator, 'Translator');
pinClassName(MessageCatalogue, 'MessageCatalogue');
