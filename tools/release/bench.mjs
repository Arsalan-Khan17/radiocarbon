#!/usr/bin/env node
/**
 * Micro-benchmarks (M6, WP20). No dependency: warm-up, then 7 timed runs per operation; the median
 * ops/s is reported. Results depend on the machine; docs/benchmarks.md records where they were taken.
 * Usage: node tools/release/bench.mjs [--engine js-temporal] [--write]
 */
import { cpus, platform, arch } from 'node:os';
import { writeFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const engine = process.argv.includes('--engine') ? process.argv[process.argv.indexOf('--engine') + 1] : 'temporal-polyfill';
const lib = await import(pathToFileURL(join(ROOT, 'dist/index.js')).href);
if (engine === 'js-temporal') {
  const { Temporal } = await import('@js-temporal/polyfill');
  lib.configureEngine(Temporal, '@js-temporal/polyfill');
}
const { CarbonImmutable, Carbon, CarbonPeriod } = lib;
const base = CarbonImmutable.parse('2026-06-15 14:05:09.123456', 'Asia/Karachi');
const other = CarbonImmutable.parse('2026-09-01 08:00', 'Asia/Karachi');
base.locale('fr').isoFormat('LLLL'); // load the locale before timing

const ops = [
  ['parse ISO 8601', () => CarbonImmutable.parse('2026-06-15T14:05:09.123456+05:00')],
  ['parse relative ("next friday 9am")', () => CarbonImmutable.parse('next friday 9am')],
  ['createFromFormat', () => CarbonImmutable.createFromFormat('d/m/Y H:i', '31/12/2026 23:59', 'UTC')],
  ['format("Y-m-d H:i:s")', () => base.format('Y-m-d H:i:s')],
  ['isoFormat("LLLL") in fr', () => base.locale('fr').isoFormat('LLLL')],
  ['addMonths(3) (immutable)', () => base.addMonths(3)],
  ['addDays(1) (mutable)', (() => { const m = Carbon.parse('2026-06-15'); return () => m.addDays(1); })()],
  ['startOfWeek()', () => base.startOfWeek()],
  ['diffInDays', () => base.diffInDays(other)],
  ['diff() → CarbonInterval', () => base.diff(other)],
  ['diffForHumans', () => base.diffForHumans(other)],
  ['iterate a 31-day period', () => { let n = 0; for (const _ of CarbonPeriod.create('2026-01-01', '2026-01-31')) n++; return n; }],
  ['native Date: new Date(ISO) (context)', () => new Date('2026-06-15T14:05:09.123+05:00')],
];

function measure(fn) {
  for (let i = 0; i < 300; i++) fn(); // warm-up
  const runs = [];
  for (let r = 0; r < 7; r++) {
    let n = 0;
    const start = performance.now();
    while (performance.now() - start < 150) { fn(); n++; }
    runs.push(n / ((performance.now() - start) / 1000));
  }
  return runs.sort((a, b) => a - b)[3];
}
const fmt = (x) => (x >= 1e6 ? `${(x / 1e6).toFixed(2)} M` : x >= 1e3 ? `${(x / 1e3).toFixed(1)} k` : x.toFixed(0));
const rows = ops.map(([name, fn]) => [name, measure(fn)]);
for (const [name, v] of rows) console.log(`${fmt(v).padStart(9)} ops/s  ${name}`);

if (process.argv.includes('--write')) {
  const file = join(ROOT, 'docs/benchmarks.md');
  let md;
  try { md = readFileSync(file, 'utf8'); } catch { md = ''; }
  const header = `# Benchmarks

Measured with \`tools/release/bench.mjs\` (no benchmark library: 300 warm-up calls, then 7 runs of 150 ms per operation; the median is shown). Absolute numbers depend on the machine; compare rows, not machines. Regenerate with \`npm run build && node tools/release/bench.mjs --write\` (and \`--engine js-temporal --write\`).

Machine: ${cpus()[0]?.model?.trim()} (${cpus().length} logical CPUs), ${platform()} ${arch()}, Node ${process.version}.
`;
  const section = `\n## Engine: ${engine} (radiocarbon ${JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version})\n\n| Operation | ops/s |\n|---|---|\n${rows.map(([n, v]) => `| ${n} | ${fmt(v)} |`).join('\n')}\n`;
  const sections = md.split(/\n(?=## Engine: )/).slice(1).filter((s) => !s.startsWith(`## Engine: ${engine} `));
  writeFileSync(file, header + sections.map((s) => `\n${s.trim()}\n`).join('') + section);
  console.log(`written to docs/benchmarks.md (${engine})`);
}
