/** Ported from Carbon 3.16.1 Lang/sl.php. */
import type { LocaleDate, LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'sl:102': (date: LocaleDate) => {
    switch (date.dayOfWeek()) {
      case 0:
        return '[preteklo] [nedeljo] [ob] LT';
      case 1:
        return '[pretekli] [ponedeljek] [ob] LT';
      case 2:
        return '[pretekli] [torek] [ob] LT';
      case 3:
        return '[preteklo] [sredo] [ob] LT';
      case 4:
        return '[pretekli] [četrtek] [ob] LT';
      case 5:
        return '[pretekli] [petek] [ob] LT';
      case 6:
        return '[preteklo] [soboto] [ob] LT';
      default:
        return null;
    }
  },
};
