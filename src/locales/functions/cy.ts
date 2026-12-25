/** Ported from Carbon 3.16.1 Lang/cy.php. */
import type { LocaleFunctions } from './types.js';

const SUFFIXES = [
  '', 'af', 'il', 'ydd', 'ydd', 'ed', 'ed', 'ed', 'fed', 'fed', 'fed', // 1af to 10fed
  'eg', 'fed', 'eg', 'eg', 'fed', 'eg', 'eg', 'fed', 'eg', 'fed', // 11eg to 20fed
];

export const fns: LocaleFunctions = {
  'cy:67': (number: number) =>
    `${number}${
      number > 20
        ? [40, 50, 60, 80, 100].includes(Math.trunc(number))
          ? 'fed'
          : 'ain'
        : (SUFFIXES[number] ?? '')
    }`,
};
