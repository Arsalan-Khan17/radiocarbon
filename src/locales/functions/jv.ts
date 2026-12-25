/** Ported from Carbon 3.16.1 Lang/jv.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'jv:57': (hour: number) => {
    if (hour < 11) {
      return 'enjing';
    }
    if (hour < 15) {
      return 'siyang';
    }
    if (hour < 19) {
      return 'sonten';
    }
    return 'ndalu';
  },
};
