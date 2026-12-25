import { Carbon, CarbonImmutable, CarbonInterval, type CarbonMacros } from 'radiocarbon';

// Declare your macros once so TypeScript knows them.
declare module 'radiocarbon' {
  interface CarbonMacros {
    isPayday(): boolean;
  }
}

CarbonImmutable.macro('isPayday', function (this: CarbonImmutable) {
  return this.day() === 25;
});

const d: CarbonImmutable = CarbonImmutable.parse('2026-06-25', 'UTC');
const payday: boolean = d.isPayday();
const iv: CarbonInterval = d.diff('2027-01-01');
const friday: number = Carbon.FRIDAY;

console.log(payday, iv.forHumans({ parts: 2 }), d.next(friday).toDateString()); // true 6 months 1 week 2026-06-26
export type { CarbonMacros };
