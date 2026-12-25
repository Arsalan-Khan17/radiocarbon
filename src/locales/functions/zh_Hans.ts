/** Ported from Carbon 3.16.1 Lang/zh_Hans.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'zh_Hans:66': (number: number, period: string) => {
    switch (period) {
      case 'd':
      case 'D':
      case 'DDD':
        return `${number}日`;
      case 'M':
        return `${number}月`;
      case 'w':
      case 'W':
        return `${number}周`;
      default:
        return number;
    }
  },
  'zh_Hans:74': (hour: number, minute: number) => {
    const time = hour * 100 + minute;
    if (time < 600) {
      return '凌晨';
    }
    if (time < 900) {
      return '早上';
    }
    if (time < 1130) {
      return '上午';
    }
    if (time < 1230) {
      return '中午';
    }
    if (time < 1800) {
      return '下午';
    }
    return '晚上';
  },
};
