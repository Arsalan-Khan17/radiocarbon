<?php
/**
 * Probes Carbon behaviours that drive architecture decisions (Milestone 1).
 * Output is recorded verbatim in docs/research/measured-behaviours.md.
 *
 * Usage: php -d date.timezone=Asia/Karachi tools/carbon-reference/probe-behaviours.php
 */
require __DIR__ . '/vendor/autoload.php';

use Carbon\Carbon;
use Carbon\CarbonImmutable as CI;
use Carbon\CarbonInterval as I;
use Carbon\CarbonPeriod as P;
use Carbon\CarbonPeriodImmutable as PI;

$probes = [
    'carbon_version' => fn () => \Composer\InstalledVersions::getPrettyVersion('nesbot/carbon'),
    'php_version' => fn () => PHP_VERSION,
    'tzdb_version' => fn () => timezone_version_get(),
    'default_tz' => fn () => date_default_timezone_get(),
    'createFromTimestamp(0)->tzName' => fn () => Carbon::createFromTimestamp(0)->tzName,
    'parse("2026-01-01")->tzName' => fn () => Carbon::parse('2026-01-01')->tzName,
    'json_encode(parse("2026-01-01 10:00:00.123456","UTC"))' => fn () => json_encode(Carbon::parse('2026-01-01 10:00:00.123456', 'UTC')),
    '(string) parse("2026-01-01 10:00:00","UTC")' => fn () => (string) Carbon::parse('2026-01-01 10:00:00', 'UTC'),
    'startOfWeek 2026-01-07 locale en' => fn () => Carbon::parse('2026-01-07')->locale('en')->startOfWeek()->toDateString(),
    'startOfWeek 2026-01-07 locale en_US' => fn () => Carbon::parse('2026-01-07')->locale('en_US')->startOfWeek()->toDateString(),
    'startOfWeek 2026-01-07 locale ar' => fn () => Carbon::parse('2026-01-07')->locale('ar')->startOfWeek()->toDateString(),
    'diffForHumans 2026-01-01 vs 2026-12-25 (en)' => fn () => Carbon::parse('2026-01-01')->diffForHumans(Carbon::parse('2026-12-25')),
    'diffForHumans 2026-01-01 vs 2026-12-25 (ur)' => fn () => CI::parse('2026-01-01')->locale('ur')->diffForHumans(CI::parse('2026-12-25')),
    'NY 2026-03-07 12:00 addDay()' => fn () => CI::parse('2026-03-07 12:00', 'America/New_York')->addDay()->toIso8601String(),
    'NY 2026-03-07 12:00 addHours(24)' => fn () => CI::parse('2026-03-07 12:00', 'America/New_York')->addHours(24)->toIso8601String(),
    'NY create 2026-03-08 02:30 (nonexistent)' => fn () => CI::create(2026, 3, 8, 2, 30, 0, 'America/New_York')->toIso8601String(),
    'NY create 2026-11-01 01:30 (ambiguous)' => fn () => CI::create(2026, 11, 1, 1, 30, 0, 'America/New_York')->toIso8601String(),
    'London create 2026-03-29 01:30 (nonexistent)' => fn () => CI::create(2026, 3, 29, 1, 30, 0, 'Europe/London')->toIso8601String(),
    '2024-01-31 addMonth()' => fn () => CI::parse('2024-01-31')->addMonth()->toDateString(),
    '2024-01-31 addMonthNoOverflow()' => fn () => CI::parse('2024-01-31')->addMonthNoOverflow()->toDateString(),
    '2024-02-29 addYear()' => fn () => CI::parse('2024-02-29')->addYear()->toDateString(),
    '2024-02-29 addYearNoOverflow()' => fn () => CI::parse('2024-02-29')->addYearNoOverflow()->toDateString(),
    '2024-01-01 diffInDays("2023-12-25")' => fn () => CI::parse('2024-01-01')->diffInDays('2023-12-25'),
    '2024-01-01 diffInMonths("2024-02-15")' => fn () => CI::parse('2024-01-01')->diffInMonths('2024-02-15'),
    'format("T e P") Asia/Karachi 2026-06-01' => fn () => CI::parse('2026-06-01', 'Asia/Karachi')->format('T e P'),
    'createFromFormat("Y-m-d","2021-02-30")' => fn () => CI::createFromFormat('Y-m-d', '2021-02-30')->toDateString(),
    'createSafe(2021,2,30)' => function () {
        try { CI::createSafe(2021, 2, 30); return 'no exception'; } catch (Throwable $e) { return get_class($e) . ': ' . $e->getMessage(); }
    },
    'parse("last day of next month") with testNow 2026-01-15' => function () {
        CI::setTestNow('2026-01-15 10:00:00');
        $r = CI::parse('last day of next month')->toDateTimeString();
        CI::setTestNow();
        return $r;
    },
    'CarbonInterval add() returns same object' => function () { $a = I::days(2); return var_export($a === $a->add(I::hours(3)), true); },
    'CarbonInterval::days(3)->addHours(5)->addMinutes(30)->totalHours' => fn () => I::days(3)->addHours(5)->addMinutes(30)->totalHours,
    'CarbonPeriod excludeEndDate() returns same object' => function () { $p = P::create('2026-01-01', '2026-01-05'); return var_export($p === $p->excludeEndDate(), true); },
    'CarbonPeriodImmutable excludeEndDate() returns same object' => function () { $p = PI::create('2026-01-01', '2026-01-05'); return var_export($p === $p->excludeEndDate(), true); },
    'CarbonPeriod 2026-01-01..2026-01-10 every 2 days' => fn () => implode(',', array_map(fn ($d) => $d->format('m-d'), P::create('2026-01-01', '2026-01-10')->every('2 days')->toArray())),
];

foreach ($probes as $label => $fn) {
    printf("%-64s => %s\n", $label, $fn());
}
