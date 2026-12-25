/**
 * The factory running the current creation call (Carbon's "clock"), readable from modules that cannot
 * import the factory without a cycle (intervals, periods, timezones). Set by src/factory/Factory.ts.
 */
export const clockHook: { current: () => unknown } = { current: () => null };

/** The factory active right now, or null (Carbon LocalFactory: the clock captured at construction). */
export function currentClock(): unknown {
  return clockHook.current();
}
