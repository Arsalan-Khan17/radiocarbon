/** Ported from Carbon 3.16.1 Lang/he.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'he:63': (hour: number, _minute: number, isLower: boolean) => {
    if (hour < 5) {
      return 'לפנות בוקר';
    }
    if (hour < 10) {
      return 'בבוקר';
    }
    if (hour < 12) {
      return isLower ? 'לפנה"צ' : 'לפני הצהריים';
    }
    if (hour < 18) {
      return isLower ? 'אחה"צ' : 'אחרי הצהריים';
    }
    return 'בערב';
  },
};
