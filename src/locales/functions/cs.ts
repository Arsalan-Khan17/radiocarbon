/** Ported from Carbon 3.16.1 Lang/cs.php. */
import type { LocaleFunctions } from './types.js';

/** Faithful port of PHP strtr($str, $array): longest keys first, single left-to-right scan. */
const strtr = (input: string, pairs: Record<string, string>): string => {
  const keys = Object.keys(pairs).filter((k) => k !== '').sort((a, b) => b.length - a.length);
  let out = '';
  let i = 0;
  while (i < input.length) {
    const key = keys.find((k) => input.startsWith(k, i));
    if (key === undefined) {
      out += input[i];
      i++;
    } else {
      out += pairs[key];
      i += key.length;
    }
  }
  return out;
};

export const fns: LocaleFunctions = {
  'cs:34': (time: string) => `za ${strtr(time, { hodina: 'hodinu', minuta: 'minutu', sekunda: 'sekundu' })}`,
  'cs:42': (time: string) => {
    let t = strtr(time, { hodina: 'hodinou', minuta: 'minutou', sekunda: 'sekundou' });
    // PCRE without /u: \w is ASCII-only, as in a JS RegExp without the u flag.
    t = t.replace(/hodiny?(?!\w)/g, 'hodinami');
    t = t.replace(/minuty?(?!\w)/g, 'minutami');
    t = t.replace(/sekundy?(?!\w)/g, 'sekundami');
    return `před ${t}`;
  },
};
