/** Ported from Carbon 3.16.1 Lang/sk.php. */
import type { LocaleDate, LocaleFunctions } from './types.js';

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

// PHP's /u flag enables PCRE2_UCP, so \b becomes Unicode-aware; emulate it with lookarounds.
// Patterns without /u use the ASCII \b (same as a JS RegExp without the u flag).
const W = '[\\p{L}\\p{N}_]';
const ucp = (word: string): RegExp => new RegExp(`(?<!${W})${word}(?!${W})`, 'gu');

const replacements: [RegExp, string][] = [
  [/\bhodina\b/g, 'hodinou'],
  [/\bminúta\b/g, 'minútou'],
  [/\bsekunda\b/g, 'sekundou'],
  [ucp('deň'), 'dňom'],
  [ucp('týždeň'), 'týždňom'],
  [/\bmesiac\b/g, 'mesiacom'],
  [/\brok\b/g, 'rokom'],
  // $replacementsPlural
  [/\b(?:hodiny|hodín)\b/g, 'hodinami'],
  [/\b(?:minúty|minút)\b/g, 'minútami'],
  [/\b(?:sekundy|sekúnd)\b/g, 'sekundami'],
  [/\bdeň\b/g, 'dňom'],
  [/\bdni\b/g, 'dňami'],
  [ucp('dní'), 'dňami'],
  [/\b(?:týždne|týždňov)\b/g, 'týždňami'],
  [/\b(?:mesiace|mesiacov)\b/g, 'mesiacmi'],
  [/\b(?:roky|rokov)\b/g, 'rokmi'],
];

export const fns: LocaleFunctions = {
  'sk:40': (time: string) => `o ${strtr(time, { hodina: 'hodinu', minúta: 'minútu', sekunda: 'sekundu' })}`,
  'sk:48': (time: string) => {
    let t = time;
    for (const [pattern, replacement] of replacements) {
      t = t.replace(pattern, replacement);
    }
    return `pred ${t}`;
  },
  'sk:139': (date: LocaleDate) => {
    switch (date.dayOfWeek()) {
      case 1:
      case 2:
      case 4:
      case 5:
        return '[minulý] dddd [o] LT';
      default:
        return '[minulá] dddd [o] LT';
    }
  },
};
