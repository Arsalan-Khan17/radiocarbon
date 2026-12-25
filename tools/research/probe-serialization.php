<?php
// Measures Carbon 3.16.1 serialization edge cases (docs/research/measured-behaviours.md §6).
require __DIR__ . '/../carbon-reference/vendor/autoload.php';
use Carbon\Carbon; use Carbon\CarbonImmutable;
date_default_timezone_set('UTC');
$t = function ($k, $f) { try { $v = $f(); echo "$k: ", json_encode($v, JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES), "\n"; } catch (Throwable $e) { echo "$k: ", (new ReflectionClass($e))->getShortName(), ': ', $e->getMessage(), "\n"; } };
$t('mutableIntoImmutable', fn () => CarbonImmutable::fromSerialized(serialize(Carbon::parse('2026-01-01')))->toIso8601String());
$t('immutableIntoMutable', fn () => Carbon::fromSerialized(serialize(CarbonImmutable::parse('2026-01-01')))->toIso8601String());
$t('invalid', fn () => CarbonImmutable::fromSerialized('garbage'));
$amb = CarbonImmutable::parse('2026-11-01 01:30:00', 'America/New_York')->addHour(); // second 01:30 (EST)
$t('ambiguousBefore', fn () => [$amb->format('Y-m-d H:i:s T P'), $amb->getTimestamp()]);
$t('ambiguousAfter', fn () => [($r = CarbonImmutable::fromSerialized($amb->serialize()))->format('Y-m-d H:i:s T P'), $r->getTimestamp()]);
$t('noLocaleWhenGlobal', fn () => serialize(CarbonImmutable::parse('2026-01-01')));
$t('offsetZone', fn () => serialize(CarbonImmutable::parse('2026-01-01 10:00', '+05:30')));
$t('offsetRoundTrip', fn () => CarbonImmutable::fromSerialized(serialize(CarbonImmutable::parse('2026-01-01 10:00', '+05:30')))->format('c e'));
