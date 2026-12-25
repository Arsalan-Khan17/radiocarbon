/** Ported from Carbon 3.16.1 Lang/ky.php. */
import type { LocaleFunctions } from './types.js';

const suffixes: Record<number, string> = {
  0: '-чү', 1: '-чи', 2: '-чи', 3: '-чү', 4: '-чү', 5: '-чи', 6: '-чы', 7: '-чи', 8: '-чи', 9: '-чу',
  10: '-чу', 20: '-чы', 30: '-чу', 40: '-чы', 50: '-чү', 60: '-чы', 70: '-чи', 80: '-чи', 90: '-чу', 100: '-чү',
};

export const fns: LocaleFunctions = {
  'ky:71': (number: number) =>
    `${number}${suffixes[number] ?? suffixes[number % 10] ?? suffixes[number >= 100 ? 100 : -1] ?? ''}`,
};
