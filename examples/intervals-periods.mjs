import { CarbonImmutable, CarbonInterval, CarbonPeriod } from 'radiocarbon';

const iv = CarbonInterval.create('P1Y2M10DT2H30M');
console.log(iv.forHumans());                                   // 1 year 2 months 1 week 3 days 2 hours 30 minutes
console.log(CarbonInterval.hours(36).cascade().forHumans());  // 1 day 12 hours

const period = CarbonPeriod.create('2026-06-01', '2026-06-14').filter('isWeekday');
console.log(period.count());                                  // 10
for (const day of CarbonPeriod.create('2026-06-01', '2 days', '2026-06-07')) {
  console.log(day.toDateString());                            // 2026-06-01, 2026-06-03, 2026-06-05, 2026-06-07
}
console.log(String(CarbonImmutable.parse('2026-06-01').diff('2026-08-15 12:00'))); // 2 months 2 weeks 12 hours
