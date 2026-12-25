/** Ported from Carbon 3.16.1 Lang/hi.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'hi:57': (hour: number) => {
    if (hour < 4) {
      return 'रात';
    }
    if (hour < 10) {
      return 'सुबह';
    }
    if (hour < 17) {
      return 'दोपहर';
    }
    if (hour < 20) {
      return 'शाम';
    }
    return 'रात';
  },
};
