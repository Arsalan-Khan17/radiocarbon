/** Ported from Carbon 3.16.1 Lang/ug.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'ug:49': (number: number, period: string) => {
    switch (period) {
      case 'd':
      case 'D':
      case 'DDD':
        return `${number}-كۈنى`;
      case 'w':
      case 'W':
        return `${number}-ھەپتە`;
      default:
        return number;
    }
  },
  'ug:56': (hour: number, minute: number) => {
    const time = hour * 100 + minute;
    if (time < 600) {
      return 'يېرىم كېچە';
    }
    if (time < 900) {
      return 'سەھەر';
    }
    if (time < 1130) {
      return 'چۈشتىن بۇرۇن';
    }
    if (time < 1230) {
      return 'چۈش';
    }
    if (time < 1800) {
      return 'چۈشتىن كېيىن';
    }
    return 'كەچ';
  },
};
