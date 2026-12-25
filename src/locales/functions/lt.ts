/** Ported from Carbon 3.16.1 Lang/lt.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'lt:133': (number: number) => (number === 0 ? '0-is' : number === 3 ? '3-ias' : `${number}-as`),
};
