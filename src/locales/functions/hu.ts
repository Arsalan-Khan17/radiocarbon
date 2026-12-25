/** Ported from Carbon 3.16.1 Lang/hu.php. */
import type { LocaleDate, LocaleFunctions } from './types.js';

const huWeekEndings = ['vasárnap', 'hétfőn', 'kedden', 'szerdán', 'csütörtökön', 'pénteken', 'szombaton'];

export const fns: LocaleFunctions = {
  'hu:105': (date: LocaleDate) => `[${huWeekEndings[date.dayOfWeek()]}] LT[-kor]`,
  'hu:109': (date: LocaleDate) => `[múlt ${huWeekEndings[date.dayOfWeek()]}] LT[-kor]`,
};
