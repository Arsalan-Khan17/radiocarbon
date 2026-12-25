/** Ported from Carbon 3.16.1 Lang/hr.php. */
import type { LocaleDate, LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'hr:73': (date: LocaleDate) => {
    switch (date.dayOfWeek()) {
      case 0:
        return '[u] [nedjelju] [u] LT';
      case 3:
        return '[u] [srijedu] [u] LT';
      case 6:
        return '[u] [subotu] [u] LT';
      default:
        return '[u] dddd [u] LT';
    }
  },
  'hr:80': (date: LocaleDate) => {
    switch (date.dayOfWeek()) {
      case 0:
      case 3:
        return '[prošlu] dddd [u] LT';
      case 6:
        return '[prošle] [subote] [u] LT';
      default:
        return '[prošli] dddd [u] LT';
    }
  },
};
