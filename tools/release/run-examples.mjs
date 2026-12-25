#!/usr/bin/env node
/** Runs every example (after `npm run build`) and type-checks the TypeScript one; exit 1 on failure. */
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const dir = join(ROOT, 'examples');
let failed = 0;
for (const file of readdirSync(dir).filter((f) => /\.(mjs|cjs)$/.test(f)).sort()) {
  try {
    const out = execFileSync(process.execPath, [join(dir, file)], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, TZ: 'UTC' } });
    console.log(`PASS  ${file}\n${out.replace(/^/gm, '      ')}`);
  } catch (e) {
    failed++;
    console.log(`FAIL  ${file}\n${e.stdout ?? ''}${e.stderr ?? e.message}`);
  }
}
try {
  const tsc = join(ROOT, 'node_modules', '.bin', process.platform === 'win32' ? 'tsc.cmd' : 'tsc');
  execFileSync(tsc, ['-p', join(dir, 'typescript', 'tsconfig.json')], { cwd: ROOT, encoding: 'utf8', shell: process.platform === 'win32' });
  console.log('PASS  typescript/index.ts (type check)');
} catch (e) {
  failed++;
  console.log(`FAIL  typescript/index.ts (type check)\n${e.stdout ?? ''}${e.stderr ?? e.message}`);
}
process.exit(failed ? 1 : 0);
