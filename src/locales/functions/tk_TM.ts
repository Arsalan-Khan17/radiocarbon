/** Ported from Carbon 3.16.1 Lang/tk_TM.php. */
import type { LocaleFunctions } from './types.js';

/** PHP strtr: longest keys first, single left-to-right scan, no re-replacement. */
const strtr = (str: string, map: Record<string, string>): string => {
  const keys = Object.keys(map).filter((k) => k !== '').sort((a, b) => b.length - a.length);
  let out = '';
  let i = 0;
  outer: while (i < str.length) {
    for (const k of keys) {
      if (str.startsWith(k, i)) {
        out += map[k];
        i += k.length;
        continue outer;
      }
    }
    out += str[i];
    i++;
  }
  return out;
};

const transformDiff = (input: string): string =>
  strtr(input, {
    sekunt: 'sekunt',
    hepde: 'hepde',
  });

export const fns: LocaleFunctions = {
  'tk_TM:63': (time: string) => `${transformDiff(time)} ozal`,
  'tk_TM:64': (time: string) => `${transformDiff(time)} soňra`,
  'tk_TM:65': (time: string) => `${transformDiff(time)} soň`,
  'tk_TM:66': (time: string) => `${transformDiff(time)} öň`,
};
