/** The browser suite on the bundled temporal-polyfill, forced even if the browser has a conformant native Temporal. */
import { describe } from 'vitest';
import { Temporal as PolyfillTemporal } from 'temporal-polyfill/implementation';
import { configureEngine } from '../../src/index.js';
import { runSuite } from './suite.js';

configureEngine(PolyfillTemporal, 'temporal-polyfill');

describe('radiocarbon in the browser on temporal-polyfill', () => runSuite('temporal-polyfill'));
