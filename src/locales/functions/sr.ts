/** Ported from Carbon 3.16.1 Lang/sr.php. */
import type { LocaleDate, LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'sr:71': (date: LocaleDate) => {
    switch (date.dayOfWeek()) {
      case 0:
        return '[u nedelju u] LT';
      case 3:
        return '[u sredu u] LT';
      case 6:
        return '[u subotu u] LT';
      default:
        return '[u] dddd [u] LT';
    }
  },
  'sr:78': (date: LocaleDate) => {
    switch (date.dayOfWeek()) {
      case 0:
        return '[prošle nedelje u] LT';
      case 1:
        return '[prošlog ponedeljka u] LT';
      case 2:
        return '[prošlog utorka u] LT';
      case 3:
        return '[prošle srede u] LT';
      case 4:
        return '[prošlog četvrtka u] LT';
      case 5:
        return '[prošlog petka u] LT';
      default:
        return '[prošle subote u] LT';
    }
  },
};
