/** Ported from Carbon 3.16.1 Lang/kk.php. */
import type { LocaleFunctions } from './types.js';

const suffixes: Record<number, string> = {
  0: '-ші', 1: '-ші', 2: '-ші', 3: '-ші', 4: '-ші', 5: '-ші', 6: '-шы', 7: '-ші', 8: '-ші', 9: '-шы',
  10: '-шы', 20: '-шы', 30: '-шы', 40: '-шы', 50: '-ші', 60: '-шы', 70: '-ші', 80: '-ші', 90: '-шы', 100: '-ші',
};

export const fns: LocaleFunctions = {
  'kk:69': (number: number) =>
    `${number}${suffixes[number] ?? suffixes[number % 10] ?? suffixes[number >= 100 ? 100 : -1] ?? ''}`,
};
