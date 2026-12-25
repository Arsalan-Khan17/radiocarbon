/** Ported from Carbon 3.16.1 Lang/fr.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  // PHP match: 'D' arm, then 'w'/'W' arm, otherwise default.
  'fr:97': (number: number, period: string) => {
    if (period === 'D') {
      return `${number}${number === 1 ? 'er' : ''}`;
    }
    if (period === 'w' || period === 'W') {
      return `${number}${number === 1 ? 're' : 'e'}`;
    }
    return `${number}${number === 1 ? 'er' : 'e'}`;
  },
};
