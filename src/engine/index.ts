/**
 * Engine adapter (TECHNICAL-DECISIONS D-01).
 *
 * This is the ONLY module that decides which Temporal implementation is used. Every other module
 * imports `Temporal` from here. The binding is set exactly once per process by an entry point
 * (`src/index.ts` → polyfill-capable, `src/native.ts` → native only), or by `configureEngine()`.
 *
 * Rule for the rest of the code base: never touch `Temporal` at module top level, only inside
 * functions, so the engine can be installed after module evaluation.
 */
import type { Temporal as TemporalNamespace } from 'temporal-polyfill';
import { EngineUnavailableError } from '../errors/index.js';
import { probeTemporal } from './probe.js';

/** The Temporal namespace shape the library relies on. */
export type TemporalLike = typeof TemporalNamespace;

// Re-export the type namespace so other modules can write `Temporal.ZonedDateTime` in types.
export type { Temporal } from 'temporal-polyfill';

let current: TemporalLike | null = null;
let currentName = 'none';

/** Returns the active Temporal implementation. Throws if no engine was installed. */
export function T(): TemporalLike {
  if (current === null) {
    throw new EngineUnavailableError('No Temporal engine installed. Import "radiocarbon" (polyfill-capable) or call configureEngine().');
  }
  return current;
}

/** Name of the active engine: "native", "temporal-polyfill", "injected", or "none". */
export function engineName(): string {
  return currentName;
}

/**
 * Installs a Temporal implementation. The candidate must pass the capability probe unless
 * `force` is set (for diagnostics only).
 */
export function configureEngine(candidate: unknown, name = 'injected', force = false): void {
  const failures = probeTemporal(candidate);
  if (failures.length && !force) {
    throw new EngineUnavailableError(`Temporal implementation "${name}" failed the capability probe: ${failures.join('; ')}`);
  }
  current = candidate as TemporalLike;
  currentName = name;
}

/**
 * Picks the native Temporal when it passes the probe, otherwise the given fallback.
 * Returns the list of native probe failures (empty when native was chosen or absent).
 */
export function installPreferNative(fallback: unknown, fallbackName: string): string[] {
  const native = (globalThis as { Temporal?: unknown }).Temporal;
  if (native !== undefined) {
    const failures = probeTemporal(native);
    if (failures.length === 0) {
      configureEngine(native, 'native');
      return [];
    }
    configureEngine(fallback, fallbackName);
    return failures;
  }
  configureEngine(fallback, fallbackName);
  return [];
}
