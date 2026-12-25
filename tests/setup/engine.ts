/**
 * Test engine selection (TECHNICAL-DECISIONS D-01, D-21): RADIOCARBON_ENGINE=js-temporal injects
 * @js-temporal/polyfill; default uses the library's own resolution (native if conformant, else
 * temporal-polyfill). The default timezone is pinned to UTC so tests do not depend on the host.
 */
import { configureEngine, setDefaultTimezone } from '../../src/index.js';

if (process.env.RADIOCARBON_ENGINE === 'js-temporal') {
  const { Temporal } = await import('@js-temporal/polyfill');
  configureEngine(Temporal, 'js-temporal');
}
setDefaultTimezone('UTC');
