/** Ported from Carbon 3.16.1 Lang/ka.php. */
import type { LocaleFunctions, LocaleDate } from './types.js';

/** Faithful PHP strtr($str, array): longest key first at each position, no re-replacement. */
const strtr = (str: string, pairs: Record<string, string>): string => {
  const keys = Object.keys(pairs)
    .filter((k) => k !== '')
    .sort((a, b) => b.length - a.length);
  if (keys.length === 0) {
    return str;
  }
  let out = '';
  let i = 0;
  while (i < str.length) {
    const key = keys.find((k) => str.startsWith(k, i));
    if (key !== undefined) {
      out += pairs[key];
      i += key.length;
    } else {
      out += str[i];
      i++;
    }
  }
  return out;
};

const flip = (pairs: Record<string, string>): Record<string, string> => {
  const flipped: Record<string, string> = {};
  for (const [k, v] of Object.entries(pairs)) {
    flipped[v] = k;
  }
  return flipped;
};

const replaceBoth = (time: string, replacements: Record<string, string>): string =>
  strtr(strtr(time, flip(replacements)), replacements);

const AGO_AFTER = {
  'წელი': 'წლის',
  'თვე': 'თვის',
  'კვირა': 'კვირის',
  'დღე': 'დღის',
  'საათი': 'საათის',
  'წუთი': 'წუთის',
  'წამი': 'წამის',
};

const FROM_NOW = {
  'წელი': 'წელიწადში',
  'კვირა': 'კვირაში',
  'დღე': 'დღეში',
  'თვე': 'თვეში',
  'საათი': 'საათში',
  'წუთი': 'წუთში',
  'წამი': 'წამში',
};

const BEFORE = {
  'წელი': 'წლით',
  'თვე': 'თვით',
  'კვირა': 'კვირით',
  'დღე': 'დღით',
  'საათი': 'საათით',
  'წუთი': 'წუთით',
  'წამი': 'წამით',
};

export const fns: LocaleFunctions = {
  'ka:52': (time: string) => `${replaceBoth(time, AGO_AFTER)} წინ`,
  'ka:74': (time: string) => replaceBoth(time, FROM_NOW),
  'ka:96': (time: string) => `${replaceBoth(time, AGO_AFTER)} შემდეგ`,
  'ka:118': (time: string) => `${replaceBoth(time, BEFORE)} ადრე`,
  'ka:155': (current: LocaleDate, other: LocaleDate) =>
    `${current.isSameWeek(other) ? '' : '[შემდეგ] '}dddd, LT[-ზე]`,
  'ka:162': (number: number) => {
    if (number === 0) {
      return number;
    }
    if (number === 1) {
      return `${number}-ლი`;
    }
    if (number < 20 || (number <= 100 && number % 20 === 0) || number % 100 === 0) {
      return `მე-${number}`;
    }
    return `${number}-ე`;
  },
  'ka:187': (hour: number) => {
    if (hour >= 4) {
      if (hour < 11) {
        return 'დილის';
      }
      if (hour < 16) {
        return 'შუადღის';
      }
      if (hour < 22) {
        return 'საღამოს';
      }
    }
    return 'ღამის';
  },
};
