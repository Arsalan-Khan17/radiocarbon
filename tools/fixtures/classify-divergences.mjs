#!/usr/bin/env node
/**
 * Rebuilds tests/compatibility/known-divergences.json from the last runner reports, with explicit rules.
 * Each rule names the decision that justifies it; anything a rule does not match is printed as
 * UNEXPLAINED and makes the script exit 1 (a real difference to fix, never silently accepted).
 * Entries are keyed by a stable hash of the case input (see stableKey() in runner.test.ts).
 *
 * Usage: npx vitest run tests/compatibility/runner.test.ts; node tools/fixtures/classify-divergences.mjs
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const REPORT = join(ROOT, 'tests/compatibility/.report');
const OUT = join(ROOT, 'tests/compatibility/known-divergences.json');

const methodOf = (m) => {
  const c = m.input.static ?? m.input.call;
  if (!c) return null;
  return Array.isArray(c[0]) ? c[c.length - 1][0] : c[0];
};
// zones whose rules changed in tzdb releases newer than the engine's tzdata (measured, M5)
const NEWER_RULE_ZONES = new Set(['America/Winnipeg', 'America/Rainy_River', 'America/Inuvik', 'Canada/Central']);

const rules = [
  ['period', (m) => ['equalTo', 'eq'].includes(methodOf(m)) && m.expected?.class === 'TypeError',
    'PHP raises a TypeError when CarbonPeriod::equalTo() compares an end date with a period that has none (Carbon::eq(null) violates the PHP signature). radiocarbon returns false. PHP type-system artefact, not Carbon semantics (TECHNICAL-DECISIONS D-24 #6).'],
  ['timezone', (m) => m.input.date?.[1] === 'Factory' || (m.input.receiver?.[0] === 'create' && m.input.receiver[1] === 'Factory'),
    'PHP timezonedb has the "Factory" pseudo-zone; the Temporal engine (IANA via ICU) does not list it, so the zone is rejected (TECHNICAL-DECISIONS D-17).'],
  ['timezone', (m) => {
    if (methodOf(m) !== 'format' || typeof m.expected !== 'string' || typeof m.actual !== 'string') return false;
    const [e, a] = [m.expected.split(' '), m.actual.split(' ')];
    return e[0] === a[0] && e[1] === a[1] && e[2] === a[2] && e[3] !== a[3] && Number(m.input.date[0].slice(0, 4)) < 1970;
  }, 'Pre-1970 UTC offset differs: the engine tz database (Node ICU tzdata 2026c) links this zone to another one (e.g. Africa/Accra to Africa/Abidjan) while PHP timezonedb 2026.6 keeps its own history (tzdb backzone). Abbreviation and DST flag match PHP. Measured; TECHNICAL-DECISIONS D-17.'],
  ['timezone', (m) => {
    if (methodOf(m) !== 'format' || typeof m.expected !== 'string' || typeof m.actual !== 'string') return false;
    const [e, a] = [m.expected.split(' '), m.actual.split(' ')];
    return e[0] === a[0] && e[1] === a[1] && e[2] === a[2] && e[3] !== a[3] && NEWER_RULE_ZONES.has(m.input.date[1]);
  }, 'UTC offset differs because the engine tz database is older (Node ICU tzdata 2026c) than PHP timezonedb 2026.6, which has newer rules for this zone (e.g. America/Winnipeg from 2027). Abbreviation and DST flag match PHP. Measured; TECHNICAL-DECISIONS D-17.'],
  ['members', (m) => /Of(Millennium|Century)$|^(centuries|decades)In/.test(methodOf(m)) && m.expected?.class === 'UnknownMethodException',
    'Documented getter that PHP Carbon 3.16.1 does not resolve (UnknownMethodException); implemented with its documented meaning (TECHNICAL-DECISIONS D-24 #2).'],
  ['members', (m) => /^diffInUTC(Centuries|Decades|Millennia|Micros|Millis)$/.test(methodOf(m)) && m.expected?.class === 'UnknownMethodException',
    'Listed in Carbon @method docs but not resolved by PHP (UnknownMethodException); implemented (TECHNICAL-DECISIONS D-24 #3).'],
  ['members', (m) => methodOf(m) === 'toString' && !m.input.receiver,
    'Carbon toString() prints a JS-Date-like string; radiocarbon toString() follows __toString / toStringFormat and the JS-Date-like form is toJsDateString() (TECHNICAL-DECISIONS D-24 #5).'],
  ['members', (m) => ['startOfTime', 'endOfTime'].includes(methodOf(m)),
    'Carbon uses years of about ±1.1e18; Temporal can represent ±271,821 years, so the earliest/latest Temporal instant is returned (TECHNICAL-DECISIONS D-24 #9).'],
  ['members', (m) => methodOf(m) === 'getTransitions' && (m.input.call ?? []).length === 1,
    'Unbounded getTransitions(): PHP starts at PHP_INT_MIN; radiocarbon at the earliest instant Temporal can represent (TECHNICAL-DECISIONS D-24 #9). Later transitions match.'],
  ['members', (m) => methodOf(m) === 'toDuration' && m.expected?.class === 'InvalidIntervalException',
    "PHP Time\\Duration cannot hold years/months/weeks/days, so Carbon throws; Temporal.Duration can, so radiocarbon converts (TECHNICAL-DECISIONS D-24 #12)."],
  ['members', (m) => methodOf(m) === 'getMessages',
    'Translator getMessages(): Carbon returns the messages nested as loaded from the PHP file; radiocarbon stores them flattened with dot keys (months.0), the form Symfony catalogues use; same keys and values (TECHNICAL-DECISIONS D-24 #13).'],
  ['members', (m) => methodOf(m) === 'resetDateInterval' && m.input.class === 'CarbonPeriodImmutable',
    "Carbon's CarbonPeriodImmutable::resetDateInterval() keeps the old interval (it discards the result of setDateInterval() on its copy); radiocarbon resets it to 1 day as the mutable class does (TECHNICAL-DECISIONS D-24 #14)."],
  ['members', (m) => methodOf(m) === 'sleep',
    'sleep() is asynchronous in JS and returns a Promise (PHP blocks and returns null) (TECHNICAL-DECISIONS D-15).'],
];

const cases = {};
const unexplained = [];
for (const file of readdirSync(REPORT)) {
  const area = file.replace(/\.json$/, '');
  const report = JSON.parse(readFileSync(join(REPORT, file), 'utf8'));
  for (const m of report.mismatches) {
    const rule = rules.find(([a, test]) => a === area && test(m));
    if (rule) cases[m.key] = rule[2];
    else unexplained.push(`${area} ${m.id} ${JSON.stringify(m.input).slice(0, 160)}\n    expected ${JSON.stringify(m.expected).slice(0, 160)}\n    actual   ${JSON.stringify(m.actual).slice(0, 160)}`);
  }
}
writeFileSync(OUT, `${JSON.stringify({
  description: 'Fixture cases whose mismatch with PHP Carbon 3.16.1 is understood and documented, keyed by a stable hash of the case input. Generated by tools/fixtures/classify-divergences.mjs from explicit rules; do not edit by hand.',
  cases,
}, null, 1)}\n`);
console.log(`${Object.keys(cases).length} documented divergences written`);
if (unexplained.length) {
  console.log(`UNEXPLAINED (${unexplained.length}):\n${unexplained.join('\n')}`);
  process.exit(1);
}
