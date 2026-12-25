import { describe, expect, it } from 'vitest';
import { probeTemporal } from '../../src/engine/probe.js';
import { Temporal as Polyfill } from 'temporal-polyfill/implementation';
import { Temporal as JsTemporal } from '@js-temporal/polyfill';

describe('engine capability probe (D-01)', () => {
  it('accepts temporal-polyfill implementation', () => {
    expect(probeTemporal(Polyfill)).toEqual([]);
  });
  it('accepts @js-temporal/polyfill', () => {
    expect(probeTemporal(JsTemporal)).toEqual([]);
  });
  it('rejects non-objects and incomplete implementations', () => {
    expect(probeTemporal(undefined)).not.toEqual([]);
    const incomplete = { ...Polyfill, ZonedDateTime: class {} };
    expect(probeTemporal(incomplete).length).toBeGreaterThan(0);
  });
  it('reports the native Node 24 flagged build as incomplete when present', () => {
    const native = (globalThis as { Temporal?: unknown }).Temporal;
    if (native === undefined) return; // not available in this run
    const failures = probeTemporal(native);
    // Node 26+ native should pass; Node 24 --harmony-temporal lacks getTimeZoneTransition (measured)
    if (process.versions.node.startsWith('24.')) expect(failures.join(' ')).toMatch(/getTimeZoneTransition/);
  });
});
