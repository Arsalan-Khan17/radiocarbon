/** Ported from Carbon 3.16.1 Lang/oc.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'oc:88': (number: number, period: string = '') => {
    const n = Math.trunc(number);
    let ordinal = n === 1 ? 'èr' : n === 2 ? 'nd' : 'en';

    // feminine for week, hour, minute, second
    // PCRE '$' (no /m, no /D) also matches before a final "\n".
    if (/^[wWhHgGis]\n?$/.test(period)) {
      ordinal += 'a';
    }

    return `${number}${ordinal}`;
  },
};
