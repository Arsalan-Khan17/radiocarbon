#!/usr/bin/env node
/**
 * Packs src/locales/index.json and src/data/locale-week.json into src/data/locale-index.json, the
 * compact form that goes into the main bundle:
 *   locales: ids separated by spaces; pairs: distinct [first day, min days]; week: one character per
 *   locale, the base-36 index of its pair.
 * Also writes the locale entries of package.json "exports". Checked by tests/unit/locale-index.test.ts.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localeExports } from './pack.mjs';
const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src');
const read = (f) => JSON.parse(readFileSync(join(SRC, f), 'utf8'));
const { locales } = read('locales/index.json');
const weeks = read('data/locale-week.json').locales;
const extra = Object.keys(weeks).filter((id) => !locales.includes(id));
if (extra.length > 0) throw new Error(`week data for unknown locales: ${extra}`);
const keys = [];
const week = locales.map((id) => {
  const key = JSON.stringify(weeks[id] ?? [null, null]);
  if (!keys.includes(key)) keys.push(key);
  return keys.indexOf(key).toString(36);
});
if (keys.length > 36) throw new Error('too many distinct week rules for one character');
writeFileSync(join(SRC, 'data/locale-index.json'), `${JSON.stringify({ locales: locales.join(' '), pairs: keys.map((k) => JSON.parse(k)), week: week.join('') })}\n`);
console.log(`locale index: ${locales.length} locales, ${keys.length} week rules`);

const PKG = join(SRC, '..', 'package.json');
const pkg = JSON.parse(readFileSync(PKG, 'utf8'));
const others = Object.entries(pkg.exports).filter(([k]) => !k.startsWith('./locales/'));
pkg.exports = { ...Object.fromEntries(others), ...localeExports() };
writeFileSync(PKG, `${JSON.stringify(pkg, null, 2)}\n`);
