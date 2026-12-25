/** Ported from Carbon 3.16.1 Lang/uk.php. */
import type { LocaleDate, LocaleFunctions } from './types.js';

const processHoursFunction = (date: LocaleDate, format: string): string =>
  `${format}о${date.hour() === 11 ? 'б' : ''}] LT`;

const words: Record<'nominative' | 'accusative' | 'genitive', string[]> = {
  nominative: ['неділя', 'понеділок', 'вівторок', 'середа', 'четвер', 'п’ятниця', 'субота'],
  accusative: ['неділю', 'понеділок', 'вівторок', 'середу', 'четвер', 'п’ятницю', 'суботу'],
  genitive: ['неділі', 'понеділка', 'вівторка', 'середи', 'четверга', 'п’ятниці', 'суботи'],
};

// PCRE \s (without UCP) matches only ASCII whitespace.
const ACCUSATIVE_RE = /(\[(В|в|У|у)\])[\t\n\v\f\r ]+dddd/u;
const GENITIVE_RE = /\[?(?:минулої|наступної)?[\t\n\v\f\r ]*\][\t\n\v\f\r ]+dddd/u;

export const fns: LocaleFunctions = {
  'uk:133': (date: LocaleDate) => processHoursFunction(date, '[Сьогодні '),
  'uk:134': (date: LocaleDate) => processHoursFunction(date, '[Завтра '),
  'uk:135': (date: LocaleDate) => processHoursFunction(date, '[У] dddd ['),
  'uk:136': (date: LocaleDate) => processHoursFunction(date, '[Вчора '),
  'uk:137': (date: LocaleDate) => {
    switch (date.dayOfWeek()) {
      case 0:
      case 3:
      case 5:
      case 6:
        return processHoursFunction(date, '[Минулої] dddd [');
      default:
        return processHoursFunction(date, '[Минулого] dddd [');
    }
  },
  'uk:143': (number: number, period: string) => {
    switch (period) {
      case 'M':
      case 'd':
      case 'DDD':
      case 'w':
      case 'W':
        return `${number}-й`;
      case 'D':
        return `${number}-го`;
      default:
        return number;
    }
  },
  'uk:148': (hour: number) => {
    if (hour < 4) return 'ночі';
    if (hour < 12) return 'ранку';
    if (hour < 17) return 'дня';
    return 'вечора';
  },
  'uk:167': (_date: LocaleDate, format: string | null | undefined, index: number) => {
    const f = format ?? '';
    const nounCase = ACCUSATIVE_RE.test(f) ? 'accusative' : GENITIVE_RE.test(f) ? 'genitive' : 'nominative';
    return words[nounCase][index] ?? null;
  },
};
