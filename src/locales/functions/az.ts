/** Ported from Carbon 3.16.1 Lang/az.php. */
import type { LocaleFunctions } from './types.js';

const suffixes: Record<number, string> = {
  1: '-inci', 5: '-inci', 8: '-inci', 70: '-inci', 80: '-inci',
  2: '-nci', 7: '-nci', 20: '-nci', 50: '-nci',
  3: '-üncü', 4: '-üncü', 100: '-üncü',
  6: '-ncı',
  9: '-uncu', 10: '-uncu', 30: '-uncu',
  60: '-ıncı', 90: '-ıncı',
};

export const fns: LocaleFunctions = {
  'az:77': (number: number) => {
    if (number === 0) {
      return `${number}-ıncı`;
    }
    const lastDigit = number % 10;
    return `${number}${suffixes[lastDigit] ?? suffixes[(number % 100) - lastDigit] ?? suffixes[number >= 100 ? 100 : -1] ?? ''}`;
  },
  'az:107': (hour: number) => {
    if (hour < 4) return 'gecə';
    if (hour < 12) return 'səhər';
    if (hour < 17) return 'gündüz';
    return 'axşam';
  },
};
