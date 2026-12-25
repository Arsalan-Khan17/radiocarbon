/** Ported from Carbon 3.16.1 Lang/cv.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  // PCRE `$` also matches before a final newline.
  'cv:34': (time: string) => `${time}${/сехет\n?$/u.test(time) ? 'рен' : time.includes('ҫул') ? 'тан' : 'ран'}`,
};
