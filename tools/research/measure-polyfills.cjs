/**
 * Measures minified / gzip / brotli bundle size of the two Temporal polyfills (Milestone 1, D-01).
 *
 * Setup (in an empty scratch directory DIR):
 *   mkdir DIR/pkgs && cd DIR/pkgs && npm init -y && npm i @js-temporal/polyfill@0.5.1 temporal-polyfill@1.0.9 esbuild
 *   printf 'import { Temporal } from "@js-temporal/polyfill"; globalThis.__t = Temporal;\n' > js-temporal.mjs
 *   printf 'import { Temporal } from "temporal-polyfill"; globalThis.__t = Temporal;\n' > temporal-polyfill.mjs
 * Run:
 *   node tools/research/measure-polyfills.cjs DIR
 */
const path = require('path');
const zlib = require('zlib');
const dir = process.argv[2];
const esbuild = require(path.join(dir, 'pkgs/node_modules/esbuild'));
for (const e of ['js-temporal', 'temporal-polyfill']) {
  const r = esbuild.buildSync({ entryPoints: [path.join(dir, 'pkgs', e + '.mjs')], bundle: true, minify: true, format: 'esm', platform: 'browser', write: false });
  const b = r.outputFiles[0].contents;
  console.log(e, 'minified:', b.length, 'B  gzip-9:', zlib.gzipSync(b, { level: 9 }).length, 'B  brotli:', zlib.brotliCompressSync(b).length, 'B');
}
