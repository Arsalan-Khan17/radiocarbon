/**
 * Records, per browser, what the default entry point chose and why. Nothing is asserted about native
 * support (that depends on the browser build); the record is printed as one JSON line prefixed with
 * "[radiocarbon-engine]" so CI logs show it.
 */
import { expect, it } from 'vitest';
import { server } from 'vitest/browser';
import { CarbonImmutable, engineName } from '../../src/index.js';
import { probeTemporal } from '../../src/engine/probe.js';

it('records the engine chosen by the default entry point', () => {
  const native = (globalThis as { Temporal?: unknown }).Temporal;
  const failures = native === undefined ? null : probeTemporal(native);
  const record = {
    browser: server.browser,
    userAgent: navigator.userAgent,
    typeofTemporal: typeof native,
    nativeProbe: failures === null ? 'absent' : failures.length === 0 ? 'pass' : 'fail',
    nativeProbeFailures: failures ?? [],
    // a native function prints as [native code]; a JS polyfill installed on globalThis would not
    nativeCode: native === undefined ? null : /\[native code\]/.test(Function.prototype.toString.call((native as { Now: { instant: () => unknown } }).Now.instant)),
    engineName: engineName(),
    // before any tz dataset is registered (this file registers none), 'T' falls back to Intl
    intlFallbackKarachiT: CarbonImmutable.parse('2026-01-04 23:59:59', 'Asia/Karachi').format('T'),
  };
  console.log(`[radiocarbon-engine] ${JSON.stringify(record)}`);
  // the default entry must pick native exactly when it passes the probe
  expect(record.engineName).toBe(record.nativeProbe === 'pass' ? 'native' : 'temporal-polyfill');
});

it('the radiocarbon/native entry loads exactly when native Temporal passes the probe', async () => {
  const native = (globalThis as { Temporal?: unknown }).Temporal;
  const usable = native !== undefined && probeTemporal(native).length === 0;
  let loaded = true;
  try {
    const mod = await import('../../src/native.js');
    expect(mod.engineName()).toBe('native');
  } catch {
    loaded = false;
  }
  console.log(`[radiocarbon-engine] native entry loaded: ${loaded}`);
  expect(loaded).toBe(usable);
});
