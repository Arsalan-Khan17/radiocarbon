/**
 * Fills the globalThis stores that dist/locales/*.js (packed the same way) and dist/data/tz.js fill in the built package.
 * The sources have no such files beside them. The built loader is tested by npm run check:package.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { localeFiles, packMessages } from '../../tools/locales/pack.mjs';
import { LOCALE_FUNCTIONS } from '../../src/locales/functions/index.js';

const src = join(import.meta.dirname, '../../src');
const read = (file: string) => JSON.parse(readFileSync(join(src, file), 'utf8'));
const stores = globalThis as unknown as Record<symbol, unknown>;
stores[Symbol.for('radiocarbon.localeFunctions')] = { ...LOCALE_FUNCTIONS };
stores[Symbol.for('radiocarbon.locales.2')] = new Map(
  localeFiles().flatMap(({ ids, messages }) => ids.map((id) => [id, { packed: packMessages(messages) }] as const)),
);
stores[Symbol.for('radiocarbon.tzData')] = { data: read('data/tz.json') };
