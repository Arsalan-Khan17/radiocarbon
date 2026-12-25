// Usage: node --harmony-temporal tools/research/temporal-parity.mjs DIR   (DIR as in measure-polyfills.cjs)
// Without the flag the "native" column is skipped/undefined on Node < 26.
// Compares a few Carbon-relevant Temporal behaviours across native and both polyfills.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const dir = process.argv[2];
const impls = { native: globalThis.Temporal };
impls['@js-temporal/polyfill'] = (await import(pathToFileURL(path.join(dir, 'pkgs/node_modules/@js-temporal/polyfill/dist/index.esm.js')))).Temporal;
impls['temporal-polyfill'] = (await import(pathToFileURL(path.join(dir, 'pkgs/node_modules/temporal-polyfill/index.js')))).Temporal;
const probes = {
  'Jan31+1M': (T) => T.PlainDate.from('2024-01-31').add({ months: 1 }).toString(),
  'NY+1d': (T) => T.ZonedDateTime.from('2026-03-07T12:00[America/New_York]').add({ days: 1 }).toString(),
  'NY 02:30': (T) => T.PlainDateTime.from('2026-03-08T02:30').toZonedDateTime('America/New_York').toString(),
  'Karachi 1951 offset': (T) => T.ZonedDateTime.from('1951-06-01T00:00[Asia/Karachi]').offset,
  'next transition London 2026': (T) => T.ZonedDateTime.from('2026-01-01T00:00[Europe/London]').getTimeZoneTransition('next')?.toString(),
  'ns precision': (T) => T.Instant.fromEpochNanoseconds(1n).toString(),
  'total months': (T) => T.PlainDate.from('2024-01-01').until('2024-02-15', { largestUnit: 'months' }).total({ unit: 'months', relativeTo: '2024-01-01' }),
};
for (const [name, fn] of Object.entries(probes)) {
  const row = Object.fromEntries(Object.entries(impls).map(([k, T]) => { try { return [k, String(fn(T))]; } catch (e) { return [k, 'ERR ' + e.message]; } }));
  console.log(name.padEnd(30), JSON.stringify(row));
}
