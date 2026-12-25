/** Ported from Carbon 3.16.1 Lang/hy.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'hy:62': (number: number, period: string) => {
    switch (period) {
      case 'DDD':
      case 'w':
      case 'W':
      case 'DDDo':
        return `${number}${number === 1 ? '-ին' : '-րդ'}`;
      default:
        return number;
    }
  },
  'hy:68': (hour: number) => {
    if (hour < 4) return 'գիշերվա';
    if (hour < 12) return 'առավոտվա';
    if (hour < 17) return 'ցերեկվա';
    return 'երեկոյան';
  },
};
