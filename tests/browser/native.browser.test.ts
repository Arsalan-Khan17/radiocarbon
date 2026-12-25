/**
 * The browser suite on the browser's own Temporal. Runs only when globalThis.Temporal exists and passes
 * the library's capability probe; otherwise the suite is skipped and the reason is printed
 * (engine.browser.test.ts records the details).
 */
import { describe, it } from 'vitest';
import { configureEngine } from '../../src/index.js';
import { probeTemporal } from '../../src/engine/probe.js';
import { runSuite } from './suite.js';

const native = (globalThis as { Temporal?: unknown }).Temporal;
const failures = native === undefined ? ['globalThis.Temporal is undefined'] : probeTemporal(native);

if (failures.length === 0) {
  configureEngine(native, 'native');
  describe('radiocarbon in the browser on native Temporal', () => runSuite('native'));
} else {
  describe('radiocarbon in the browser on native Temporal', () => {
    it.skip(`native Temporal unusable: ${failures.join('; ')}`, () => {});
  });
}
