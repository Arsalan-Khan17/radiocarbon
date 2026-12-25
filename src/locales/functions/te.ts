/** Ported from Carbon 3.16.1 Lang/te.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'te:64': (hour: number) => {
    if (hour < 4) {
      return 'రాత్రి';
    }
    if (hour < 10) {
      return 'ఉదయం';
    }
    if (hour < 17) {
      return 'మధ్యాహ్నం';
    }
    if (hour < 20) {
      return 'సాయంత్రం';
    }
    return ' రాత్రి';
  },
};
