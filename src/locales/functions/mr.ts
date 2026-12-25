/** Ported from Carbon 3.16.1 Lang/mr.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'mr:60': (hour: number) => {
    if (hour < 4) {
      return 'रात्री';
    }
    if (hour < 10) {
      return 'सकाळी';
    }
    if (hour < 17) {
      return 'दुपारी';
    }
    if (hour < 20) {
      return 'सायंकाळी';
    }
    return 'रात्री';
  },
};
