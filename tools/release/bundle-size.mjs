#!/usr/bin/env node
/**
 * Bundle-size report (M6, WP20): what an application bundle costs, measured with esbuild (minified,
 * browser platform, ESM) from the built dist/. Writes docs/bundle-size.md. Run after `npm run build`.
 */
import { build } from 'esbuild';
import { gzipSync, brotliCompressSync } from 'node:zlib';
import { writeFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const LITE_LIMIT = 9 * 1024; // gzip: `npm run size` fails above it
const cases = [
  ['`radiocarbon/lite`', `import { CarbonImmutable } from './dist/lite/index.js'; console.log(CarbonImmutable.now().toDateString());`, [], LITE_LIMIT],
  ['`radiocarbon/lite` with French', `import { CarbonImmutable } from './dist/lite/index.js'; import './dist/locales/fr.js'; console.log(CarbonImmutable.now().locale('fr').isoFormat('LLLL'));`, []],
  ['`import { CarbonImmutable }` (main entry, polyfill included)', `import { CarbonImmutable } from './dist/index.js'; console.log(CarbonImmutable.now().toDateString());`, []],
  ['same, `temporal-polyfill` external (native Temporal or shared polyfill)', `import { CarbonImmutable } from './dist/index.js'; console.log(CarbonImmutable.now().toDateString());`, ['temporal-polyfill', 'temporal-polyfill/*']],
  ['`radiocarbon/native` (no polyfill at all)', `import { CarbonImmutable } from './dist/native.js'; console.log(CarbonImmutable.now().toDateString());`, []],
  ['one extra locale (`radiocarbon/locales/fr`)', `import './dist/locales/fr.js';`, []],
  ['timezone dataset (`radiocarbon/data/tz`)', `import './dist/data/tz.js';`, []],
];
const kb = (n) => `${(n / 1024).toFixed(1)} KiB`;
const rows = [];
for (const [label, code, external, limit = Infinity] of cases) {
  const out = await build({ stdin: { contents: code, resolveDir: ROOT, sourcefile: 'entry.js' }, bundle: true, minify: true, format: 'esm', platform: 'browser', write: false, external, logLevel: 'silent' });
  const bytes = out.outputFiles[0].contents;
  const size = gzipSync(bytes, { level: 9 }).length;
  if (size > limit) {
    console.error(`${label} is ${kb(size)} gzipped, over its limit of ${kb(limit)}`);
    process.exitCode = 1;
  }
  rows.push(`| ${label} | ${kb(bytes.length)} | ${kb(size)} | ${kb(brotliCompressSync(bytes).length)} |`);
}
const esbuildVersion = JSON.parse(readFileSync(join(ROOT, 'node_modules/esbuild/package.json'), 'utf8')).version;
const md = `# Bundle size

Measured by \`tools/release/bundle-size.mjs\` for radiocarbon ${pkg.version} (esbuild ${esbuildVersion}, \`minify\`, \`platform: browser\`, ESM). Regenerate after \`npm run build\`.

| What is imported | Minified | gzip -9 | brotli |
|---|---|---|---|
${rows.join('\n')}

Notes:
- \`radiocarbon/lite\` covers what web pages use: see [LITE.md](LITE.md).
- The main bundle always contains English. Other locales, each with its own ported functions, and the timezone dataset are separate, opt-in imports.
- Tree-shaking cannot drop unused Carbon methods: they are installed on the class prototypes as a side effect, as Carbon exposes them all on every instance.
`;
writeFileSync(join(ROOT, 'docs/bundle-size.md'), md);
console.log(md);
