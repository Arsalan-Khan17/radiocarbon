/** Ported from Carbon 3.16.1 Lang/el.php. */
import type { LocaleDate, LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'el:79': (current: LocaleDate) =>
    current.dayOfWeek() === 6 ? '[το προηγούμενο] dddd [{}] LT' : '[την προηγούμενη] dddd [{}] LT',
};
