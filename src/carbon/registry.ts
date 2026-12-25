/**
 * Late-bound class registry. Breaks import cycles between factories, the date classes and
 * other modules (periods, intervals) that need to construct dates.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyClass = any;

export const registry: {
  Carbon: AnyClass | null;
  CarbonImmutable: AnyClass | null;
} = {
  Carbon: null,
  CarbonImmutable: null,
};
