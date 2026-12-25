<?php
/**
 * Compatibility fixture generator (spec §20, TECHNICAL-DECISIONS D-21).
 *
 * Reads hand-written *inputs* from tests/fixtures/cases/*.json and executes each case with
 * real PHP Carbon (tools/carbon-reference, pinned 3.16.1). Writes inputs + PHP results to
 * tests/fixtures/expected/*.json. Expected values are therefore never hand-written.
 *
 * Usage (from repo root):
 *   php -d date.timezone=UTC -d serialize_precision=-1 tools/fixtures/generate.php [area ...]
 *
 * Case format: see tests/fixtures/README.md.
 */
require __DIR__ . '/../carbon-reference/vendor/autoload.php';

use Carbon\CarbonInterface;
use Carbon\CarbonInterval;
use Carbon\CarbonPeriod;
use Carbon\CarbonTimeZone;
use Carbon\FactoryImmutable;

ini_set('serialize_precision', '-1');
ini_set('precision', '17');

$root = dirname(__DIR__, 2);
$casesDir = "$root/tests/fixtures/cases";
$outDir = "$root/tests/fixtures/expected";
@mkdir($outDir, 0777, true);

$only = array_slice($argv, 1);

function classFor(string $short): string
{
    $map = [
        'Carbon' => \Carbon\Carbon::class,
        'CarbonImmutable' => \Carbon\CarbonImmutable::class,
        'CarbonInterval' => CarbonInterval::class,
        'CarbonPeriod' => CarbonPeriod::class,
        'CarbonPeriodImmutable' => \Carbon\CarbonPeriodImmutable::class,
        'CarbonTimeZone' => CarbonTimeZone::class,
        'WeekDay' => \Carbon\WeekDay::class,
        'Month' => \Carbon\Month::class,
        'Unit' => \Carbon\Unit::class,
        'FactoryImmutable' => FactoryImmutable::class,
        'Translator' => \Carbon\Translator::class,
        'Language' => \Carbon\Language::class,
    ];
    if (!isset($map[$short])) {
        throw new RuntimeException("Unknown class $short");
    }
    return $map[$short];
}

/** Decode a JSON argument into a PHP value. */
function decodeArg(mixed $arg, string $dateClass): mixed
{
    if (is_array($arg)) {
        if (array_key_exists('$date', $arg)) {
            $cls = classFor($arg['class'] ?? $dateClass);
            return $cls::parse($arg['$date'], $arg['tz'] ?? null);
        }
        if (array_key_exists('$interval', $arg)) {
            return CarbonInterval::make($arg['$interval']);
        }
        if (array_key_exists('$intervalStatic', $arg)) {
            $call = $arg['$intervalStatic'];
            $method = array_shift($call);
            return CarbonInterval::$method(...$call);
        }
        if (array_key_exists('$tz', $arg)) {
            return new CarbonTimeZone($arg['$tz']);
        }
        if (array_key_exists('$enum', $arg)) {
            [$enum, $case] = explode('::', $arg['$enum']);
            return constant("Carbon\\$enum::$case");
        }
        if (array_key_exists('$const', $arg)) {
            return constant($arg['$const']);
        }
        return array_map(fn ($a) => decodeArg($a, $dateClass), $arg);
    }
    return $arg;
}

/** Encode a PHP result as language-neutral JSON. */
function encodeResult(mixed $value): mixed
{
    if ($value instanceof CarbonInterface) {
        return [
            '$date' => $value->format('Y-m-d\TH:i:s.uP'),
            'tz' => $value->getTimezone()->getName(),
            'class' => (new ReflectionClass($value))->getShortName(),
        ];
    }
    if ($value instanceof CarbonPeriod) {
        // first 20 dates, iterated lazily (a period of microseconds can hold billions of dates)
        $dates = [];
        foreach ($value as $date) {
            $dates[] = encodeResult($date);
            if (count($dates) >= 20) break;
        }
        return [
            '$period' => [
                'start' => encodeResult($value->getStartDate()),
                'end' => encodeResult($value->getEndDate()),
                'interval' => encodeResult($value->getDateInterval()),
                'recurrences' => $value->getRecurrences(),
                'options' => $value->getOptions(),
                'dates' => $dates,
            ],
        ];
    }
    if ($value instanceof \Carbon\Translator) {
        return ['$object' => 'Carbon\\Translator', 'locale' => $value->getLocale()];
    }
    if ($value instanceof \Carbon\Language) {
        return ['$object' => 'Carbon\\Language', 'id' => $value->getId()];
    }
    if ($value instanceof DateInterval && !($value instanceof CarbonInterval)) {
        $value = CarbonInterval::instance($value);
    }
    if ($value instanceof stdClass) {
        return array_map('encodeResult', get_object_vars($value));
    }
    if ($value instanceof CarbonInterval) {
        return [
            '$interval' => [
                'y' => $value->y, 'm' => $value->m, 'd' => $value->d, 'h' => $value->h,
                'i' => $value->i, 's' => $value->s, 'f' => $value->f, 'invert' => $value->invert,
                'days' => $value->days,
            ],
        ];
    }
    if ($value instanceof CarbonTimeZone || $value instanceof DateTimeZone) {
        return ['$tz' => $value->getName()];
    }
    if ($value instanceof UnitEnum) {
        return ['$enum' => (new ReflectionClass($value))->getShortName() . '::' . $value->name];
    }
    if (is_float($value)) {
        if (is_nan($value)) return ['$float' => 'NaN'];
        if (is_infinite($value)) return ['$float' => $value > 0 ? 'INF' : '-INF'];
        return $value;
    }
    if (is_array($value)) {
        return array_map('encodeResult', $value);
    }
    if (is_object($value)) {
        return ['$object' => get_class($value)];
    }
    return $value;
}

