/** The packed locale index must say the same as the two files it is built from (tools/locales/build-locale-index.mjs). */
import { expect, it } from 'vitest';
import pkg from '../../package.json' with { type: 'json' };
import packed from '../../src/data/locale-index.json' with { type: 'json' };
import weekData from '../../src/data/locale-week.json' with { type: 'json' };
import index from '../../src/locales/index.json' with { type: 'json' };
import { unpackMessages } from '../../src/i18n/registry.js';
import { localeExports, localeFiles, packMessages } from '../../tools/locales/pack.mjs';

it('src/data/locale-index.json is up to date', () => {
  const ids = packed.locales.split(' ');
  expect(ids).toEqual(index.locales);
  expect(packed.week).toHaveLength(ids.length);
  const weeks = Object.fromEntries(ids.map((id, i) => [id, packed.pairs[parseInt(packed.week[i]!, 36)]]));
  expect(weeks).toEqual(weekData.locales);
});

it('package.json exports send every locale id to its file', () => {
  const entries = Object.entries(pkg.exports).filter(([key]) => key.startsWith('./locales/'));
  expect(Object.fromEntries(entries)).toEqual(localeExports());
});

it('packed messages unpack to the same keys, values and order', () => {
  const files = localeFiles();
  expect(files.flatMap((f) => f.ids).sort()).toEqual([...index.locales].sort());
  for (const { messages } of files) {
    expect(JSON.stringify(unpackMessages(packMessages(messages)))).toBe(JSON.stringify(messages));
  }
});
