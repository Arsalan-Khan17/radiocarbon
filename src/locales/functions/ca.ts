/** Ported from Carbon 3.16.1 Lang/ca.php. */
import type { LocaleFunctions, LocaleDate } from './types.js';

const art = (current: LocaleDate): string => (current.hour() !== 1 ? 'les' : 'la');

export const fns: LocaleFunctions = {
  'ca:75': (current: LocaleDate) => `[avui a ${art(current)}] LT`,
  'ca:78': (current: LocaleDate) => `[demà a ${art(current)}] LT`,
  'ca:81': (current: LocaleDate) => `dddd [a ${art(current)}] LT`,
  'ca:84': (current: LocaleDate) => `[ahir a ${art(current)}] LT`,
  'ca:87': (current: LocaleDate) => `[el] dddd [passat a ${art(current)}] LT`,
  'ca:92': (number: number, period: string) =>
    `${number}${
      period === 'w' || period === 'W'
        ? 'a'
        : number === 1
          ? 'r'
          : number === 2
            ? 'n'
            : number === 3
              ? 'r'
              : number === 4
                ? 't'
                : 'è'
    }`,
};