function runCase(array $case, array $defaults): array
{
    $cls = $case['class'] ?? $defaults['class'] ?? 'CarbonImmutable';
    $fqcn = classFor($cls);
    $tz = $case['defaultTz'] ?? $defaults['defaultTz'] ?? 'UTC';
    date_default_timezone_set($tz);

    $factory = FactoryImmutable::getDefaultInstance();
    $testNow = $case['testNow'] ?? $defaults['testNow'] ?? null;
    \Carbon\CarbonImmutable::setTestNow($testNow === null ? null : \Carbon\CarbonImmutable::parse($testNow, 'UTC'));

    $locale = $case['locale'] ?? $defaults['locale'] ?? 'en';
    \Carbon\Carbon::setLocale($locale);

    $out = ['id' => $case['id']];
    try {
        if (isset($case['receiver'])) {
            // static constructor, then chain (e.g. ["make", "P1D"] on CarbonInterval)
            $call = $case['receiver'];
            $method = array_shift($call);
            $decoded = array_map(fn ($a) => decodeArg($a, $cls), $call);
            $receiver = $method === '__new' ? new $fqcn(...$decoded) : $fqcn::$method(...$decoded);
            $result = $receiver;
            $chain = $case['chain'] ?? (isset($case['call']) ? [$case['call']] : []);
            foreach ($chain as $call) {
                $method = array_shift($call);
                $result = $result->$method(...array_map(fn ($a) => decodeArg($a, 'CarbonImmutable'), $call));
            }
        } elseif (isset($case['static'])) {
            $call = $case['static'];
            $method = array_shift($call);
            $result = $fqcn::$method(...array_map(fn ($a) => decodeArg($a, $cls), $call));
            $receiver = null;
        } else {
            [$time, $dtz] = $case['date'] + [null, null];
            $receiver = $fqcn::parse($time, $dtz);
            if (isset($case['settings'])) {
                $receiver = $receiver->settings($case['settings']);
            }
            $result = $receiver;
            $chain = $case['chain'] ?? (isset($case['call']) ? [$case['call']] : []);
            foreach ($chain as $call) {
                $method = array_shift($call);
                $target = $result instanceof CarbonInterface || is_object($result) ? $result : $receiver;
                $result = $target->$method(...array_map(fn ($a) => decodeArg($a, $cls), $call));
            }
        }
        $out['expected'] = encodeResult($result);
        if ($receiver !== null && ($case['checkReceiver'] ?? false)) {
            $out['receiverAfter'] = encodeResult($receiver);
        }
    } catch (Throwable $e) {
        $out['expectedError'] = ['class' => (new ReflectionClass($e))->getShortName(), 'message' => $e->getMessage()];
    } finally {
        \Carbon\CarbonImmutable::setTestNow(null);
    }
    return $out;
}

$files = glob("$casesDir/*.json");
$total = 0;
foreach ($files as $file) {
    $area = basename($file, '.json');
    if ($only && !in_array($area, $only, true)) continue;
    $spec = json_decode(file_get_contents($file), true, 512, JSON_THROW_ON_ERROR);
    $defaults = $spec['defaults'] ?? [];
    $results = [];
    foreach ($spec['cases'] as $case) {
        $results[] = array_merge($case, runCase($case, $defaults));
    }
    $payload = [
        'area' => $area,
        'generator' => 'tools/fixtures/generate.php',
        'carbon_version' => \Composer\InstalledVersions::getPrettyVersion('nesbot/carbon'),
        'php_version' => PHP_VERSION,
        'tzdb_version' => timezone_version_get(),
        'defaults' => $defaults,
        'cases' => $results,
    ];
    file_put_contents("$outDir/$area.json", json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION) . "\n");
    $total += count($results);
    fprintf(STDERR, "%-24s %4d cases\n", $area, count($results));
}
fprintf(STDERR, "total %d cases\n", $total);
