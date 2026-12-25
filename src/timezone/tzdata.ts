/**
 * PHP timezone datasets (TECHNICAL-DECISIONS D-12, WP18): abbreviations by instant, PHP's abbreviation
 * list, locations, identifier groups and the offset → zone fallback table, all extracted from PHP
 * (tools/data/extract-tz.php → build-tz.mjs → src/data/tz.json).
 *
 * The data (~300 KB) is not in the main bundle. Node reads it on first use; elsewhere
 * `import 'radiocarbon/data/tz'` stores it in a globalThis registry shared by every copy of the library.
 * Without it, format('T') falls back to Intl and the list/location methods throw
 * UnsupportedOperationError — never invented values.
 */

import { UnsupportedOperationError } from '../errors/index.js';

export interface TzData {
  v: 1;
  php_version: string;
  tzdb_version: string;
  ids: string[];
  abbrs: string[];
  zones: Record<string, string>;
  loc: Record<string, [string, number, number, string]>;
  bc: number[];
  abbreviations: Record<string, Array<[0 | 1, number, number | string]>>;
  fallback: Record<string, string>;
  groups: Record<string, [number, Array<number | string>]>;
}

const KEY = Symbol.for('radiocarbon.tzData');
type Store = { data?: TzData | null };
const store = (): Store => {
  const g = globalThis as unknown as Record<symbol, Store | undefined>;
  return (g[KEY] ??= {});
};

let attempted = false;

function nodeLoad(): TzData | null {
  const proc = (globalThis as { process?: { getBuiltinModule?: (m: string) => unknown } }).process;
  const fs = proc?.getBuiltinModule?.('node:fs') as { readFileSync(p: URL, e: string): string; existsSync(p: URL): boolean } | undefined;
  if (!fs) return null;
  const candidates: URL[] = [];
  try {
    candidates.push(new URL('../data/tz.json', import.meta.url), new URL('./data/tz.json', import.meta.url));
  } catch {
    return null;
  }
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return JSON.parse(fs.readFileSync(c, 'utf8')) as TzData;
    } catch {
      // try the next location
    }
  }
  return null;
}

/** The dataset, or null when it is not available in this runtime. */
export function tzData(): TzData | null {
  const s = store();
  if (s.data) return s.data;
  if (!attempted) {
    attempted = true;
    const loaded = nodeLoad();
    if (loaded) s.data = loaded;
  }
  return s.data ?? null;
}

/** Registers the dataset (what `radiocarbon/data/tz` does). */
export function registerTzData(data: TzData): void {
  store().data = data;
  decoded.clear();
  lowerIds = null;
}

interface Decoded {
  first: [string, boolean];
  ts: number[];
  abbr: Array<[string, boolean]>;
  tail: Map<number, [string, boolean]>;
}
const decoded = new Map<string, Decoded | null>();
let lowerIds: Map<string, string> | null = null;

/** PHP identifiers are case-insensitive (`asia/karachi` works): canonical id or null. */
export function canonicalZoneId(id: string): string | null {
  const d = tzData();
  if (!d) return null;
  if (d.zones[id] !== undefined) return id;
  lowerIds ??= new Map(d.ids.map((z) => [z.toLowerCase(), z]));
  return lowerIds.get(id.toLowerCase()) ?? null;
}

function decode(id: string): Decoded | null {
  const hit = decoded.get(id);
  if (hit !== undefined) return hit;
  const d = tzData();
  let packed = d?.zones[id];
  if (d && packed?.startsWith('=')) packed = d.zones[d.ids[Number(packed.slice(1))] as string];
  let result: Decoded | null = null;
  if (d && packed) {
    const [first = '', list = '', tail = ''] = packed.split('|');
    const entry = (code: string): [string, boolean] => {
      const n = parseInt(code, 36);
      return [d.abbrs[n >> 1] as string, (n & 1) === 1];
    };
    const ts: number[] = [];
    const abbr: Array<[string, boolean]> = [];
    let t = 0;
    list.split(',').filter(Boolean).forEach((item, i) => {
      const [delta, a] = item.split('.');
      t = i === 0 ? parseInt(delta as string, 36) : t + parseInt(delta as string, 36);
      ts.push(t);
      abbr.push(entry(a as string));
    });
    const tailMap = new Map<number, [string, boolean]>();
    for (const e of tail.split(',').filter(Boolean)) {
      const [o, a] = e.split(':');
      tailMap.set(parseInt(o as string, 36), entry(a as string));
    }
    result = { first: first === '' ? ['', false] : entry(first), ts, abbr, tail: tailMap };
  }
  decoded.set(id, result);
  return result;
}

/**
 * PHP's abbreviation and DST flag for an identifier zone at an instant, or null when the dataset (or the
 * zone) is unavailable. After the last explicit transition (2037) the zone's repeating rule decides, by offset.
 */
export function zoneStateAt(zoneId: string, epochSeconds: number, offsetSeconds: number): [string, boolean] | null {
  const id = canonicalZoneId(zoneId);
  if (!id) return null;
  const z = decode(id);
  if (!z) return null;
  if (z.ts.length === 0 || epochSeconds >= (z.ts[z.ts.length - 1] as number)) {
    const byOffset = z.tail.get(offsetSeconds);
    if (byOffset !== undefined) return byOffset;
    if (z.ts.length === 0) return null;
  }
  if (epochSeconds < (z.ts[0] as number)) return z.first;
  let lo = 0;
  let hi = z.ts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((z.ts[mid] as number) <= epochSeconds) lo = mid;
    else hi = mid - 1;
  }
  return z.abbr[lo] as [string, boolean];
}

/** PHP format('T') for an identifier zone at an instant (null without the dataset). */
export function abbreviationAt(zoneId: string, epochSeconds: number, offsetSeconds: number): string | null {
  return zoneStateAt(zoneId, epochSeconds, offsetSeconds)?.[0] ?? null;
}

export function requireTzData(feature: string): TzData {
  const d = tzData();
  if (!d) {
    throw new UnsupportedOperationError(`${feature} needs the timezone dataset: it loads automatically on Node; elsewhere add \`import 'radiocarbon/data/tz'\`.`);
  }
  return d;
}
