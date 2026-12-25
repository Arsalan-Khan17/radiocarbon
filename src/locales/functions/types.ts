/**
 * Hand-ported Carbon locale closures (TECHNICAL-DECISIONS D-13).
 *
 * Each module src/locales/functions/<locale>.ts ports the closures *defined* in Carbon's
 * Lang/<locale>.php, keyed "<locale>:<line>" (the id written by tools/locales/convert.php).
 * Every port is verified against PHP-evaluated outputs (tests/unit/locale-closures.test.ts).
 *
 * Calendar closures receive radiocarbon date objects: PHP properties are methods (D-04), e.g.
 * `$date->dayOfWeek` → `date.dayOfWeek()`, `$current->week` → `current.week()`.
 */
import type { CarbonBase } from '../../carbon/CarbonBase.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type LocaleFunction = (...args: any[]) => string | number | null | undefined;
export type LocaleFunctions = Record<string, LocaleFunction>;
export type LocaleDate = CarbonBase;
