/** Ported from Carbon 3.16.1 Lang/ne.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'ne:58': (hour: number) => {
    if (hour < 3) {
      return 'राति';
    }
    if (hour < 12) {
      return 'बिहान';
    }
    if (hour < 16) {
      return 'दिउँसो';
    }
    if (hour < 20) {
      return 'साँझ';
    }
    return 'राति';
  },
};
