/** Ported from Carbon 3.16.1 Lang/sv.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'sv:69': (number: number) => {
    const lastDigit = number % 10;
    return `${number}${Math.trunc((number % 100) / 10) === 1 ? 'e' : lastDigit === 1 || lastDigit === 2 ? 'a' : 'e'}`;
  },
};
