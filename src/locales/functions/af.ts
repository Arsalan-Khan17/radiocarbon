/** Ported from Carbon 3.16.1 Lang/af.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'af:67': (number: number) => `${number}${number === 1 || number === 8 || number >= 20 ? 'ste' : 'de'}`,
};
