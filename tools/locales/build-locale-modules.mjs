#!/usr/bin/env node
/**
 * Post-build step: ships locale data (TECHNICAL-DECISIONS D-13) and the timezone dataset (D-12).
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

// timezone dataset (D-12): dist/data/tz.json for the Node loader, radiocarbon/data/tz for other runtimes
const DATA = join(ROOT, 'dist/data');
mkdirSync(DATA, { recursive: true });
const tzJson = readFileSync(join(ROOT, 'src/data/tz.json'), 'utf8');
JSON.parse(tzJson);
copyFileSync(join(ROOT, 'src/data/tz.json'), join(DATA, 'tz.json'));
const tzBody = `const k = Symbol.for('radiocarbon.tzData');\n(globalThis[k] ??= {}).data = ${tzJson};\n`;
writeFileSync(join(DATA, 'tz.js'), `${tzBody}export {};\n`);
writeFileSync(join(DATA, 'tz.cjs'), `'use strict';\n${tzBody}`);
writeFileSync(join(DATA, 'tz.d.ts'), '// Registers the PHP timezone dataset (abbreviations, locations, identifier lists) as a side effect.\nexport {};\n');
console.log('timezone dataset: dist/data/tz.{json,js,cjs}');

// radiocarbon/testing: wrappers over the main entry, so they share its default factory in ESM and CJS
// (the same functions as src/testing.ts, whose declarations tsc emits as dist/testing.d.ts)
const testingBody = (factory) => `
function travelTo(date) { ${factory}.getDefaultInstance().setTestNow(date); }
function travelBack() { ${factory}.getDefaultInstance().setTestNow(null); }
function withTestNow(date, callback) { return ${factory}.getDefaultInstance().withTestNow(date, callback); }
`;
writeFileSync(join(ROOT, 'dist/testing.js'), `import { FactoryImmutable } from './index.js';\n${testingBody('FactoryImmutable')}export { travelTo, travelBack, withTestNow };\n`);
writeFileSync(join(ROOT, 'dist/testing.cjs'), `'use strict';\nconst { FactoryImmutable } = require('./index.cjs');\n${testingBody('FactoryImmutable')}module.exports = { travelTo, travelBack, withTestNow };\n`);
console.log('testing entry: dist/testing.{js,cjs}');

// CommonJS type declarations: every .d.ts gets a .d.cts twin whose relative imports point at .cjs
// (TypeScript reads .d.ts as ESM in a "type": "module" package, which misleads require() users)
import { readdirSync as listDir, statSync as statOf } from 'node:fs';
let dcts = 0;
const walkTypes = (dir) => {
  for (const name of listDir(dir)) {
    const full = join(dir, name);
    if (statOf(full).isDirectory()) walkTypes(full);
    else if (name.endsWith('.d.ts')) {
      // relative specifiers in imports, re-exports, import() types and `declare module` augmentations
      const src = readFileSync(full, 'utf8').replace(/((?:from|import|declare module)\s*\(?\s*['"])(\.{1,2}\/[^'"]+?)\.js(['"])/g, '$1$2.cjs$3');
      writeFileSync(full.replace(/\.d\.ts$/, '.d.cts'), src);
      dcts++;
    }
  }
};
walkTypes(join(ROOT, 'dist'));
console.log(`CommonJS declarations: ${dcts} .d.cts files`);
