/** Ported from Carbon 3.16.1 Lang/ss.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'ss:49': (number: number) => {
    const lastDigit = number % 10;
    return `${number}${Math.trunc((number % 100) / 10) === 1 ? 'e' : lastDigit === 1 || lastDigit === 2 ? 'a' : 'e'}`;
  },
  'ss:58': (hour: number) => {
    if (hour < 11) {
      return 'ekuseni';
    }
    if (hour < 15) {
      return 'emini';
    }
    if (hour < 19) {
      return 'entsambama';
    }
    return 'ebusuku';
  },
};
