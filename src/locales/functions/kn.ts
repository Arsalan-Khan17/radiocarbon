/** Ported from Carbon 3.16.1 Lang/kn.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'kn:57': (hour: number) => {
    if (hour < 4) {
      return 'ರಾತ್ರಿ';
    }
    if (hour < 10) {
      return 'ಬೆಳಿಗ್ಗೆ';
    }
    if (hour < 17) {
      return 'ಮಧ್ಯಾಹ್ನ';
    }
    if (hour < 20) {
      return 'ಸಂಜೆ';
    }
    return 'ರಾತ್ರಿ';
  },
};
