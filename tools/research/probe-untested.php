<?php
// Measures Carbon 3.16.1 behaviour of the members that the generated fixtures could not call
// (callbacks, translator/factory objects, static state). Values are used by
// tests/unit/untested-members*.test.ts. Run from the repo root: php tools/research/probe-untested.php
require __DIR__ . '/../carbon-reference/vendor/autoload.php';
use Carbon\Carbon; use Carbon\CarbonImmutable; use Carbon\CarbonInterval; use Carbon\CarbonPeriod; use Carbon\CarbonPeriodImmutable;
use Carbon\CarbonInterface; use Carbon\FactoryImmutable; use Carbon\Translator;
date_default_timezone_set('UTC');
CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-06-15 10:20:30', 'UTC'));
$out = [];
register_shutdown_function(function () { if ((error_get_last()['type'] ?? 0) === E_ERROR) fwrite(STDOUT, "\nFAILED IN: " . $GLOBALS["cur"] . "\n"); });
$t = function ($k, $f) use (&$out) { $GLOBALS["cur"] = $k; try { $out[$k] = $f(); } catch (Throwable $e) { $out[$k] = ['error' => (new ReflectionClass($e))->getShortName(), 'message' => $e->getMessage()]; } };

// --- differences ---------------------------------------------------------------------------
$a = CarbonImmutable::parse('2026-01-01 00:00:00.250000', 'UTC');
$b = CarbonImmutable::parse('2026-01-03 05:07:09.500000', 'UTC');
$dur = fn ($d) => ['negative' => $d->negative, 'seconds' => $d->seconds, 'nanoseconds' => $d->nanoseconds];
$t('diffAsDuration', fn () => $dur($a->diffAsDuration($b)));
$t('diffAsDurationNeg', fn () => $dur($b->diffAsDuration($a)));
$t('diffAsDurationAbs', fn () => $dur($b->diffAsDuration($a, true)));
$t('diffAsDurationTz', fn () => $dur(CarbonImmutable::parse('2026-03-29 00:00', 'Europe/London')->diffAsDuration(CarbonImmutable::parse('2026-03-29 12:00', 'Asia/Karachi'))));
$s = CarbonImmutable::parse('2026-06-01 00:00', 'UTC'); $e = CarbonImmutable::parse('2026-06-15 00:00', 'UTC');
$t('diffFilteredQuarterHours', fn () => $s->diffFiltered(CarbonInterval::minutes(15), fn (CarbonInterface $d) => $d->minute === 0, $s->addHours(5)));
$t('diffFilteredNeg', fn () => $s->addHours(5)->diffFiltered(CarbonInterval::minutes(15), fn ($d) => $d->minute === 0, $s));
$t('diffFilteredAbs', fn () => $s->addHours(5)->diffFiltered(CarbonInterval::minutes(15), fn ($d) => $d->minute === 0, $s, true));
$t('diffFilteredDays', fn () => $s->diffFiltered(CarbonInterval::days(2), fn ($d) => $d->isWeekend(), $e));
$t('diffInDaysFiltered', fn () => $s->diffInDaysFiltered(fn ($d) => $d->isWeekend(), $e));
$t('diffInDaysFilteredNeg', fn () => $e->diffInDaysFiltered(fn ($d) => $d->day % 5 === 0, $s));
$t('diffInDaysFilteredAbs', fn () => $e->diffInDaysFiltered(fn ($d) => $d->day % 5 === 0, $s, true));
$t('diffInHoursFiltered', fn () => $s->diffInHoursFiltered(fn ($d) => $d->hour >= 9 && $d->hour < 17, $s->addDays(2)));
$t('diffInHoursFilteredNow', fn () => CarbonImmutable::parse('2026-06-15 00:00')->diffInHoursFiltered(fn ($d) => $d->hour % 2 === 0));

// --- conversions -------------------------------------------------------------------------------
$k = CarbonImmutable::parse('2026-06-15 10:20:30.123456', 'Asia/Karachi');
$t('toDateTime', fn () => [get_class($k->toDateTime()), $k->toDateTime()->format('Y-m-d H:i:s.u e P')]);
$t('toDateTimeImmutable', fn () => [get_class($k->toDateTimeImmutable()), $k->toDateTimeImmutable()->format('Y-m-d H:i:s.u e P')]);
$t('cleanupDumpProperties', fn () => [get_class($k->cleanupDumpProperties()), $k->cleanupDumpProperties() === $k]);

