/** Ported from Carbon 3.16.1 Lang/id.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'id:71': (hour: number) => {
    if (hour < 11) {
      return 'pagi';
    }
    if (hour < 15) {
      return 'siang';
    }
    if (hour < 19) {
      return 'sore';
    }
    return 'malam';
  },
};
