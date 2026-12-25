/** Ported from Carbon 3.16.1 Lang/be.php. */
import type { LocaleDate, LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'be:120': (current: LocaleDate) => {
    switch (current.dayOfWeek()) {
      case 1:
      case 2:
      case 4:
        return '[У мінулы] dddd [ў] LT';
      default:
        return '[У мінулую] dddd [ў] LT';
    }
  },
  'be:126': (number: number, period: string) => {
    switch (period) {
      case 'M':
      case 'd':
      case 'DDD':
      case 'w':
      case 'W':
        return (number % 10 === 2 || number % 10 === 3) && number % 100 !== 12 && number % 100 !== 13
          ? `${number}-і`
          : `${number}-ы`;
      case 'D':
        return `${number}-га`;
      default:
        return number;
    }
  },
  'be:132': (hour: number) => {
    if (hour < 4) return 'ночы';
    if (hour < 12) return 'раніцы';
    if (hour < 17) return 'дня';
    return 'вечара';
  },
};
