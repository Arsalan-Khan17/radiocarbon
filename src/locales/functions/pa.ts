/** Ported from Carbon 3.16.1 Lang/pa.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'pa:50': (hour: number) => {
    if (hour < 4) {
      return 'ਰਾਤ';
    }
    if (hour < 10) {
      return 'ਸਵੇਰ';
    }
    if (hour < 17) {
      return 'ਦੁਪਹਿਰ';
    }
    if (hour < 20) {
      return 'ਸ਼ਾਮ';
    }
    return 'ਰਾਤ';
  },
};
