/** Ported from Carbon 3.16.1 Lang/tr.php. */
import type { LocaleFunctions } from './types.js';

const suffixes: Record<number, string> = {
  1: "'inci", 5: "'inci", 8: "'inci", 70: "'inci", 80: "'inci",
  2: "'nci", 7: "'nci", 20: "'nci", 50: "'nci",
  3: "'üncü", 4: "'üncü", 100: "'üncü",
  6: "'ncı",
  9: "'uncu", 10: "'uncu", 30: "'uncu",
  40: "'ıncı", 60: "'ıncı", 90: "'ıncı",
};

export const fns: LocaleFunctions = {
  'tr:75': (number: number, period: string) => {
    switch (period) {
      case 'd':
      case 'D':
      case 'Do':
      case 'DD':
        return number;
      default: {
        if (number === 0) {
          return `${number}'ıncı`;
        }
        const lastDigit = number % 10;
        return `${number}${suffixes[lastDigit] ?? suffixes[(number % 100) - lastDigit] ?? suffixes[number >= 100 ? 100 : -1] ?? ''}`;
      }
    }
  },
};
