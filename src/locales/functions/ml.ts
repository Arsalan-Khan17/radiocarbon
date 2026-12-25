/** Ported from Carbon 3.16.1 Lang/ml.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'ml:53': (hour: number) => {
    if (hour < 4) {
      return 'രാത്രി';
    }
    if (hour < 12) {
      return 'രാവിലെ';
    }
    if (hour < 17) {
      return 'ഉച്ച കഴിഞ്ഞ്';
    }
    if (hour < 20) {
      return 'വൈകുന്നേരം';
    }
    return 'രാത്രി';
  },
};
