/** Ported from Carbon 3.16.1 Lang/gl.php. */
import type { LocaleFunctions, LocaleDate } from './types.js';

const as = (current: LocaleDate): string => (current.hour() !== 1 ? 'ás' : 'á');

export const fns: LocaleFunctions = {
  'gl:46': (time: string) => (time.startsWith('un') ? `n${time}` : `en ${time}`),
  'gl:71': (current: LocaleDate) => `[hoxe ${as(current)}] LT`,
  'gl:74': (current: LocaleDate) => `[mañá ${as(current)}] LT`,
  'gl:77': (current: LocaleDate) => `dddd [${as(current)}] LT`,
  'gl:80': (current: LocaleDate) => `[onte ${current.hour() !== 1 ? 'á' : 'a'}] LT`,
  'gl:83': (current: LocaleDate) => `[o] dddd [pasado ${as(current)}] LT`,
};
