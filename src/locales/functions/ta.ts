/** Ported from Carbon 3.16.1 Lang/ta.php. */
import type { LocaleFunctions } from './types.js';

export const fns: LocaleFunctions = {
  'ta:66': (hour: number) => {
    if (hour < 2) {
      return ' யாமம்';
    }
    if (hour < 6) {
      return ' வைகறை';
    }
    if (hour < 10) {
      return ' காலை';
    }
    if (hour < 14) {
      return ' நண்பகல்';
    }
    if (hour < 18) {
      return ' எற்பாடு';
    }
    if (hour < 22) {
      return ' மாலை';
    }
    return ' யாமம்';
  },
};
