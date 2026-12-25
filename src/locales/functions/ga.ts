/** Ported from Carbon 3.16.1 Lang/ga.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'ga:70': (number: number) => `${number}${number === 1 ? 'd' : number % 10 === 2 ? 'na' : 'mh'}`,
};
