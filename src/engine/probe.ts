/**
 * Capability probe for a Temporal implementation (D-01).
 *
 * Presence of `globalThis.Temporal` is not enough: Node 24's flagged build lacks
 * `ZonedDateTime.prototype.getTimeZoneTransition` (measured, docs/research/measured-behaviours.md).
 * Returns a list of human-readable failures; empty list = usable.
 */
export function probeTemporal(candidate: unknown): string[] {
  const failures: string[] = [];
  if (candidate === null || typeof candidate !== 'object') {
    return ['not an object'];
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const T = candidate as any;
  const required: Array<[string, unknown]> = [
    ['Instant', T.Instant],
    ['ZonedDateTime', T.ZonedDateTime],
    ['PlainDateTime', T.PlainDateTime],
    ['PlainDate', T.PlainDate],
    ['PlainTime', T.PlainTime],
    ['Duration', T.Duration],
    ['Now', T.Now],
  ];
  for (const [name, value] of required) {
    if (value === undefined) failures.push(`missing Temporal.${name}`);
  }
  if (failures.length) return failures;

  const protoMethods: Array<[string, unknown]> = [
    ['ZonedDateTime#getTimeZoneTransition', T.ZonedDateTime.prototype.getTimeZoneTransition],
    ['ZonedDateTime#withTimeZone', T.ZonedDateTime.prototype.withTimeZone],
    ['ZonedDateTime#startOfDay', T.ZonedDateTime.prototype.startOfDay],
    ['ZonedDateTime#round', T.ZonedDateTime.prototype.round],
    ['Duration#total', T.Duration.prototype.total],
    ['Instant.fromEpochNanoseconds', T.Instant.fromEpochNanoseconds],
    ['Now.instant', T.Now.instant],
  ];
  for (const [name, fn] of protoMethods) {
    if (typeof fn !== 'function') failures.push(`missing ${name}`);
  }
  if (failures.length) return failures;

  try {
    // Gap resolution must match PHP (measured: NY 2026-03-08 02:30 → 03:30-04:00).
    const z = T.PlainDateTime.from('2026-03-08T02:30').toZonedDateTime('America/New_York', { disambiguation: 'compatible' });
    if (z.toString() !== '2026-03-08T03:30:00-04:00[America/New_York]') failures.push(`unexpected DST gap resolution: ${z.toString()}`);
    const tr = T.ZonedDateTime.from('2026-01-01T00:00[Europe/London]').getTimeZoneTransition('next');
    if (!tr || tr.toString() !== '2026-03-29T02:00:00+01:00[Europe/London]') failures.push('getTimeZoneTransition gives unexpected result');
    let rejected = false;
    try {
      T.PlainDate.from('2024-01-31').add({ months: 1 }, { overflow: 'reject' });
    } catch {
      rejected = true;
    }
    if (!rejected) failures.push('overflow:"reject" not honoured');
    if (T.Instant.fromEpochNanoseconds(1n).toString() !== '1970-01-01T00:00:00.000000001Z') failures.push('nanosecond precision');
  } catch (e) {
    failures.push(`probe threw: ${(e as Error).message}`);
  }
  return failures;
}
