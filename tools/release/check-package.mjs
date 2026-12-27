#!/usr/bin/env node
/**
 * Release check (M6, WP20): what users install, not the sources.
 * Packs the package, installs the tarball into a temporary project, then runs:
 *  - ESM and CommonJS smoke tests (main entry, a locale module, radiocarbon/testing, radiocarbon/data/tz)
 *  - strict TypeScript consumers: ESM (.mts) and CommonJS (.cts) under module "nodenext", and ESM
 *    under moduleResolution "bundler", with TypeScript 5 and the project's TypeScript
 * Exit code 1 on any failure. Needs network access for the tarball's dependencies.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as nodeModule from 'node:module';
const require_ = () => nodeModule;
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const dir = mkdtempSync(join(tmpdir(), 'radiocarbon-pkg-'));
const run = (cmd, args, cwd = dir) => execFileSync(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', shell: process.platform === 'win32' });
const results = [];
const check = (name, fn) => {
  try {
    const out = fn();
    results.push([name, true, (out ?? '').trim().split('\n').pop()]);
  } catch (e) {
    results.push([name, false, String(e.stdout ?? '') + String(e.stderr ?? e.message)]);
  }
};

try {
  run('npm', ['pack', '--pack-destination', dir], ROOT);
  const tarball = readdirSync(dir).find((f) => f.endsWith('.tgz'));
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'consumer', private: true, type: 'commonjs' }));
  run('npm', ['install', '--no-audit', '--no-fund', join(dir, tarball)]);

  writeFileSync(join(dir, 'esm.mjs'), `
import { CarbonImmutable, CarbonInterval, CarbonTimeZone } from 'radiocarbon';
import 'radiocarbon/locales/fr';
import 'radiocarbon/data/tz';
import { travelTo, travelBack } from 'radiocarbon/testing';
travelTo('2026-07-15 12:00 UTC');
const d = CarbonImmutable.now('Europe/Paris');
const out = [d.locale('fr').isoFormat('LLLL'), d.format('T'), CarbonInterval.make('PT90M').forHumans(), new CarbonTimeZone('Asia/Karachi').getLocation().country_code];
travelBack();
// class names survive bundling (serialize() "class", error messages)
out.push(JSON.parse(d.serialize()).class, CarbonImmutable.name);
if (out.join('|') !== 'mercredi 15 juillet 2026 14:00|CEST|90 minutes|PK|CarbonImmutable|CarbonImmutable') { console.error(out); process.exit(1); }
console.log('esm ok', out.join(' | '));
`);
  writeFileSync(join(dir, 'cjs.cjs'), `
require('radiocarbon/locales/de');
const { Carbon } = require('radiocarbon');
const { travelTo, travelBack } = require('radiocarbon/testing');
travelTo('2026-01-31 10:00 UTC');
const out = [Carbon.now().addMonthNoOverflow().toDateString(), Carbon.now('UTC').locale('de').diffForHumans('2026-02-05 UTC')];
travelBack();
if (out.join('|') !== '2026-02-28|4 Tage zuvor') { console.error(out); process.exit(1); }
console.log('cjs ok', out.join(' | '));
`);
  // radiocarbon/lite alone, then beside the full library, which rewrites the shared locale store
  const lite = (load, format) => `
${load('radiocarbon/locales/fr')}
${load('radiocarbon/lite', '{ Carbon, CarbonImmutable }')}
const d = CarbonImmutable.parse('2026-03-29 00:30', 'Europe/London').locale('fr');
const run = () => [d.addHour().toIso8601String(), d.isoFormat('LLLL'), d.diffForHumans('2026-02-01 00:30', { parts: 2 }), Carbon.name].join('|');
const expected = '2026-03-29T02:30:00+01:00|dimanche 29 mars 2026 00:30|1 mois 4 semaines après|Carbon';
if (run() !== expected) { console.error(run()); process.exit(1); }
${format === 'esm' ? "const full = await import('radiocarbon');" : "const full = require('radiocarbon');"}
if (full.Carbon === Carbon) throw new Error('lite must not contain the full library');
const same = full.CarbonImmutable.parse('2026-03-29 00:30', 'Europe/London').locale('fr');
if (run() !== expected || same.isoFormat('LLLL') !== d.isoFormat('LLLL') || CarbonImmutable.parse(same).toJSON() !== same.toJSON()) { console.error(run()); process.exit(1); }
console.log('lite ${format} ok');
`;
  writeFileSync(join(dir, 'lite.mjs'), lite((id, names) => (names ? `import ${names} from '${id}';` : `import '${id}';`), 'esm'));
  writeFileSync(join(dir, 'lite.cjs'), lite((id, names) => (names ? `const ${names} = require('${id}');` : `require('${id}');`), 'cjs'));
  // every shipped locale, loaded on demand by the ESM and the CommonJS build, against src/
  const expected = {};
  for (const f of readdirSync(join(ROOT, 'src/locales/data'))) {
    const { messages } = JSON.parse(readFileSync(join(ROOT, 'src/locales/data', f), 'utf8'));
    expected[f.slice(0, -5)] = Object.values(messages).filter((v) => v?.$fn).map((v) => v.$fn);
  }
  writeFileSync(join(dir, 'expected.json'), JSON.stringify(expected));
  const autoload = `
const expected = JSON.parse(require('node:fs').readFileSync('expected.json', 'utf8'));
const store = (n) => globalThis[Symbol.for('radiocarbon.' + n)];
const ids = Object.keys(expected);
for (const id of ids) {
  Carbon.parse('2026-06-15', 'UTC').locale(id).isoFormat('LLLL');
  if (!store('locales.2').has(id)) throw new Error('locale not loaded: ' + id);
  for (const fn of expected[id]) if (typeof store('localeFunctions')[fn] !== 'function') throw new Error(id + ': missing ' + fn);
}
const ru = Carbon.parse('2026-06-15 10:00', 'UTC').locale('ru').diffForHumans('2026-06-22 10:00');
const tz = Carbon.parse('2026-06-15', 'Asia/Karachi').format('T');
if (ru !== 'неделю до' && ru !== '1 неделю до') throw new Error(ru);
if (tz !== 'PKT') throw new Error(tz);
console.log(ids.length + ' locales and the timezone dataset loaded on demand');
`;
  writeFileSync(join(dir, 'autoload.cjs'), `const { Carbon } = require('radiocarbon');${autoload}`);
  writeFileSync(join(dir, 'autoload.mjs'), `import { createRequire } from 'node:module';import { Carbon } from 'radiocarbon';const require = createRequire(import.meta.url);${autoload}`);
  writeFileSync(join(dir, 'names.cjs'), `
const lib = require('radiocarbon');
for (const n of ['Carbon', 'CarbonImmutable', 'CarbonBase', 'CarbonError', 'InvalidFormatError', 'Unit', 'WeekDay', 'Month', 'OverflowMode']) if (lib[n].name !== n) throw new Error(n + ' is named ' + lib[n].name);
console.log('class names ok');
`);

  const consumer = `
import { CarbonImmutable, Carbon, CarbonInterval, CarbonPeriod, type CarbonMacros } from 'radiocarbon';
import { travelTo } from 'radiocarbon/testing';
import { CarbonImmutable as Lite, type HumanDiffOptions } from 'radiocarbon/lite';
declare module 'radiocarbon' { interface CarbonMacros { isPayday(): boolean } }
travelTo('2026-01-01');
const d: CarbonImmutable = CarbonImmutable.parse('2026-06-25');
const payday: boolean = d.isPayday();
const day: number = Carbon.FRIDAY;
const iv: CarbonInterval = d.diff('2027-01-01');
const p: CarbonPeriod = CarbonPeriod.create('2026-01-01', '2026-01-05');
const human: string = d.diffForHumans({ parts: 2, short: true });
// One call per generated family: these types come from dist/generated/magic.d.ts.
const generated: CarbonImmutable = d.addMonthNoOverflow().subWeekdays(2).addUTCDays(1).floorMinutes(15);
const checks: boolean[] = [d.isMonday(), d.isSameDay('2026-06-25'), d.isNextWeek()];
const counts: number[] = [d.hourOfWeek(), d.daysInQuarter(), d.diffInUTCDays('2026-07-01')];
const until: CarbonPeriod = Carbon.parse('2026-06-01').daysUntil('2026-06-05');
// @ts-expect-error a CarbonImmutable is not a string
const wrong: string = d;
const liteDate: Lite = Lite.parse('2026-06-25').addMonthsNoOverflow(2).startOfWeek(1).locale('fr').setTimezone('UTC').year(2027);
const options: HumanDiffOptions = { parts: 2, join: true };
const liteResults: [string, number, boolean] = [liteDate.diffForHumans(d, options), liteDate.diffInMonths(new Date()), liteDate.isMonday()];
// @ts-expect-error periods are not in lite
liteDate.daysUntil('2026-07-01');
// @ts-expect-error not a unit
liteDate.add(1, 'fortnight');
export { liteDate, liteResults };
export type M = CarbonMacros;
export { payday, day, iv, p, human, generated, checks, counts, until, wrong };
`;
  writeFileSync(join(dir, 'consumer.mts'), consumer);
  writeFileSync(join(dir, 'consumer.cts'), consumer.replace("import { travelTo } from 'radiocarbon/testing';", "import { travelTo } from 'radiocarbon/testing';"));
  const tsconfig = (extra) => JSON.stringify({ compilerOptions: { strict: true, noEmit: true, skipLibCheck: false, target: 'es2022', types: [], ...extra } });
  writeFileSync(join(dir, 'tsconfig.node.json'), tsconfig({ module: 'nodenext', moduleResolution: 'nodenext' }).replace('}}', '},"files":["consumer.mts","consumer.cts"]}'));
  writeFileSync(join(dir, 'tsconfig.bundler.json'), tsconfig({ module: 'esnext', moduleResolution: 'bundler' }).replace('}}', '},"files":["consumer.mts"]}'));

  check('ESM smoke (main, locale module, data/tz, testing)', () => run('node', ['esm.mjs']));
  check('ESM: radiocarbon/lite', () => run('node', ['lite.mjs']));
  check('CommonJS: radiocarbon/lite', () => run('node', ['--no-experimental-require-module', 'lite.cjs']));
  check('ESM: locales and timezone data load on demand', () => run('node', ['autoload.mjs']));
  check('CommonJS: locales and timezone data load on demand', () => run('node', ['autoload.cjs']));
  check('public class names', () => run('node', ['names.cjs']));
  // a fresh process per format: every documented import path registers its own id
  const paths = Object.keys(expected).map((id) => `radiocarbon/locales/${id}`);
  const registered = `
const store = globalThis[Symbol.for('radiocarbon.locales.2')];
const missing = ${JSON.stringify(Object.keys(expected))}.filter((id) => !store.has(id));
if (missing.length > 0) throw new Error('not registered: ' + missing);
console.log(store.size + ' import paths');
`;
  writeFileSync(join(dir, 'paths.mjs'), `${paths.map((p) => `import ${JSON.stringify(p)};`).join('\n')}${registered}`);
  writeFileSync(join(dir, 'paths.cjs'), `${paths.map((p) => `require(${JSON.stringify(p)});`).join('\n')}${registered}`);
  check('ESM: every locale import path', () => run('node', ['paths.mjs']));
  check('CommonJS: every locale import path', () => run('node', ['paths.cjs']));
  // an application bundle minified without keepNames must still serialize the right class
  writeFileSync(join(dir, 'minified-entry.mjs'), `
import { CarbonImmutable, Carbon } from 'radiocarbon';
const s = CarbonImmutable.parse('2026-01-01 10:00', 'UTC').serialize();
const ok = JSON.parse(s).class === 'CarbonImmutable' && CarbonImmutable.fromSerialized(s).toDateTimeString() === '2026-01-01 10:00:00' && Carbon.name === 'Carbon';
if (!ok) { console.error(s); process.exit(1); }
console.log('minified bundle ok', JSON.parse(s).class);
`);
  check('application bundle minified by esbuild (no keepNames)', () => {
    const { createRequire } = require_();
    const esbuild = createRequire(join(ROOT, 'package.json'))('esbuild');
    esbuild.buildSync({ entryPoints: [join(dir, 'minified-entry.mjs')], bundle: true, minify: true, format: 'esm', platform: 'node', outfile: join(dir, 'minified-out.mjs'), absWorkingDir: dir, logLevel: 'silent' });
    return run('node', ['minified-out.mjs']);
  });
  check('CommonJS smoke (main, locale module, testing)', () => run('node', ['cjs.cjs']));
  // Node before 22.12 and Jest cannot require() ES modules
  check('CommonJS without require(esm)', () => run('node', ['--no-experimental-require-module', 'cjs.cjs']));
  // webpack, Vite and Next.js treat `new URL(…, import.meta.url)` as an asset to resolve and emit
  check('no asset URLs for bundlers to follow', () => {
    const dist = join(dir, 'node_modules/radiocarbon/dist');
    const bad = readdirSync(dist).filter((f) => /\.c?js$/.test(f) && /new URL\([^)]*import\.meta\.url/.test(readFileSync(join(dist, f), 'utf8')));
    if (bad.length > 0) throw new Error(bad.join(', '));
    return 'ok';
  });
  const projectTsc = join(ROOT, 'node_modules', '.bin', process.platform === 'win32' ? 'tsc.cmd' : 'tsc');
  check('types: TypeScript 5, nodenext, ESM + CJS consumers', () => run('npx', ['--yes', '-p', 'typescript@5', 'tsc', '-p', 'tsconfig.node.json']) || 'ok');
  check('types: TypeScript 5, bundler resolution', () => run('npx', ['--yes', '-p', 'typescript@5', 'tsc', '-p', 'tsconfig.bundler.json']) || 'ok');
  check('types: project TypeScript, nodenext, ESM + CJS consumers', () => run(projectTsc, ['-p', 'tsconfig.node.json']) || 'ok');
} finally {
  for (const [name, ok, detail] of results) console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? (detail ? `  (${detail})` : '') : `\n${detail}`}`);
  rmSync(dir, { recursive: true, force: true });
}
process.exit(results.length > 0 && results.every(([, ok]) => ok) ? 0 : 1);
