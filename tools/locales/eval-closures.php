<?php
/**
 * Evaluates every locale closure (tools/locales/closures.json) over a test domain with real PHP and
 * writes the results to tests/fixtures/expected/locale-closures.json. The TS ports in
 * src/locales/functions/*.ts are checked against this file (tests/unit/locale-closures.test.ts).
 *
 * Usage: php -d date.timezone=UTC tools/locales/eval-closures.php
 */
require __DIR__ . '/../carbon-reference/vendor/autoload.php';

use Carbon\CarbonImmutable;
use Carbon\CarbonInterval;

$langDir = __DIR__ . '/../carbon-reference/vendor/nesbot/carbon/src/Carbon/Lang';
$closures = json_decode(file_get_contents(__DIR__ . '/closures.json'), true);
$byId = [];
foreach ($closures as $c) $byId[$c['id']] = $c;

// Re-obtain the Closure objects from the defining files.
$fns = [];
function collect(array $a, string $file, array &$fns): void
{
    foreach ($a as $v) {
        if ($v instanceof Closure) {
            $r = new ReflectionFunction($v);
            $fns[basename($r->getFileName(), '.php') . ':' . $r->getStartLine()] = $v;
        } elseif (is_array($v)) {
            collect($v, $file, $fns);
        }
    }
}
foreach (glob("$langDir/*.php") as $f) collect(include $f, $f, $fns);

$dateEnc = fn (CarbonImmutable $d) => $d->format('Y-m-d H:i:s');
$results = [];
foreach ($byId as $id => $meta) {
    $fn = $fns[$id] ?? null;
    if (!$fn) continue;
    $keys = array_values(array_unique(array_merge(...array_values($meta['keys']))));
    $kind = $keys[0];
    $locale = explode(':', $id)[0];
    $n = count($meta['params']);
    $cases = [];
    $call = function (array $args) use ($fn, &$cases) {
        try {
            $r = $fn(...$args);
            $cases[] = ['args' => $args, 'result' => $r];
        } catch (Throwable $e) {
            $cases[] = ['args' => $args, 'error' => get_class($e)];
        }
    };
    if ($kind === 'ordinal') {
        $numbers = array_merge(range(0, 130), [200, 1000, 1001, 1011, 10000, 100000]);
        $periods = ['', 'D', 'd', 'DDD', 'M', 'Q', 'w', 'W', 'Y', 'h', 'H', 'm', 's'];
        foreach ($numbers as $num) foreach ($n >= 2 ? $periods : [''] as $p) $call($n >= 2 ? [$num, $p] : [$num]);
    } elseif ($kind === 'meridiem') {
        foreach (range(0, 23) as $h) foreach ([0, 15, 30, 59] as $mi) foreach ([true, false] as $lower) $call(array_slice([$h, $mi, $lower], 0, max(1, $n)));
    } elseif (str_starts_with($kind, 'calendar.')) {
        $base = CarbonImmutable::parse('2026-06-15 12:00:00', 'UTC');
        foreach ([$base, $base->addWeek(), $base->subWeek()] as $other) {
            for ($dd = -10; $dd <= 10; $dd++) foreach ([0, 9, 13, 23] as $h) {
                $current = $base->addDays($dd)->setTime($h, 30);
                $cases[] = (function () use ($fn, $current, $other, $dateEnc, $n) {
                    try {
                        return ['args' => [['$date' => $dateEnc($current)], ['$date' => $dateEnc($other)]], 'result' => $fn(...array_slice([$current, $other], 0, max(1, $n)))];
                    } catch (Throwable $e) {
                        return ['args' => [['$date' => $dateEnc($current)], ['$date' => $dateEnc($other)]], 'error' => get_class($e)];
                    }
                })();
            }
        }
    } elseif (in_array($kind, ['ago', 'from_now', 'after', 'before', 'period_interval'], true)) {
        $strings = [];
        foreach (['P1Y', 'P2Y', 'P5Y', 'P21Y', 'P1M', 'P2M', 'P5M', 'P11M', 'P1W', 'P2W', 'P3W', 'P1D', 'P2D', 'P3D', 'P4D', 'P5D', 'P11D', 'P21D', 'P22D', 'PT1H', 'PT2H', 'PT5H', 'PT11H', 'PT21H', 'PT1M', 'PT2M', 'PT5M', 'PT11M', 'PT21M', 'PT22M', 'PT1S', 'PT2S', 'PT5S', 'PT11S', 'PT21S', 'PT45S'] as $spec) {
            foreach ([false, true] as $short) {
                try {
                    $strings[] = CarbonInterval::make($spec)->locale($locale)->forHumans(['short' => $short]);
                } catch (Throwable) {
                }
            }
        }
        $strings[] = '';
        foreach (array_values(array_unique($strings)) as $s) $call([$s]);
    } elseif ($kind === 'weekdays') {
        foreach (range(0, 6) as $i) foreach (['dddd', '[В] dddd', '[минулої] dddd', '[у] dddd, [о] LT', null] as $format) {
            $date = CarbonImmutable::parse('2026-06-14')->addDays($i);
            $cases[] = (function () use ($fn, $date, $format, $i, $dateEnc) {
                return ['args' => [['$date' => $dateEnc($date)], $format, $i], 'result' => $fn($date, $format, $i)];
            })();
        }
    }
    $results[$id] = ['kind' => $kind, 'params' => $meta['params'], 'cases' => $cases];
}
file_put_contents(__DIR__ . '/../../tests/fixtures/expected/locale-closures.json', json_encode(['carbon_version' => \Composer\InstalledVersions::getPrettyVersion('nesbot/carbon'), 'closures' => $results], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
fprintf(STDERR, "%d closures evaluated, %d cases\n", count($results), array_sum(array_map(fn ($r) => count($r['cases']), $results)));
