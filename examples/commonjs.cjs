const { CarbonImmutable } = require('radiocarbon');
require('radiocarbon/locales/de');

const d = CarbonImmutable.parse('2026-06-15 14:05:09', 'UTC');
console.log(d.addDays(3).toDateString());           // 2026-06-18
console.log(d.locale('de').isoFormat('dddd LL'));   // Montag 15. Juni 2026
