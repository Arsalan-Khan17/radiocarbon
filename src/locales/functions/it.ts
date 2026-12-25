/** Ported from Carbon 3.16.1 Lang/it.php. */
import type { LocaleFunctions, LocaleDate } from './types.js';

export const fns: LocaleFunctions = {
  // PCRE '$' (no /m, no /D) also matches before a final "\n"; '.' never matches "\n".
  'it:57': (time: string) => `${/^\d.+\n?$/.test(time) ? 'tra' : 'in'} ${time}`,
  'it:87': (date: LocaleDate) =>
    date.dayOfWeek() === 0 ? '[la scorsa] dddd [alle] LT' : '[lo scorso] dddd [alle] LT',
};
