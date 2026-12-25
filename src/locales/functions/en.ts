/** Ported from Carbon 3.16.1 Lang/en.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'en:71': (number: number) => {
    const lastDigit = number % 10;
    return `${number}${Math.trunc((number % 100) / 10) === 1 ? 'th' : lastDigit === 1 ? 'st' : lastDigit === 2 ? 'nd' : lastDigit === 3 ? 'rd' : 'th'}`;
  },
};
