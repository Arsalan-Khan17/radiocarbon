/** Ported from Carbon 3.16.1 Lang/bn.php. */
import type { LocaleFunctions } from './types.js';

const bengaliNumbers = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export const fns: LocaleFunctions = {
  'bn:83': (hour: number) => {
    if (hour < 4) {
      return 'রাত';
    }
    if (hour < 10) {
      return 'সকাল';
    }
    if (hour < 17) {
      return 'দুপুর';
    }
    if (hour < 20) {
      return 'বিকাল';
    }
    return 'রাত';
  },
  'bn:104': (number: number) => {
    // str_replace of ASCII digits with Bengali numerals
    const bengaliNumber = String(number).replace(/[0-9]/g, (d) => bengaliNumbers[Number(d)] as string);
    const lastTwoDigits = number % 100;
    if (lastTwoDigits >= 11 && lastTwoDigits <= 19) {
      return `${bengaliNumber}তম`;
    }
    if (number <= 10) {
      switch (number) {
        case 1:
        case 5:
        case 7:
        case 8:
        case 9:
        case 10:
          return `${bengaliNumber}ম`;
        case 2:
        case 3:
          return `${bengaliNumber}য়`;
        case 4:
          return `${bengaliNumber}র্থ`;
        case 6:
          return `${bengaliNumber}ষ্ঠ`;
        default:
          return `${bengaliNumber}তম`;
      }
    }
    return `${bengaliNumber}তম`;
  },
};
