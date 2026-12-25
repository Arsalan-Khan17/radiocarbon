/**
 * Native-only entry point: no polyfill is bundled. Throws EngineUnavailableError at import time
 * when the host has no conformant Temporal implementation (D-01).
 */
import { configureEngine } from './engine/index.js';

configureEngine((globalThis as { Temporal?: unknown }).Temporal, 'native');

export * from './api.js';
