/** Ported from Carbon 3.16.1 Lang/de.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'de:82': (interval: string = '') => {
    const output = interval.replace(/^(ein|eine|1)\s+/u, '');
    if (/^(ein|1)( Monat| Mon.| Tag| Tg.)/u.test(interval)) {
      return `jeden ${output}`;
    }
    if (/^(ein|1)( Jahr| J.)/u.test(interval)) {
      return `jedes ${output}`;
    }
    return `jede ${output}`;
  },
};