// --- localization statics --------------------------------------------------------------------
$t('executeWithLocale', fn () => CarbonImmutable::executeWithLocale('fr', fn ($loc, $tr) => [$loc, $tr->trans('year', ['%count%' => 2, ':count' => 2]), CarbonImmutable::getLocale(), CarbonImmutable::parse('2026-06-15')->dayName]));
$t('executeWithLocaleAfter', fn () => CarbonImmutable::getLocale());
$t('executeWithLocaleUnknown', fn () => CarbonImmutable::executeWithLocale('xx_NOPE', fn ($loc) => $loc));
$t('executeWithLocaleEnGb', fn () => CarbonImmutable::executeWithLocale('en_GB', fn ($loc) => $loc));
$t('executeWithLocaleInterval', fn () => CarbonInterval::executeWithLocale('de', fn ($loc) => [$loc, CarbonInterval::hours(3)->forHumans()]));
$t('executeWithLocalePeriod', fn () => CarbonPeriod::executeWithLocale('es', fn ($loc) => $loc));
$fr = Translator::get('fr');
$t('getTranslationMessageWith', fn () => [
  CarbonImmutable::getTranslationMessageWith($fr, 'months.1'),
  CarbonImmutable::getTranslationMessageWith($fr, 'months.1', 'de'),
  CarbonImmutable::getTranslationMessageWith($fr, 'nope'),
  CarbonImmutable::getTranslationMessageWith($fr, 'nope', null, 'dflt'),
  CarbonImmutable::getTranslationMessageWith($fr, 'year'),
]);
$t('translateWith', fn () => [
  CarbonImmutable::translateWith($fr, 'year', [':count' => 3], 3),
  CarbonImmutable::translateWith($fr, 'year', [':count' => 1], 1),
  CarbonImmutable::translateWith($fr, 'ago', [':time' => '2 jours']),
  CarbonImmutable::translateWith($fr, 'nope'),
  CarbonImmutable::translateWith(Translator::get('ar'), 'day', [':count' => 3], 3),
]);
$t('translateWithInterval', fn () => CarbonInterval::translateWith(Translator::get('de'), 'hour', [':count' => 2], 2));
$t('translateWithPeriod', fn () => CarbonPeriod::translateWith(Translator::get('de'), 'period_recurrences', [':count' => 2], 2));
$t('getTranslationMessageWithInterval', fn () => CarbonInterval::getTranslationMessageWith(Translator::get('de'), 'hour'));

// to-string format
$t('resetToStringFormat', function () {
  $d = CarbonImmutable::parse('2026-06-15 10:20:30');
  CarbonImmutable::setToStringFormat('d/m/Y'); $x = (string) $d;
  CarbonImmutable::resetToStringFormat(); $y = (string) $d;
  return [$x, $y];
});
$t('resetToStringFormatInterval', function () {
  CarbonImmutable::setToStringFormat('d/m/Y');
  CarbonInterval::resetToStringFormat();
  return (string) CarbonImmutable::parse('2026-06-15 10:20:30');
});

