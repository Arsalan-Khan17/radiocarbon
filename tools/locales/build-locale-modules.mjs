#!/usr/bin/env node
/**
 * Post-build step: ships locale data (TECHNICAL-DECISIONS D-13) and the timezone dataset (D-12).
 * - dist/locales/<id>.js: registers the locale's messages and its ported functions
 * - dist/data/tz.js: registers the timezone dataset
 * Each is a plain script without imports or exports that writes to a globalThis store shared by every
 * copy of the library. One file therefore serves `import`, `require()`, bundlers and the Node loader;
 * the package.json beside it ("type": "commonjs") lets require() read it on every Node version.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC = join(ROOT, 'src/locales/data');
const FUNCTIONS = join(ROOT, 'src/locales/functions');
const OUT = join(ROOT, 'dist/locales');
const SCRIPT_PACKAGE = '{"type":"commonjs"}\n';
mkdirSync(OUT, { recursive: true });

/** "<locale>" of a "<locale>:<line>" id → minified code that adds that file's functions to the store. */
const functionCode = new Map();
for (const file of readdirSync(FUNCTIONS).filter((f) => f.endsWith('.ts') && !['index.ts', 'types.ts'].includes(f))) {
  const id = file.slice(0, -3);
  const { outputFiles } = await build({
    stdin: { contents: `import { fns } from './${file}'; Object.assign(globalThis[Symbol.for('radiocarbon.localeFunctions')] ??= {}, fns);`, resolveDir: FUNCTIONS, loader: 'ts' },
    bundle: true, minify: true, charset: 'utf8', format: 'iife', target: 'es2022', write: false,
  });
  functionCode.set(id, outputFiles[0].text.trim());
}

let n = 0;
for (const file of readdirSync(SRC).filter((f) => f.endsWith('.json'))) {
  const id = file.slice(0, -5);
  const data = JSON.parse(readFileSync(join(SRC, file), 'utf8')); // fail the build on a broken file
  const owners = new Set(Object.values(data.messages).filter((v) => v?.$fn).map((v) => v.$fn.split(':')[0]));
  const code = [...owners].map((owner) => {
    if (!functionCode.has(owner)) throw new Error(`${file}: no ported functions for "${owner}"`);
    return `${functionCode.get(owner)}\n`;
  });
  writeFileSync(join(OUT, `${id}.js`), `${code.join('')}(globalThis[Symbol.for('radiocarbon.localeData')]??=new Map).set(${JSON.stringify(id)},${JSON.stringify(data)});\n`);
  n++;
}
writeFileSync(join(OUT, 'package.json'), SCRIPT_PACKAGE);
writeFileSync(join(OUT, 'locale.d.ts'), '// Registers a locale as a side effect.\nexport {};\n');
console.log(`locales: ${n} modules`);

const DATA = join(ROOT, 'dist/data');
mkdirSync(DATA, { recursive: true });
const tz = JSON.parse(readFileSync(join(ROOT, 'src/data/tz.json'), 'utf8'));
writeFileSync(join(DATA, 'tz.js'), `(globalThis[Symbol.for('radiocarbon.tzData')]??={}).data=${JSON.stringify(tz)};\n`);
writeFileSync(join(DATA, 'package.json'), SCRIPT_PACKAGE);
writeFileSync(join(DATA, 'tz.d.ts'), '// Registers the PHP timezone dataset (abbreviations, locations, identifier lists) as a side effect.\nexport {};\n');
console.log('timezone dataset: dist/data/tz.js');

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
