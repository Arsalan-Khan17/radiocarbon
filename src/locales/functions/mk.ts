/** Ported from Carbon 3.16.1 Lang/mk.php. */
import type { LocaleDate, LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'mk:71': (date: LocaleDate) => {
    switch (date.dayOfWeek()) {
      case 0:
      case 3:
      case 6:
        return '[Изминатата] dddd [во] LT';
      default:
        return '[Изминатиот] dddd [во] LT';
    }
  },
  'mk:77': (number: number) => {
    const lastDigit = number % 10;
    const last2Digits = number % 100;
    if (number === 0) return `${number}-ев`;
    if (last2Digits === 0) return `${number}-ен`;
    if (last2Digits > 10 && last2Digits < 20) return `${number}-ти`;
    if (lastDigit === 1) return `${number}-ви`;
    if (lastDigit === 2) return `${number}-ри`;
    if (lastDigit === 7 || lastDigit === 8) return `${number}-ми`;
    return `${number}-ти`;
  },
};
