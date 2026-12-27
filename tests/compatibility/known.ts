/** Documented differences from PHP Carbon, shared by the full and the lite runners. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const known: Record<string, string> = JSON.parse(readFileSync(join(import.meta.dirname, 'known-divergences.json'), 'utf8')).cases;

/** A case's identity that survives regeneration (sequential ids shift when cases are added). */
export function stableKey(area: string, caseInput: object): string {
  const c = caseInput as Record<string, unknown>;
  const input = ['class', 'date', 'receiver', 'call', 'chain', 'static', 'settings', 'locale', 'testNow', 'defaultTz'].map((k) => c[k] ?? null);
  return `${area}:${createHash('sha1').update(JSON.stringify(input)).digest('hex').slice(0, 16)}`;
}
