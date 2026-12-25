/** Ported from Carbon 3.16.1 Lang/nl.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'nl:72': (interval: string = '') => {
    const output = interval.replace(/^(een|één|1)\s+/u, '');
    if (/^(een|één|1)( jaar|j| uur|u)/u.test(interval)) {
      return `elk ${output}`;
    }
    return `elke ${output}`;
  },
  'nl:100': (number: number) => `${number}${number === 1 || number === 8 || number >= 20 ? 'ste' : 'de'}`,
};
