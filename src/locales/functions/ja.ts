/** Ported from Carbon 3.16.1 Lang/ja.php. */
import type { LocaleDate, LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'ja:62': (current: LocaleDate, other: LocaleDate) =>
    other.week() !== current.week() ? '[来週]dddd LT' : 'dddd LT',
  'ja:70': (current: LocaleDate, other: LocaleDate) =>
    other.week() !== current.week() ? '[先週]dddd LT' : 'dddd LT',
  'ja:79': (number: number, period: string) => {
    switch (period) {
      case 'd':
      case 'D':
      case 'DDD':
        return `${number}日`;
      default:
        return number;
    }
  },
};
