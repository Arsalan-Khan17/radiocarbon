/** Ported from Carbon 3.16.1 Lang/gom_Latn.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'gom_Latn:56': (number: number, period: string) => `${number}${period === 'D' ? 'er' : ''}`,
  'gom_Latn:58': (hour: number) => {
    if (hour < 4) {
      return 'rati';
    }
    if (hour < 12) {
      return 'sokalli';
    }
    if (hour < 16) {
      return 'donparam';
    }
    if (hour < 20) {
      return 'sanje';
    }
    return 'rati';
  },
};
