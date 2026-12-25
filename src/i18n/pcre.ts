/**
 * Converts the PCRE patterns used in Carbon locale data ("/…/u", "_regexp" keys) into JS RegExps.
 * Supported: delimiters and the i/u/m/s/x flags; PCRE-only syntax found in Carbon's locale files is
 * mapped explicitly (none needed beyond flags as of 3.16.1 — verified by the locale fixtures).
 */
const cache = new Map<string, RegExp | null>();

/**
 * PCRE pattern source → JS 'u'-mode source. PCRE reads a "{" that does not open a valid quantifier
 * ({n}, {n,}, {n,m}) and a stray "}" as literal characters; JS unicode mode rejects them, so they are
 * escaped. Escapes and character classes are copied as they are.
 */
export function pcreSourceToJs(src: string): string {
  let out = '';
  let inClass = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i] as string;
    if (c === '\\') {
      out += c + (src[i + 1] ?? '');
      i++;
      continue;
    }
    if (inClass) {
      if (c === ']') inClass = false;
      out += c;
      continue;
    }
    if (c === '[') {
      inClass = true;
      out += c;
      if (src[i + 1] === '^') out += src[++i];
      if (src[i + 1] === ']') out += `\\${src[++i]}`;
      continue;
    }
    if (c === '{') {
      const q = /^\{\d+(,\d*)?\}/.exec(src.slice(i));
      // nothing to repeat (pattern start, after "(", "(?:", "(?=", "(?<name>", "|"): literal
      if (q && out !== '' && !/(\((\?(:|=|!|<=|<!|<[A-Za-z]\w*>))?|\|)$/.test(out)) {
        out += q[0];
        i += q[0].length - 1;
      } else {
        out += '\\{';
      }
      continue;
    }
    if (c === '}' || c === ']') {
      out += `\\${c}`;
      continue;
    }
    out += c;
  }
  return out;
}

export function pcreToRegExp(pattern: string): RegExp | null {
  const hit = cache.get(pattern);
  if (hit !== undefined) return hit;
  let result: RegExp | null = null;
  const delimiter = pattern[0];
  if (delimiter && !/[A-Za-z0-9\\\s]/.test(delimiter)) {
    const closing = ({ '(': ')', '[': ']', '{': '}', '<': '>' } as Record<string, string>)[delimiter] ?? delimiter;
    const end = pattern.lastIndexOf(closing);
    if (end > 0) {
      const body = pattern.slice(1, end);
      const flags = pattern.slice(end + 1);
      let js = '';
      for (const f of flags) if ('imsu'.includes(f) && !js.includes(f)) js += f;
      let src = pcreSourceToJs(body);
      // \u0000 is a placeholder for escaped '#' while comments are stripped (x flag)
      // oxlint-disable-next-line no-control-regex
      if (flags.includes('x')) src = src.replace(/\\#/g, '\u0000').replace(/#.*$/gm, '').replace(/\s+/g, '').replace(/\u0000/g, '\\#');
      try {
        result = new RegExp(src, js);
      } catch {
        try {
          result = new RegExp(src, js.replace('u', ''));
        } catch {
          result = null;
        }
      }
    }
  }
  cache.set(pattern, result);
  return result;
}

/** PHP preg_match() returning boolean. */
export function pregMatch(pattern: string, subject: string): boolean {
  const re = pcreToRegExp(pattern);
  return re ? re.test(subject) : false;
}