// fallback locale
$t('frOnlyKeys', function () {
  $de = Translator::get('de')->getMessages('de'); $frm = Translator::get('fr')->getMessages('fr');
  return array_values(array_diff(array_keys($frm), array_keys($de)));
});
$t('setFallbackLocale', function () {
  CarbonImmutable::setLocale('en');
  $tr = CarbonImmutable::getTranslator();
  $before = CarbonImmutable::getFallbackLocale();
  $tr->setTranslations(['custom_key' => 'Base']);
  CarbonImmutable::setLocale('xx_ZZ_unk');
  return [$before, CarbonImmutable::getLocale()];
});
$t('setFallbackLocale2', function () {
  CarbonImmutable::setLocale('de');
  CarbonImmutable::setFallbackLocale('fr');
  $r = [CarbonImmutable::getFallbackLocale(), CarbonImmutable::getTranslator()->getFallbackLocales(), CarbonImmutable::translateWith(CarbonImmutable::getTranslator(), 'a_day', [':count' => 1]), CarbonImmutable::getTranslator()->trans('period_recurrences', [':count' => 2])];
  return $r;
});
CarbonImmutable::setLocale('en');
$t('setFallbackLocaleFresh', function () {
  $orig = CarbonImmutable::getTranslator();
  $tr = new Translator('de');
  CarbonImmutable::setTranslator($tr);
  $r = [CarbonImmutable::getFallbackLocale(), CarbonImmutable::translateWith($tr, 'millennium', [], 2), isset($tr->getMessages('de')['millennium'])];
  CarbonImmutable::setFallbackLocale('fr');
  $r[] = CarbonImmutable::getFallbackLocale();
  $r[] = $tr->getFallbackLocales();
  $r[] = CarbonImmutable::translateWith($tr, 'millennium', [], 2);
  $r[] = $tr->getMessages('de')['millennium'] ?? null;
  $r[] = $tr->getMessages('de')['year'];
  $r[] = array_key_exists('fr', $tr->getMessages());
  $r[] = CarbonImmutable::parse('2026-06-15')->subCenturies(20)->diffForHumans(CarbonImmutable::parse('2026-06-15'), ['parts' => 1]);
  $r[] = CarbonInterval::make('2000 years')->locale('de')->forHumans();
  CarbonImmutable::setTranslator($orig);
  return $r;
});

// local translator
$t('setLocalTranslator', function () {
  $d = CarbonImmutable::parse('2026-06-15');
  $f = $d->setLocalTranslator(Translator::get('fr'));
  return [$f->dayName, $f->locale, $f->hasLocalTranslator(), $d->hasLocalTranslator(), $f === $d];
});
$t('setLocalTranslatorMutable', function () {
  $d = Carbon::parse('2026-06-15');
  $f = $d->setLocalTranslator(Translator::get('de'));
  return [$f->dayName, $f === $d, $d->locale];
});
$t('setLocalTranslatorInterval', function () {
  $i = CarbonInterval::hours(2);
  $j = $i->setLocalTranslator(Translator::get('fr'));
  return [$j->forHumans(), $j === $i, $i->hasLocalTranslator()];
});
$t('setLocalTranslatorPeriod', function () {
  $p = CarbonPeriod::create('2026-01-01', '2026-01-03');
  $q = $p->setLocalTranslator(Translator::get('fr'));
  return [(string) $q, $q === $p];
});
$t('setLocalTranslatorPeriodImmutable', function () {
  $p = CarbonPeriodImmutable::create('2026-01-01', '2026-01-03');
  $q = $p->setLocalTranslator(Translator::get('fr'));
  return [(string) $q, $q === $p, (string) $p];
});

// global translator
$t('setTranslator', function () {
  $orig = CarbonImmutable::getTranslator();
  $tr = new Translator('de');
  Carbon::setTranslator($tr);
  $r = [CarbonImmutable::getTranslator() === $tr, Carbon::getTranslator() === $tr, CarbonImmutable::parse('2026-06-15')->dayName, Carbon::parse('2026-06-15')->dayName, CarbonInterval::getTranslator() === $tr, CarbonImmutable::getLocale()];
  CarbonImmutable::setTranslator($orig);
  return $r;
});
$t('setTranslatorInterval', function () {
  $orig = CarbonImmutable::getTranslator();
  $tr = new Translator('fr');
  CarbonInterval::setTranslator($tr);
  $r = [CarbonImmutable::getTranslator() === $tr, CarbonInterval::days(2)->forHumans()];
  CarbonImmutable::setTranslator($orig);
  return $r;
});
$t('setTranslatorPeriod', function () {
  $orig = CarbonImmutable::getTranslator();
  $tr = new Translator('fr');
  CarbonPeriod::setTranslator($tr);
  $r = [CarbonImmutable::getTranslator() === $tr, (string) CarbonPeriod::create('2026-01-01', '2026-01-03')];
  CarbonImmutable::setTranslator($orig);
  return $r;
});

