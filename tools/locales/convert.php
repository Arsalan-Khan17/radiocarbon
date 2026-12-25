<?php
/**
 * Converts Carbon 3.16.1 locale files (src/Carbon/Lang/*.php) to JSON (TECHNICAL-DECISIONS D-13).
 *
 * - Each locale file is `include`d (so explicit parent merges done by the file itself apply).
 * - Messages are flattened exactly like Symfony's ArrayLoader (nested keys joined with ".").
 * - Every PHP Closure is replaced by {"$fn": "<definingLocale>:<line>"}; the closure source is written
 *   to tools/locales/closures.json so it can be hand-ported to src/locales/functions/*.ts.
 *
 * Usage: php tools/locales/convert.php
 * Output: src/locales/data/<locale>.json, src/locales/index.json, tools/locales/closures.json
 */
require __DIR__ . '/../carbon-reference/vendor/autoload.php';

$langDir = __DIR__ . '/../carbon-reference/vendor/nesbot/carbon/src/Carbon/Lang';
$outDir = __DIR__ . '/../../src/locales/data';
@mkdir($outDir, 0777, true);

$closures = [];

function fnId(Closure $c, array &$closures): string
{
    $r = new ReflectionFunction($c);
    $locale = basename($r->getFileName(), '.php');
    $id = $locale . ':' . $r->getStartLine();
    if (!isset($closures[$id])) {
        $lines = file($r->getFileName());
        $src = implode('', array_slice($lines, $r->getStartLine() - 1, $r->getEndLine() - $r->getStartLine() + 1));
        $closures[$id] = [
            'id' => $id,
            'params' => array_map(fn ($p) => $p->getName(), $r->getParameters()),
            'uses' => array_keys($r->getStaticVariables()),
            'source' => $src,
            'keys' => [],
        ];
    }
    return $id;
}

function flatten(array $messages, string $prefix, array &$closures, string $locale): array
{
    $out = [];
    foreach ($messages as $key => $value) {
        $k = $prefix === '' ? (string) $key : "$prefix.$key";
        if ($value instanceof Closure) {
            $id = fnId($value, $closures);
            $closures[$id]['keys'][$locale][] = $k;
            $out[$k] = ['$fn' => $id];
        } elseif (is_array($value)) {
            foreach (flatten($value, $k, $closures, $locale) as $kk => $vv) {
                $out[$kk] = $vv;
            }
        } elseif (is_float($value) && is_infinite($value)) {
            // JSON has no infinity (Thai eras use INF): tagged value, decoded by src/i18n/registry.ts
            $out[$k] = ['$float' => $value > 0 ? 'INF' : '-INF'];
        } elseif ($value !== null) {
            $out[$k] = $value;
        }
    }
    return $out;
}

$index = [];
foreach (glob("$langDir/*.php") as $file) {
    $locale = basename($file, '.php');
    $data = include $file;
    if (!is_array($data)) continue;
    $flat = flatten($data, '', $closures, $locale);
    file_put_contents("$outDir/$locale.json", json_encode(['locale' => $locale, 'messages' => $flat], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR));
    $index[] = $locale;
}
file_put_contents("$outDir/../index.json", json_encode(['carbon_version' => \Composer\InstalledVersions::getPrettyVersion('nesbot/carbon'), 'locales' => $index], JSON_UNESCAPED_SLASHES) . "\n");
ksort($closures);
file_put_contents(__DIR__ . '/closures.json', json_encode(array_values($closures), JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
fprintf(STDERR, "%d locales, %d distinct closures\n", count($index), count($closures));
