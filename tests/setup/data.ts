/**
 * Fills the globalThis stores that dist/locales/*.js and dist/data/tz.js fill in the built package.
 * The sources have no such files beside them. The built loader is tested by npm run check:package.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LOCALE_FUNCTIONS } from '../../src/locales/functions/index.js';

const src = join(import.meta.dirname, '../../src');
const read = (file: string) => JSON.parse(readFileSync(join(src, file), 'utf8'));
const stores = globalThis as unknown as Record<symbol, unknown>;
stores[Symbol.for('radiocarbon.localeFunctions')] = { ...LOCALE_FUNCTIONS };
stores[Symbol.for('radiocarbon.localeData')] = new Map(
  readdirSync(join(src, 'locales/data')).map((file) => [file.slice(0, -5), read(`locales/data/${file}`)]),
);
stores[Symbol.for('radiocarbon.tzData')] = { data: read('data/tz.json') };
