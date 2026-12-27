/**
 * Packed locale messages and shared locale files, used by the build, the exports map and the tests.
 * packMessages() turns runs of flattened keys back into groups: months.0, months.1 … → months: […],
 * formats.LT … → formats: {…}. unpackMessages() in src/i18n/registry.ts is the inverse.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DATA = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src/locales/data');

export function packMessages(messages) {
  const runs = []; // [group name | null, entries]: only a contiguous run is grouped, so key order survives
  for (const [key, value] of Object.entries(messages)) {
    const dot = key.lastIndexOf('.');
    const name = dot < 0 ? null : key.slice(0, dot);
    if (name === null || name !== runs.at(-1)?.[0]) runs.push([name, []]);
    runs.at(-1)[1].push([name === null ? key : key.slice(dot + 1), value]);
  }
  const out = {};
  for (const [name, entries] of runs) {
    const group = Object.fromEntries(entries);
    // JS objects sort integer keys: a run such as 10000, 1000, 100 (ja alt_numbers_pow) must stay flat
    const ordered = Object.keys(group).every((k, i) => k === entries[i][0]);
    if (name === null) Object.assign(out, group);
    else if (!ordered || name in messages || name in out) for (const [k, v] of entries) out[`${name}.${k}`] = v;
    else out[name] = entries.every(([k], i) => k === String(i)) ? entries.map(([, v]) => v) : group;
  }
  return out;
}

/** [{ file, ids, messages }]: one entry per distinct set of messages; `file` is its shortest id. */
export function localeFiles() {
  const groups = new Map();
  for (const name of readdirSync(DATA).filter((f) => f.endsWith('.json')).sort()) {
    const { messages } = JSON.parse(readFileSync(join(DATA, name), 'utf8'));
    const key = JSON.stringify(messages);
    if (!groups.has(key)) groups.set(key, { ids: [], messages });
    groups.get(key).ids.push(name.slice(0, -5));
  }
  return [...groups.values()].map(({ ids, messages }) => ({ file: [...ids].sort((a, b) => a.length - b.length || (a < b ? -1 : 1))[0], ids, messages }));
}

/** package.json "exports" entries for locale modules: the pattern, then each id stored in another id's file. */
export function localeExports() {
  const entry = (file) => ({ types: './dist/locales/locale.d.ts', default: `./dist/locales/${file}.js` });
  const out = { './locales/*': entry('*') };
  for (const { file, ids } of localeFiles()) for (const id of ids) if (id !== file) out[`./locales/${id}`] = entry(file);
  return out;
}
