/** Ported from Carbon 3.16.1 Lang/ms.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'ms:77': (hour: number) => {
    if (hour < 1) {
      return 'tengah malam';
    }
    if (hour < 12) {
      return 'pagi';
    }
    if (hour < 13) {
      return 'tengah hari';
    }
    if (hour < 19) {
      return 'petang';
    }
    return 'malam';
  },
};
