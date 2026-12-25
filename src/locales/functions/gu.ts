/** Ported from Carbon 3.16.1 Lang/gu.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'gu:57': (hour: number) => {
    if (hour < 4) {
      return 'રાત';
    }
    if (hour < 10) {
      return 'સવાર';
    }
    if (hour < 17) {
      return 'બપોર';
    }
    if (hour < 20) {
      return 'સાંજ';
    }
    return 'રાત';
  },
};
