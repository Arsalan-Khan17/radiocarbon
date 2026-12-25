/** Ported from Carbon 3.16.1 Lang/lb.php. */
import type { LocaleDate, LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'lb:63': (date: LocaleDate) => {
    const d = date.dayOfWeek();
    return d === 2 || d === 4 ? '[Leschten] dddd [um] LT' : '[Leschte] dddd [um] LT';
  },
};
