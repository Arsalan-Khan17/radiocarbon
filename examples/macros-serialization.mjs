import { CarbonImmutable } from 'radiocarbon';

CarbonImmutable.macro('isPayday', function () {
  return this.day() === 25;
});
console.log(CarbonImmutable.parse('2026-06-25').isPayday());       // true

const s = CarbonImmutable.parse('2026-06-15 10:20:30.123456', 'Asia/Karachi').locale('fr').serialize();
const back = CarbonImmutable.fromSerialized(s);
console.log(back.toIso8601String(), back.locale());                // 2026-06-15T10:20:30+05:00 fr
console.log(JSON.stringify({ at: back }));                         // {"at":"2026-06-15T05:20:30.123456Z"}

// PHP serialize() output, e.g. from a Laravel cache
const php = 'O:22:"Carbon\\CarbonImmutable":3:{s:4:"date";s:26:"2026-06-15 10:20:30.000000";s:13:"timezone_type";i:3;s:8:"timezone";s:3:"UTC";}';
console.log(CarbonImmutable.fromSerialized(php).toDateTimeString()); // 2026-06-15 10:20:30