// --- CarbonInterval statics / step ---------------------------------------------------------------
$t('setCascadeFactors', function () {
  CarbonInterval::setCascadeFactors(['minute' => [60, 'seconds'], 'hour' => [60, 'minutes'], 'day' => [8, 'hours'], 'week' => [5, 'days']]);
  $r = [CarbonInterval::fromString('1d 9h')->cascade()->forHumans(), CarbonInterval::hours(20)->cascade()->forHumans(), CarbonInterval::getFactor('days', 'week'), CarbonInterval::days(12)->cascade()->totalWeeks];
  CarbonInterval::setCascadeFactors(['milliseconds' => [1000, 'microseconds'], 'seconds' => [1000, 'milliseconds'], 'minutes' => [60, 'seconds'], 'hours' => [60, 'minutes'], 'dayz' => [24, 'hours'], 'weeks' => [7, 'dayz'], 'months' => [4, 'weeks'], 'years' => [12, 'months']]);
  return $r;
});
$t('cascadeDefaults', fn () => [CarbonInterval::getCascadeFactors(), CarbonInterval::fromString('1d 9h')->cascade()->forHumans()]);
$t('enableFloatSetters', function () {
  $off = CarbonInterval::hours(0); $off->hours(2.5); $offR = [$off->h, $off->i];
  CarbonInterval::enableFloatSetters();
  $on = CarbonInterval::hours(0); $on->hours(2.5);
  $on2 = CarbonInterval::days(0); $on2->days(1.25);
  $on3 = CarbonInterval::years(0); $on3->years(1.5);
  $r = [$offR, [$on->h, $on->i, $on->s], [$on2->d, $on2->h, $on2->i], [$on3->y, $on3->m, $on3->d]];
  CarbonInterval::enableFloatSetters(false);
  $back = CarbonInterval::hours(0); $back->hours(2.5);
  $r[] = [$back->h, $back->i];
  return $r;
});
$t('setStep', function () {
  $ci = CarbonInterval::day();
  $ci->setStep(fn (CarbonInterface $date, bool $negated) => $negated ? $date->subWeekdays(1) : $date->addWeekdays(1));
  $fri = CarbonImmutable::parse('2026-06-19 08:00');
  $r = [$ci->getStep() !== null, $fri->add($ci)->format('D Y-m-d H:i'), $fri->sub($ci)->format('D Y-m-d H:i'), CarbonImmutable::parse('2026-06-22')->sub($ci)->format('D Y-m-d')];
  $ci->setStep(null);
  $r[] = $fri->add($ci)->format('D Y-m-d');
  $r[] = $ci->getStep();
  return $r;
});
$t('setStepPeriod', function () {
  $ci = CarbonInterval::day();
  $ci->setStep(fn (CarbonInterface $date, bool $negated) => $date->addWeekdays($negated ? -1 : 1));
  return array_map(fn ($d) => $d->format('D d'), CarbonPeriod::create('2026-06-18', $ci, '2026-06-24')->toArray());
});

