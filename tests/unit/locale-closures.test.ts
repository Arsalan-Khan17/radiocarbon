/**
 * Verifies hand-ported locale closures against PHP-evaluated outputs
 * (tests/fixtures/expected/locale-closures.json, produced by tools/locales/eval-closures.php).
 * LOCALE_FN_FILTER=ru,uk restricts the check to closures defined in those locale files.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CarbonImmutable } from '../../src/index.js';
import { LOCALE_FUNCTIONS } from '../../src/locales/functions/index.js';

const data = JSON.parse(readFileSync(join(__dirname, '../fixtures/expected/locale-closures.json'), 'utf8')) as {
  closures: Record<string, { kind: string; cases: Array<{ args: unknown[]; result?: unknown; error?: string }> }>;
};
const filter = process.env.LOCALE_FN_FILTER ? new Set(process.env.LOCALE_FN_FILTER.split(',')) : null;

function decode(arg: unknown): unknown {
  if (arg !== null && typeof arg === 'object' && '$date' in (arg as object)) return CarbonImmutable.parse((arg as { $date: string }).$date, 'UTC');
  return arg;
}

describe('locale closures (PHP parity)', () => {
  const ids = Object.keys(data.closures).filter((id) => !filter || filter.has(id.split(':')[0] as string));
  it(`${ids.length} closures`, () => {
    const missing: string[] = [];
    const mismatches: string[] = [];
    for (const id of ids) {
      const fn = LOCALE_FUNCTIONS[id];
      if (!fn) {
        missing.push(id);
        continue;
      }
      for (const c of data.closures[id]!.cases) {
        let actual: unknown;
        let error: string | null = null;
        try {
          actual = fn(...c.args.map(decode));
        } catch (e) {
          error = (e as Error).message;
        }
        const ok = c.error !== undefined ? error !== null : error === null && String(actual ?? '') === String(c.result ?? '');
        if (!ok && mismatches.length < 40) mismatches.push(`${id} ${JSON.stringify(c.args)} expected ${JSON.stringify(c.result ?? c.error)} got ${JSON.stringify(error ?? actual)}`);
      }
    }
    expect({ missing, mismatches }).toEqual({ missing: [], mismatches: [] });
  }, 300_000);
});
