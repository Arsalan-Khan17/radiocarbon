/** Ported from Carbon 3.16.1 Lang/bg.php. */
import type { LocaleDate, LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'bg:69': (current: LocaleDate) => {
    switch (current.dayOfWeek()) {
      case 0:
      case 3:
      case 6:
        return '[В изминалата] dddd [в] LT';
      default:
        return '[В изминалия] dddd [в] LT';
    }
  },
  'bg:75': (number: number) => {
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
