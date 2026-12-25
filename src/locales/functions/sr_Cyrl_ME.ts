/** Ported from Carbon 3.16.1 Lang/sr_Cyrl_ME.php. */
import type { LocaleDate, LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'sr_Cyrl_ME:75': (date: LocaleDate) => {
    switch (date.dayOfWeek()) {
      case 0:
        return '[у недељу у] LT';
      case 3:
        return '[у среду у] LT';
      case 6:
        return '[у суботу у] LT';
      default:
        return '[у] dddd [у] LT';
    }
  },
  'sr_Cyrl_ME:82': (date: LocaleDate) => {
    switch (date.dayOfWeek()) {
      case 0:
        return '[прошле недеље у] LT';
      case 1:
        return '[прошлог понедељка у] LT';
      case 2:
        return '[прошлог уторка у] LT';
      case 3:
        return '[прошле среде у] LT';
      case 4:
        return '[прошлог четвртка у] LT';
      case 5:
        return '[прошлог петка у] LT';
      default:
        return '[прошле суботе у] LT';
    }
  },
};
