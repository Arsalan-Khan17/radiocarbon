/** Ported from Carbon 3.16.1 Lang/bo.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'bo:53': (hour: number) => {
    if (hour < 4) {
      return 'མཚན་མོ';
    }
    if (hour < 10) {
      return 'ཞོགས་ཀས';
    }
    if (hour < 17) {
      return 'ཉིན་གུང';
    }
    if (hour < 20) {
      return 'དགོང་དག';
    }
    return 'མཚན་མོ';
  },
};
