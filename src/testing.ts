/**
 * `radiocarbon/testing` (TECHNICAL-DECISIONS D-15): Laravel-style helpers over the default factory's
 * test clock. They are aliases, not new behaviour:
 *   travelTo(date) = Carbon.setTestNow(date), travelBack() = Carbon.setTestNow(null).
 * The published module is a thin wrapper over the main entry (same default factory in ESM and CJS);
 * keep it in sync with tools/locales/build-locale-modules.mjs.
 */
import { FactoryImmutable, type TestNowInput } from './index.js';

/** Freezes "now" at `date` (a date, a string or a closure returning a date). */
export function travelTo(date: TestNowInput): void {
  FactoryImmutable.getDefaultInstance().setTestNow(date);
}

/** Returns to the real clock. */
export function travelBack(): void {
  FactoryImmutable.getDefaultInstance().setTestNow(null);
}

/** Runs `callback` with "now" frozen at `date`, then restores the previous clock (see Factory.withTestNow). */
export function withTestNow<R>(date: TestNowInput, callback: () => R): R {
  return FactoryImmutable.getDefaultInstance().withTestNow(date, callback);
}
