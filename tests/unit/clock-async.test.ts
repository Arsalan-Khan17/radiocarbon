/** D-15: withTestNow() scopes are isolated per async context (AsyncLocalStorage on Node). */
import { describe, expect, it } from 'vitest';
import { CarbonImmutable, FactoryImmutable } from '../../src/index.js';

const tick = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('withTestNow and async code', () => {
  it('concurrent async scopes keep their own clock', async () => {
    const seen = await Promise.all([
      CarbonImmutable.withTestNow('2001-01-01', async () => {
        await tick(20);
        return CarbonImmutable.now().toDateString();
      }),
      CarbonImmutable.withTestNow('2002-02-02', async () => {
        await tick(5);
        const first = CarbonImmutable.now().toDateString();
        await tick(30);
        return `${first}|${CarbonImmutable.now().toDateString()}`;
      }),
    ]);
    expect(seen).toEqual(['2001-01-01', '2002-02-02|2002-02-02']);
    expect(CarbonImmutable.hasTestNow()).toBe(false);
  });
  it('setTestNow() inside a scope changes that scope only, and the scope ends with the promise', async () => {
    const inner = await CarbonImmutable.withTestNow('2001-01-01', async () => {
      CarbonImmutable.setTestNow('2005-05-05');
      await tick(1);
      return CarbonImmutable.now().toDateString();
    });
    expect(inner).toBe('2005-05-05');
    expect(CarbonImmutable.hasTestNow()).toBe(false);
  });
  it('restores after a rejected promise and a throw', async () => {
    await expect(CarbonImmutable.withTestNow('2001-01-01', async () => { throw new Error('boom'); })).rejects.toThrow('boom');
    expect(() => CarbonImmutable.withTestNow('2001-01-01', () => { throw new Error('sync'); })).toThrow('sync');
    expect(CarbonImmutable.hasTestNow()).toBe(false);
  });
  it('factory scopes stay separate from the default factory', async () => {
    const f = new FactoryImmutable();
    const [a, b] = await Promise.all([
      f.withTestNow('2010-10-10', async () => { await tick(5); return f.now().toDateString(); }),
      CarbonImmutable.withTestNow('2020-02-20', async () => { await tick(10); return CarbonImmutable.now().toDateString(); }),
    ]);
    expect([a, b]).toEqual(['2010-10-10', '2020-02-20']);
  });
  it('sleep() advances a frozen test clock', async () => {
    await CarbonImmutable.withTestNow('2026-01-01 10:00:00', async () => {
      await CarbonImmutable.sleep(90);
      expect(CarbonImmutable.now().toTimeString()).toBe('10:01:30');
    });
  });
});

describe('radiocarbon/testing', () => {
  it('travelTo / travelBack are setTestNow aliases on the default factory', async () => {
    const { travelTo, travelBack } = await import('../../src/testing.js');
    travelTo('1999-12-31 23:59:59');
    expect(CarbonImmutable.now().toDateTimeString()).toBe('1999-12-31 23:59:59');
    travelBack();
    expect(CarbonImmutable.hasTestNow()).toBe(false);
  });
});