// --- CarbonPeriod ------------------------------------------------------------------------------
$t('forEach', function () {
  $seen = [];
  CarbonPeriod::create('2026-01-30', '2026-02-02')->forEach(function ($d) use (&$seen) { $seen[] = $d->format('Y-m-d') . ':' . get_class($d); });
  return $seen;
});
$t('forEachImmutable', function () {
  $seen = [];
  CarbonPeriodImmutable::create('2026-01-30', '2 days', 3)->forEach(function ($d) use (&$seen) { $seen[] = $d->format('Y-m-d') . ':' . get_class($d); });
  return $seen;
});
$t('filters', function () {
  $weekday = fn ($d) => $d->isWeekday();
  $p = CarbonPeriod::create('2026-06-12', '2026-06-22');
  $before = array_map(fn ($f) => [$f[0] instanceof Closure ? 'closure' : $f[0], $f[1]], $p->getFilters());
  $p2 = $p->setFilters([[$weekday, 'wd']]);
  $after = array_map(fn ($f) => [$f[0] === $weekday, $f[1]], $p->getFilters());
  $dates = []; foreach ($p as $d) { $dates[] = $d->format('m-d'); if (count($dates) === 6) break; }
  return [$before, $after, $p2 === $p, $dates, $p->hasFilter('wd'), $p->isUnfilteredAndEndLess()];
});
$t('filtersImmutable', function () {
  $p = CarbonPeriodImmutable::create('2026-06-12', '2026-06-16');
  $q = $p->setFilters([[fn ($d) => $d->day % 2 === 0, null]]);
  return [count($p->getFilters()), count($q->getFilters()), (function () use ($q) { $o = []; foreach ($q as $d) { $o[] = $d->format('m-d'); if (count($o) === 4) break; } return $o; })(), $q->isUnfilteredAndEndLess(), array_map(fn ($d) => $d->format('m-d'), $p->toArray())];
});
$t('getIterator', function () {
  $p = CarbonPeriod::create('2026-01-01', '2026-01-03');
  $it = $p->getIterator();
  $r = [get_class($it)];
  foreach ($it as $k => $d) { $r[] = $k . '=' . $d->format('m-d'); }
  return $r;
});
$t('setDateClass', function () {
  $p = CarbonPeriod::create('2026-01-01', '2026-01-02');
  $before = [$p->getDateClass(), get_class($p->current()), (bool) ($p->getOptions() & CarbonPeriod::IMMUTABLE)];
  $q = $p->setDateClass(CarbonImmutable::class);
  return [$before, $q === $p, $p->getDateClass(), get_class($p->toArray()[0]), (bool) ($p->getOptions() & CarbonPeriod::IMMUTABLE)];
});
$t('setDateClassImmutable', function () {
  $p = CarbonPeriodImmutable::create('2026-01-01', '2026-01-02');
  $q = $p->setDateClass(Carbon::class);
  return [$q === $p, $p->getDateClass(), $q->getDateClass(), get_class($q->toArray()[0]), (bool) ($q->getOptions() & CarbonPeriod::IMMUTABLE), get_class($p->toArray()[0])];
});
$t('setDateClassBad', fn () => CarbonPeriod::create('2026-01-01', '2026-01-02')->setDateClass(DateTime::class));
$t('toDatePeriod', function () {
  $p = CarbonPeriod::create('2026-01-01 10:00', '1 day', '2026-01-03 10:00');
  $dp = $p->toDatePeriod();
  return [get_class($dp), array_map(fn ($d) => get_class($d) . ' ' . $d->format('Y-m-d H:i'), iterator_to_array($dp)), $dp->getDateInterval()->format('%d')];
});

