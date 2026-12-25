/** Ported from Carbon 3.16.1 Lang/pt.php. */
import type { LocaleFunctions, LocaleDate } from './types.js';

export const fns: LocaleFunctions = {
  'pt:87': (date: LocaleDate) => {
    const d = date.dayOfWeek();
    return d === 0 || d === 6 ? '[Último] dddd [às] LT' : '[Última] dddd [às] LT';
  },
};
