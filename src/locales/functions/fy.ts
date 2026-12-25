/** Ported from Carbon 3.16.1 Lang/fy.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'fy:64': (number: number) => `${number}${number === 1 || number === 8 || number >= 20 ? 'ste' : 'de'}`,
};