// --- FactoryImmutable ---------------------------------------------------------------------------
$t('humanDiffOptions', function () {
  $f = new FactoryImmutable();
  $r = [$f->getHumanDiffOptions()];
  $f->setHumanDiffOptions(CarbonInterface::NO_ZERO_DIFF);
  $r[] = $f->getHumanDiffOptions();
  $now = $f->make('2026-06-15 10:20:30');
  $r[] = $now->diffForHumans($now);
  $f->enableHumanDiffOption(CarbonInterface::JUST_NOW);
  $r[] = $f->getHumanDiffOptions();
  $r[] = $f->make('2026-06-15 10:20:30')->diffForHumans($f->make('2026-06-15 10:20:30'));
  $f->disableHumanDiffOption(CarbonInterface::NO_ZERO_DIFF);
  $r[] = $f->getHumanDiffOptions();
  $f->disableHumanDiffOption(CarbonInterface::JUST_NOW);
  $r[] = $f->getHumanDiffOptions();
  $r[] = $f->make('2026-06-15 10:20:30')->diffForHumans($f->make('2026-06-15 10:20:30'));
  $r[] = CarbonImmutable::getHumanDiffOptions();
  return $r;
});
$t('settings', function () {
  $f = new FactoryImmutable(['locale' => 'fr']);
  $r = [$f->getSettings()];
  $f->mergeSettings(['timezone' => 'Asia/Karachi', 'locale' => 'de']);
  $r[] = $f->getSettings();
  $d = $f->make('2026-06-15 10:00');
  $r[] = [$d->tzName, $d->locale, $d->dayName];
  $r[] = $f->setSettings(['strictMode' => false]) === $f;
  $r[] = $f->getSettings();
  $d2 = $f->make('2026-06-15 10:00');
  $r[] = [$d2->tzName, $d2->locale];
  $r[] = $f->mergeSettings(['monthOverflow' => false]) === $f;
  $r[] = $f->getSettings();
  $r[] = $f->make('2026-01-31')->addMonth()->toDateString();
  return $r;
});
$t('setClassName', function () {
  $f = new FactoryImmutable();
  $r = [$f->getClassName()];
  $r[] = $f->setClassName(Carbon::class) === $f;
  $r[] = $f->getClassName();
  foreach (['make', 'parse', 'create', 'now'] as $m) { try { $r[] = $m . ':' . get_class($f->$m($m === 'now' ? null : '2026-01-01')); } catch (Throwable $e) { $r[] = $m . ':' . get_class($e); } }
  return $r;
});
$t('setCurrentClock', function () {
  $f = new FactoryImmutable();
  $f->setTestNow(CarbonImmutable::parse('2000-01-02 03:04:05'));
  $r = [FactoryImmutable::getCurrentClock() === null, FactoryImmutable::getInstance() === FactoryImmutable::getDefaultInstance()];
  FactoryImmutable::setCurrentClock($f);
  $r[] = FactoryImmutable::getInstance() === $f;
  $r[] = CarbonImmutable::now()->toDateTimeString();
  FactoryImmutable::setCurrentClock(null);
  $r[] = FactoryImmutable::getInstance() === FactoryImmutable::getDefaultInstance();
  $r[] = CarbonImmutable::now()->toDateTimeString();
  return $r;
});
$t('factorySetTranslator', function () {
  $f = new FactoryImmutable();
  $tr = new Translator('fr');
  $f->setTranslator($tr);
  return [$f->getTranslator() === $tr, $f->make('2026-06-15')->dayName, CarbonImmutable::parse('2026-06-15')->dayName, $f->getLocale(), $f->translateWith($tr, 'year', [':count' => 2], 2), $f->getTranslationMessageWith($tr, 'months.0'), $f->executeWithLocale('de', fn ($l) => [$l, $f->make('2026-06-15')->dayName]), $f->getLocale(), CarbonImmutable::getLocale()];
});
$t('setWeekendDays', function () {
  $f = new FactoryImmutable();
  $f->setWeekendDays([CarbonInterface::FRIDAY, CarbonInterface::SATURDAY]);
  $r = [$f->getWeekendDays(), $f->make('2026-06-19')->isWeekend(), $f->make('2026-06-21')->isWeekend(), CarbonImmutable::parse('2026-06-19')->isWeekend(), CarbonImmutable::getWeekendDays()];
  $r[] = $f->make('2026-06-18')->addWeekdays(1)->toDateString();
  return $r;
});

// --- Translator ----------------------------------------------------------------------------------
$t('getFromCatalogue', function () {
  $tr = new Translator('fr_CA');
  $c = $tr->getCatalogue('fr_CA');
  return [$tr->getFromCatalogue($c, 'months.0'), $tr->getFromCatalogue($c, 'year'), $tr->getFromCatalogue($c, 'nope'), $tr->getFromCatalogue($c, 'nope', 'messages')];
});
$t('setFallbackLocales', function () {
  $tr = new Translator('xx');
  $tr->setMessages('xx', ['hello' => 'Hi']);
  $r = [$tr->getFallbackLocales(), $tr->trans('year', ['%count%' => 1, ':count' => 1])];
  $tr->setFallbackLocales(['de']);
  $r[] = $tr->getFallbackLocales();
  $r[] = $tr->trans('year', ['%count%' => 1, ':count' => 1]);
  $r[] = $tr->trans('hello');
  return $r;
});
$t('setTranslations', function () {
  $tr = new Translator('en');
  $r = [$tr->setTranslations(['custom' => 'Custom :x', 'year' => ':count yr|:count yrs']) === $tr];
  $r[] = $tr->trans('custom', [':x' => '!']);
  $r[] = $tr->trans('year', ['%count%' => 3, ':count' => 3]);
  $r[] = $tr->trans('month', ['%count%' => 3, ':count' => 3]);
  $r[] = CarbonImmutable::parse('2026-06-15')->setLocalTranslator($tr)->diffForHumans(CarbonImmutable::parse('2029-06-15'), CarbonInterface::DIFF_ABSOLUTE);
  return $r;
});
$t('setDirectories', function () {
  $tr = new Translator('en');
  $def = $tr->getDirectories();
  $r = [count($def), $tr->setDirectories([]) === $tr, $tr->getDirectories()];
  $r[] = $tr->setLocale('fr');
  $r[] = $tr->getLocale();
  return $r;
});

echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), "\n";
