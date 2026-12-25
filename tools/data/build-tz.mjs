#!/usr/bin/env node
/**
 * Encodes tools/data/tz-raw.json (from extract-tz.php) into the compact src/data/tz.json (D-12, WP18).
 * Zone transitions: "<a0>|<dt>.<a>,…|<offset>:<a>,…" where a = abbreviation index × 2 + DST flag, with instants as base-36 deltas in seconds;
 * zones with identical data point to the first one ("=<id>"). Zone ids elsewhere are indexes into `ids`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const raw = JSON.parse(readFileSync(join(ROOT, 'tools/data/tz-raw.json'), 'utf8'));
const ids = Object.keys(raw.zones);
const index = new Map(ids.map((id, i) => [id, i]));
const zones = {};
const seen = new Map();
for (const id of ids) {
  const z = raw.zones[id];
  let packed = '';
  if (!z.tr.length && Object.keys(z.tail).length) {
    packed = `||${Object.entries(z.tail).map(([o, [a, dst]]) => `${Number(o).toString(36)}:${(a * 2 + dst).toString(36)}`).join(',')}`;
  } else if (z.tr.length) {
    const [first, ...rest] = z.tr;
    let prev = 0;
    // abbreviation index × 2 + DST flag
    const parts = rest.map(([ts, a, , dst], i) => {
      const d = i === 0 ? ts : ts - prev;
      prev = ts;
      return `${d.toString(36)}.${(a * 2 + dst).toString(36)}`;
    });
    const tail = Object.entries(z.tail).map(([o, [a, dst]]) => `${Number(o).toString(36)}:${(a * 2 + dst).toString(36)}`).join(',');
    packed = `${(first[1] * 2 + first[3]).toString(36)}|${parts.join(',')}|${tail}`;
  }
  const prior = seen.get(packed);
  zones[id] = prior !== undefined && packed !== '' ? `=${prior}` : packed;
  if (prior === undefined && packed !== '') seen.set(packed, index.get(id));
}
const abbreviations = {};
for (const [abbr, list] of Object.entries(raw.abbreviations)) {
  abbreviations[abbr] = list.map((e) => [e.dst ? 1 : 0, e.offset, e.timezone_id === null ? -1 : index.get(e.timezone_id) ?? e.timezone_id]);
}
const out = {
  v: 1,
  php_version: raw.php_version,
  tzdb_version: raw.tzdb_version,
  ids,
  abbrs: raw.abbrs,
  zones,
  loc: Object.fromEntries(ids.filter((id) => raw.zones[id].loc).map((id) => [index.get(id), raw.zones[id].loc])),
  bc: ids.filter((id) => raw.zones[id].bc).map((id) => index.get(id)),
  abbreviations,
  fallback: raw.fallback,
  groups: Object.fromEntries(Object.entries(raw.groups).map(([name, [value, list]]) => [name, [value, list.map((id) => index.get(id) ?? id)]])),
};
const json = JSON.stringify(out);
writeFileSync(join(ROOT, 'src/data/tz.json'), json);
console.log(`src/data/tz.json: ${json.length} bytes, ${ids.length} zones (${[...Object.values(zones)].filter((z) => z.startsWith('=')).length} deduplicated)`);
