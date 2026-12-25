import { CarbonImmutable, FactoryImmutable } from 'radiocarbon';
import { travelTo, travelBack } from 'radiocarbon/testing';

CarbonImmutable.withTestNow('2000-01-01 00:00:00 UTC', () => {
  console.log(CarbonImmutable.now().toIso8601String());          // 2000-01-01T00:00:00+00:00
});

travelTo('2026-02-28 23:00:00 UTC');
console.log(CarbonImmutable.parse('tomorrow', 'UTC').toDateString()); // 2026-03-01
travelBack();

// a factory has its own settings and clock: good for isolated tests
const f = new FactoryImmutable({ locale: 'fr', timezone: 'Europe/Paris' });
f.setTestNow('2026-07-14 10:00:00');
console.log(f.now().isoFormat('LLLL'));                          // mardi 14 juillet 2026 10:00
