/** Ported from Carbon 3.16.1 Lang/ru.php. */
import type { LocaleDate, LocaleFunctions } from './types.js';

/** PHP strtr($str, array): longest keys first, single left-to-right scan, no re-replacement. */
const strtr = (input: string, pairs: Record<string, string>): string => {
  const keys = Object.keys(pairs)
    .filter((k) => k !== '')
    .sort((a, b) => b.length - a.length);
  let out = '';
  let i = 0;
  outer: while (i < input.length) {
    for (const k of keys) {
      if (input.startsWith(k, i)) {
        out += pairs[k];
        i += k.length;
        continue outer;
      }
    }
    out += input[i];
    i++;
  }
  return out;
};

const transformDiff = (input: string): string =>
  strtr(input, {
    неделя: 'неделю',
    секунда: 'секунду',
    минута: 'минуту',
  });

export const fns: LocaleFunctions = {
  'ru:75': (time: string) => `${transformDiff(time)} назад`,
  'ru:76': (time: string) => `через ${transformDiff(time)}`,
  'ru:77': (time: string) => `${transformDiff(time)} после`,
  'ru:78': (time: string) => `${transformDiff(time)} до`,
  'ru:99': (current: LocaleDate, other: LocaleDate) => {
    if (current.week() !== other.week()) {
      switch (current.dayOfWeek()) {
        case 0:
          return '[В следующее] dddd, [в] LT';
        case 1:
        case 2:
        case 4:
          return '[В следующий] dddd, [в] LT';
        case 3:
        case 5:
        case 6:
          return '[В следующую] dddd, [в] LT';
      }
    }
    if (current.dayOfWeek() === 2) {
      return '[Во] dddd, [в] LT';
    }
    return '[В] dddd, [в] LT';
  },
  'ru:122': (current: LocaleDate, other: LocaleDate) => {
    if (current.week() !== other.week()) {
      switch (current.dayOfWeek()) {
        case 0:
          return '[В прошлое] dddd, [в] LT';
        case 1:
        case 2:
        case 4:
          return '[В прошлый] dddd, [в] LT';
        case 3:
        case 5:
        case 6:
          return '[В прошлую] dddd, [в] LT';
      }
    }
    if (current.dayOfWeek() === 2) {
      return '[Во] dddd, [в] LT';
    }
    return '[В] dddd, [в] LT';
  },
  'ru:146': (number: number, period: string) => {
    switch (period) {
      case 'M':
      case 'd':
      case 'DDD':
        return `${number}-й`;
      case 'D':
        return `${number}-го`;
      case 'w':
      case 'W':
        return `${number}-я`;
      default:
        return number;
    }
  },
  'ru:154': (hour: number) => {
    if (hour < 4) return 'ночи';
    if (hour < 12) return 'утра';
    if (hour < 17) return 'дня';
    return 'вечера';
  },
};
