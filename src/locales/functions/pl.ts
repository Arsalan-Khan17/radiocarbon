/** Ported from Carbon 3.16.1 Lang/pl.php. */
import type { LocaleDate, LocaleFunctions } from './types.js';

/** Faithful port of PHP strtr($str, $array): longest keys first, single left-to-right scan. */
const strtr = (input: string, pairs: Record<string, string>): string => {
  const keys = Object.keys(pairs).filter((k) => k !== '').sort((a, b) => b.length - a.length);
  let out = '';
  let i = 0;
  while (i < input.length) {
    const key = keys.find((k) => input.startsWith(k, i));
    if (key === undefined) {
      out += input[i];
      i++;
    } else {
      out += pairs[key];
      i += key.length;
    }
  }
  return out;
};

export const fns: LocaleFunctions = {
  'pl:56': (time: string) => `za ${strtr(time, { godzina: 'godzinę', minuta: 'minutę', sekunda: 'sekundę' })}`,
  'pl:85': (date: LocaleDate) => {
    switch (date.dayOfWeek()) {
      case 0:
        return '[W niedzielę o] LT';
      case 2:
        return '[We wtorek o] LT';
      case 3:
        return '[W środę o] LT';
      case 6:
        return '[W sobotę o] LT';
      default:
        return '[W] dddd [o] LT';
    }
  },
  'pl:93': (date: LocaleDate) => {
    switch (date.dayOfWeek()) {
      case 0:
        return '[W zeszłą niedzielę o] LT';
      case 3:
        return '[W zeszłą środę o] LT';
      case 6:
        return '[W zeszłą sobotę o] LT';
      default:
        return '[W zeszły] dddd [o] LT';
    }
  },
};
