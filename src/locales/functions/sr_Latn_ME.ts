/** Ported from Carbon 3.16.1 Lang/sr_Latn_ME.php. */
import type { LocaleDate, LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'sr_Latn_ME:43': (date: LocaleDate) => {
    switch (date.dayOfWeek()) {
      case 0:
        return '[u nedjelju u] LT';
      case 3:
        return '[u srijedu u] LT';
      case 6:
        return '[u subotu u] LT';
      default:
        return '[u] dddd [u] LT';
    }
  },
  'sr_Latn_ME:49': (date: LocaleDate) => {
    switch (date.dayOfWeek()) {
      case 0:
        return '[prošle nedjelje u] LT';
      case 1:
        return '[prošle nedjelje u] LT';
      case 2:
        return '[prošlog utorka u] LT';
      case 3:
        return '[prošle srijede u] LT';
      case 4:
        return '[prošlog četvrtka u] LT';
      case 5:
        return '[prošlog petka u] LT';
      default:
        return '[prošle subote u] LT';
    }
  },
};
