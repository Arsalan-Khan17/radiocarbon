import { Carbon, CarbonImmutable } from 'radiocarbon';

const d = CarbonImmutable.parse('2026-06-15 14:05:09', 'Asia/Karachi');

console.log(d.toDateTimeString());                     // 2026-06-15 14:05:09
console.log(d.format('l jS \\of F Y h:i A'));          // Monday 15th of June 2026 02:05 PM
console.log(d.addMonthsNoOverflow(8).toDateString());  // 2027-02-15
console.log(d.next(Carbon.FRIDAY).toDateString());     // 2026-06-19
console.log(d.isWeekday(), d.isSameMonth('2026-06-30')); // true true
console.log(d.diffInDays('2026-07-01'));               // 15.41... (signed float, as in Carbon 3)
console.log(d.setTimezone('UTC').toIso8601String());   // 2026-06-15T09:05:09+00:00

const m = Carbon.parse('2026-01-31');
m.addMonth();                                           // mutable: changes m itself
console.log(m.toDateString());                         // 2026-03-03 (Carbon's month overflow)
