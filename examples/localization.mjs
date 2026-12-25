import { CarbonImmutable, CarbonInterval } from 'radiocarbon';

const d = CarbonImmutable.parse('2026-06-15 14:05:09', 'UTC');

console.log(d.locale('fr').isoFormat('LLLL'));                     // lundi 15 juin 2026 14:05
console.log(d.locale('de').translatedFormat('l, j. F Y'));         // Montag, 15. Juni 2026
console.log(d.locale('ur').diffForHumans('2026-06-15 16:05:09'));  // 2 گھنٹے پہلے
console.log(d.locale('es').calendar('2026-06-14 09:00'));          // mañana a las 14:05
console.log(CarbonInterval.make('P1Y2M').locale('ar').forHumans()); // سنة واحدة شهرين
console.log(CarbonImmutable.parseFromLocale('3 juin 2026', 'fr', 'UTC').toDateString()); // 2026-06-03
