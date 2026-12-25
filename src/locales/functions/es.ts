/** Ported from Carbon 3.16.1 Lang/es.php. */
import type { LocaleFunctions, LocaleDate } from './types.js';

const s = (current: LocaleDate): string => (current.hour() !== 1 ? 's' : '');

export const fns: LocaleFunctions = {
  'es:88': (current: LocaleDate) => `[hoy a la${s(current)}] LT`,
  'es:91': (current: LocaleDate) => `[mañana a la${s(current)}] LT`,
  'es:94': (current: LocaleDate) => `dddd [a la${s(current)}] LT`,
  'es:97': (current: LocaleDate) => `[ayer a la${s(current)}] LT`,
  'es:100': (current: LocaleDate) => `[el] dddd [pasado a la${s(current)}] LT`,
};
