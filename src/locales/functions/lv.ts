/** Ported from Carbon 3.16.1 Lang/lv.php. */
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

const daysOfWeekLocativum = ['svētdien', 'pirmdien', 'otrdien', 'trešdien', 'ceturtdien', 'piektdien', 'sestdien'];

const transformDiff = (input: string): string =>
  strtr(input, {
    gads: 'gada',
    gadi: 'gadiem',
    gadu: 'gadiem',
    mēnesis: 'mēneša',
    mēneši: 'mēnešiem',
    mēnešu: 'mēnešiem',
    nedēļa: 'nedēļas',
    nedēļas: 'nedēļām',
    nedēļu: 'nedēļām',
    diena: 'dienas',
    dienas: 'dienām',
    dienu: 'dienām',
    stunda: 'stundas',
    stundas: 'stundām',
    stundu: 'stundām',
    minūte: 'minūtes',
    minūtes: 'minūtēm',
    minūšu: 'minūtēm',
    sekunde: 'sekundes',
    sekundes: 'sekundēm',
    sekunžu: 'sekundēm',
  });

export const fns: LocaleFunctions = {
  'lv:76': (time: string) => `pirms ${transformDiff(time)}`,
  'lv:77': (time: string) => `pēc ${transformDiff(time)}`,
  'lv:156': (current: LocaleDate, other: LocaleDate) => {
    if (current.week() !== other.week()) {
      return `[nākošo] [${daysOfWeekLocativum[current.dayOfWeek()]}] [plkst.] LT`;
    }
    return `[${daysOfWeekLocativum[current.dayOfWeek()]}] [plkst.] LT`;
  },
  'lv:164': (current: LocaleDate) => `[pagājušo] [${daysOfWeekLocativum[current.dayOfWeek()]}] [plkst.] LT`,
};
