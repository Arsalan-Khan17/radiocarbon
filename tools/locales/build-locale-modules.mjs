#!/usr/bin/env node
/**
 * Post-build step: ships locale data with the package (TECHNICAL-DECISIONS D-13).
 * - dist/locales/data/<id>.json — read synchronously by the Node loader on first use of a locale
 * - dist/locales/<id>.js / .cjs — `import 'radiocarbon/locales/<id>'` registers the locale
 *   (bundlers, browsers, runtimes without node:fs); data is inlined into a globalThis store shared by
 *   every copy of the library, closures resolve to the functions bundled in the main entry.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC = join(ROOT, 'src/locales/data');
const OUT = join(ROOT, 'dist/locales');
mkdirSync(join(OUT, 'data'), { recursive: true });
let n = 0;
for (const file of readdirSync(SRC).filter((f) => f.endsWith('.json'))) {
  const id = file.slice(0, -5);
  const json = readFileSync(join(SRC, file), 'utf8');
  JSON.parse(json); // fail the build on a broken file
  copyFileSync(join(SRC, file), join(OUT, 'data', file));
  // no import of the library: the data goes to the globalThis store read by src/i18n/registry.ts
  const body = `const k = Symbol.for('radiocarbon.localeData');\n(globalThis[k] ??= new Map()).set(${JSON.stringify(id)}, ${json});\n`;
  writeFileSync(join(OUT, `${id}.js`), `${body}export {};\n`);
  writeFileSync(join(OUT, `${id}.cjs`), `'use strict';\n${body}`);
  n++;
}
writeFileSync(join(OUT, 'locale.d.ts'), '// Registers a locale as a side effect.\nexport {};\n');
console.log(`locales: ${n} modules + data files`);
