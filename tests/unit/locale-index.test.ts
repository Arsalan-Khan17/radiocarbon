/** The packed locale index must say the same as the two files it is built from (tools/locales/build-locale-index.mjs). */
import { expect, it } from 'vitest';
import packed from '../../src/data/locale-index.json' with { type: 'json' };
import weekData from '../../src/data/locale-week.json' with { type: 'json' };
import index from '../../src/locales/index.json' with { type: 'json' };

it('src/data/locale-index.json is up to date', () => {
  const ids = packed.locales.split(' ');
  expect(ids).toEqual(index.locales);
  expect(packed.week).toHaveLength(ids.length);
  const weeks = Object.fromEntries(ids.map((id, i) => [id, packed.pairs[parseInt(packed.week[i]!, 36)]]));
  expect(weeks).toEqual(weekData.locales);
});
