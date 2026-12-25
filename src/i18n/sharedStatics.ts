/**
 * Static localization + options members that CarbonInterval and CarbonPeriod share with the date
 * classes (Carbon Traits/Options.php → StaticOptions + Localization, Traits/StaticLocalization.php).
 * They read the same factory/translator, so they delegate to the CarbonImmutable implementations.
 */
import { registry } from '../carbon/registry.js';

export const SHARED_STATICS = [
  'getTranslator', 'setTranslator', 'getLocale', 'setLocale', 'setFallbackLocale', 'getFallbackLocale', 'executeWithLocale',
  'localeHasShortUnits', 'localeHasDiffSyntax', 'localeHasDiffOneDayWords', 'localeHasDiffTwoDayWords', 'localeHasPeriodSyntax',
  'getAvailableLocales', 'getAvailableLocalesInfo', 'translateWith', 'getTranslationMessageWith', 'translateTimeString',
  'isStrictModeEnabled', 'shouldOverflowMonths', 'shouldOverflowYears', 'getHumanDiffOptions', 'resetToStringFormat',
] as const;

export function installSharedStatics(target: object): void {
  for (const name of SHARED_STATICS) {
    if (Object.prototype.hasOwnProperty.call(target, name)) continue;
    Object.defineProperty(target, name, {
      configurable: true,
      writable: true,
      value: (...args: unknown[]) => (registry.CarbonImmutable as unknown as Record<string, (...a: unknown[]) => unknown>)[name]!(...args),
    });
  }
}
