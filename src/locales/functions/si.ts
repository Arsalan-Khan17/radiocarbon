/** Ported from Carbon 3.16.1 Lang/si.php. */
import type { LocaleFunctions } from './types.js';

// PCRE /u: \d matches ASCII digits only (no UCP flag).
const DAYS = /දින [0-9]+/u;

export const fns: LocaleFunctions = {
  'si:35': (time: string) => (DAYS.test(time) ? `${time} න්` : `${time} කින්`),
  'si:43': (time: string) => (DAYS.test(time) ? `${time} න්` : `${time} කින්`),
};
