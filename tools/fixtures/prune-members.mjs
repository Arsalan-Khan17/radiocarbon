#!/usr/bin/env node
/**
 * Removes from the `members` area the generated calls that PHP rejects with an engine error
 * (TypeError, ArgumentCountError, Error): those test our generated arguments, not Carbon.
 * Run after `npm run fixtures`. Prints what was pruned.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const casesFile = join(ROOT, 'tests/fixtures/cases/members.json');
const expectedFile = join(ROOT, 'tests/fixtures/expected/members.json');
const cases = JSON.parse(readFileSync(casesFile, 'utf8'));
const expected = JSON.parse(readFileSync(expectedFile, 'utf8'));
const ENGINE = new Set(['TypeError', 'ArgumentCountError', 'Error', 'ValueError', 'DivisionByZeroError', 'ArithmeticError']);
const bad = new Set(expected.cases.filter((c) => c.expectedError && ENGINE.has(c.expectedError.class)).map((c) => c.id));
const before = cases.cases.length;
cases.cases = cases.cases.filter((c) => !bad.has(c.id));
expected.cases = expected.cases.filter((c) => !bad.has(c.id));
writeFileSync(casesFile, JSON.stringify(cases, null, 1) + '\n');
writeFileSync(expectedFile, JSON.stringify(expected, null, 1) + '\n');
console.log(`members: ${before} generated, ${bad.size} pruned (PHP engine errors from generated arguments), ${cases.cases.length} kept`);
