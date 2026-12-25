/**
 * Default entry point: uses native Temporal when it passes the capability probe, otherwise the
 * bundled temporal-polyfill implementation (which never defers to an incomplete native build).
 * TECHNICAL-DECISIONS D-01.
 */
import { Temporal as PolyfillTemporal } from 'temporal-polyfill/implementation';
import { installPreferNative } from './engine/index.js';

installPreferNative(PolyfillTemporal, 'temporal-polyfill');

export * from './api.js';
