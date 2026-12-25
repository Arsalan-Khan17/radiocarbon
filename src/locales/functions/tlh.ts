/** Ported from Carbon 3.16.1 Lang/tlh.php. */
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

export const fns: LocaleFunctions = {
  'tlh:26': (time: string) => {
    const output = strtr(time, { jaj: 'Hu’', jar: 'wen', DIS: 'ben' });
    return output === time ? `${time} ret` : output;
  },
  'tlh:35': (time: string) => {
    const output = strtr(time, { jaj: 'leS', jar: 'waQ', DIS: 'nem' });
    return output === time ? `${time} pIq` : output;
  },
};
