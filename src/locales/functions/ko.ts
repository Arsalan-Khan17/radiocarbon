/** Ported from Carbon 3.16.1 Lang/ko.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'ko:79': (number: number, period: string) => {
    switch (period) {
      case 'd':
      case 'D':
      case 'DDD':
        return `${number}일`;
      case 'M':
        return `${number}월`;
      case 'w':
      case 'W':
        return `${number}주`;
      default:
        return number;
    }
  },
};
