/** Ported from Carbon 3.16.1 Lang/tg.php. */
import type { LocaleFunctions } from './types.js';

const suffixes: Record<number, string> = {
  0: '-ум', 1: '-ум', 2: '-юм', 3: '-юм', 4: '-ум', 5: '-ум', 6: '-ум', 7: '-ум', 8: '-ум', 9: '-ум', 10: '-ум',
  12: '-ум', 13: '-ум', 20: '-ум', 30: '-юм', 40: '-ум', 50: '-ум', 60: '-ум', 70: '-ум', 80: '-ум', 90: '-ум',
  100: '-ум',
};

export const fns: LocaleFunctions = {
  'tg:48': (number: number) => {
    if (number === 0) return `${number}-ıncı`;
    return `${number}${suffixes[number] ?? suffixes[number % 10] ?? suffixes[number >= 100 ? 100 : -1] ?? ''}`;
  },
  'tg:80': (hour: number) => {
    if (hour < 4) return 'шаб';
    if (hour < 11) return 'субҳ';
    if (hour < 16) return 'рӯз';
    if (hour < 19) return 'бегоҳ';
    return 'шаб';
  },
};
