<?php
/**
 * Dumps the complete public API surface of Carbon 3.x via Reflection.
 *
 * Captures, per class:
 *  - real public methods (own, trait-provided, inherited from DateTime/DateTimeZone/DatePeriod/DateInterval)
 *  - magic methods declared by @method docblock tags (Carbon routes these through __call/__callStatic)
 *  - magic properties declared by @property / @property-read / @property-write tags
 *  - public constants
 *
 * Usage: php dump-api.php > api-dump.json
 */
require __DIR__ . '/vendor/autoload.php';

use Carbon\Carbon;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Carbon\CarbonInterval;
use Carbon\CarbonPeriod;
use Carbon\CarbonPeriodImmutable;
use Carbon\CarbonTimeZone;
use Carbon\Factory;
use Carbon\FactoryImmutable;
use Carbon\Translator;
use Carbon\Language;
use Carbon\WeekDay;
use Carbon\Month;
use Carbon\Unit;

$classes = [
    Carbon::class, CarbonImmutable::class, CarbonInterface::class,
    CarbonInterval::class, CarbonPeriod::class, CarbonPeriodImmutable::class,
    CarbonTimeZone::class, Factory::class, FactoryImmutable::class,
    Translator::class, Language::class, WeekDay::class, Month::class, Unit::class,
    \DateTime::class, \DateTimeImmutable::class, \DateTimeInterface::class, \DateTimeZone::class, \DateInterval::class, \DatePeriod::class,
];

function typeToString(?ReflectionType $t): ?string {
    return $t === null ? null : (string) $t;
}

function docTags(string $doc, string $tag): array {
    $out = [];
    // join wrapped lines of the docblock
    $lines = preg_split('/\R/', $doc);
    foreach ($lines as $line) {
        $line = preg_replace('/^\s*\/?\*+\/?\s?/', '', $line);
        if (preg_match('/^@' . preg_quote($tag, '/') . '\s+(.*)$/', trim($line), $m)) {
            $out[] = trim($m[1]);
        }
    }
    return $out;
}

function parseMethodTag(string $s): ?array {
    // @method [static] ReturnType name(params) description
    if (!preg_match('/^(static\s+)?(?:(\S+)\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*\((.*?)\)\s*(.*)$/', $s, $m)) {
        return null;
    }
    $isStatic = $m[1] !== '';
    $ret = $m[2] ?: null;
    // "@method static name()" means return type `static` on an instance method (PHPDoc convention)
    if ($isStatic && $ret === null) { $isStatic = false; $ret = 'static'; }
    return [
        'static' => $isStatic,
        'return' => $ret,
        'name' => $m[3],
        'params' => trim($m[4]),
        'description' => trim($m[5]),
    ];
}

function parsePropertyTag(string $kind, string $s): ?array {
    if (!preg_match('/^(\S+)\s+\$([A-Za-z_][A-Za-z0-9_]*)\s*(.*)$/', $s, $m)) {
        return null;
    }
    return ['kind' => $kind, 'type' => $m[1], 'name' => $m[2], 'description' => trim($m[3])];
}

function collectDocs(ReflectionClass $rc): array {
    $docs = [];
    $seen = [];
    $stack = [$rc];
    while ($stack) {
        $c = array_shift($stack);
        if (isset($seen[$c->getName()])) continue;
        $seen[$c->getName()] = true;
        $docs[$c->getName()] = $c->getDocComment() ?: '';
        foreach ($c->getInterfaces() as $i) $stack[] = $i;
        foreach ($c->getTraits() as $t) $stack[] = $t;
        if ($p = $c->getParentClass()) $stack[] = $p;
    }
    return $docs;
}

function firstDocLine(string|false $doc): string {
    if (!$doc) return '';
    foreach (preg_split('/\R/', $doc) as $line) {
        $line = trim(preg_replace('/^\s*\/?\*+\/?/', '', $line));
        if ($line === '' || $line[0] === '@') continue;
        return $line;
    }
    return '';
}

$result = [
    'carbon_version' => \Composer\InstalledVersions::getPrettyVersion('nesbot/carbon'),
    'php_version' => PHP_VERSION,
    'tzdb_version' => timezone_version_get(),
    'generated_at' => gmdate('c'),
    'classes' => [],
];

foreach ($classes as $class) {
    $rc = new ReflectionClass($class);
    $entry = [
        'name' => $class,
        'kind' => $rc->isEnum() ? 'enum' : ($rc->isInterface() ? 'interface' : 'class'),
        'parent' => $rc->getParentClass() ? $rc->getParentClass()->getName() : null,
        'interfaces' => array_values($rc->getInterfaceNames()),
        'traits' => [],
        'constants' => [],
        'methods' => [],
        'magic_methods' => [],
        'magic_properties' => [],
        'public_properties' => [],
        'enum_cases' => [],
    ];
    // all traits recursively
    $traitStack = [$rc];
    $allTraits = [];
    while ($traitStack) {
        $c = array_shift($traitStack);
        foreach ($c->getTraits() as $t) { $allTraits[$t->getName()] = true; $traitStack[] = $t; }
        if ($p = $c->getParentClass()) $traitStack[] = $p;
    }
    $entry['traits'] = array_keys($allTraits);

    if ($rc->isEnum()) {
        foreach ((new ReflectionEnum($class))->getCases() as $case) {
            $entry['enum_cases'][] = [
                'name' => $case->getName(),
                'value' => $case instanceof ReflectionEnumBackedCase ? $case->getBackingValue() : null,
            ];
        }
    }

    foreach ($rc->getReflectionConstants() as $c) {
        if (!$c->isPublic() || $c->isEnumCase()) continue;
        $v = $c->getValue();
        $entry['constants'][] = [
            'name' => $c->getName(),
            'value' => is_scalar($v) || $v === null ? $v : json_decode(json_encode($v), true),
            'declared_in' => $c->getDeclaringClass()->getName(),
        ];
    }

    foreach ($rc->getMethods(ReflectionMethod::IS_PUBLIC) as $m) {
        $params = [];
        foreach ($m->getParameters() as $p) {
            $default = null;
            if ($p->isDefaultValueAvailable()) {
                try {
                    $default = $p->isDefaultValueConstant() ? $p->getDefaultValueConstantName() : var_export($p->getDefaultValue(), true);
                } catch (Throwable $e) { $default = '?'; }
            }
            $params[] = [
                'name' => $p->getName(),
                'type' => typeToString($p->getType()),
                'optional' => $p->isOptional(),
                'default' => $default,
                'variadic' => $p->isVariadic(),
                'byRef' => $p->isPassedByReference(),
            ];
        }
        $declaring = $m->getDeclaringClass()->getName();
        // Determine trait origin, if any
        $origin = $declaring;
        foreach ($entry['traits'] as $t) {
            if (method_exists($t, $m->getName())) {
                $tm = new ReflectionMethod($t, $m->getName());
                if ($tm->getFileName() === $m->getFileName() && $tm->getStartLine() === $m->getStartLine()) {
                    $origin = $t;
                    break;
                }
            }
        }
        $docReturn = null;
        if ($doc = $m->getDocComment()) {
            $r = docTags($doc, 'return');
            $docReturn = $r[0] ?? null;
        }
        $entry['methods'][] = [
            'name' => $m->getName(),
            'static' => $m->isStatic(),
            'abstract' => $m->isAbstract(),
            'declared_in' => $declaring,
            'origin' => $origin,
            'internal_php' => $m->isInternal(),
            'params' => $params,
            'return' => typeToString($m->getReturnType()) ?? typeToString($m->getTentativeReturnType()),
            'doc_return' => $docReturn,
            'summary' => firstDocLine($m->getDocComment()),
            'deprecated' => (bool) preg_match('/@deprecated/', (string) $m->getDocComment()),
        ];
    }

    foreach ($rc->getProperties(ReflectionProperty::IS_PUBLIC) as $p) {
        $entry['public_properties'][] = [
            'name' => $p->getName(),
            'type' => typeToString($p->getType()),
            'static' => $p->isStatic(),
            'readonly' => $p->isReadOnly(),
            'declared_in' => $p->getDeclaringClass()->getName(),
        ];
    }

    $realNames = array_map(fn($m) => strtolower($m['name']), $entry['methods']);
    $magicSeen = [];
    foreach (collectDocs($rc) as $src => $doc) {
        foreach (docTags($doc, 'method') as $tag) {
            $parsed = parseMethodTag($tag);
            if (!$parsed) continue;
            $key = strtolower($parsed['name']) . ($parsed['static'] ? ':s' : '');
            if (isset($magicSeen[$key])) continue;
            $magicSeen[$key] = true;
            $parsed['declared_in'] = $src;
            $parsed['shadowed_by_real_method'] = in_array(strtolower($parsed['name']), $realNames, true);
            $entry['magic_methods'][] = $parsed;
        }
        foreach (['property', 'property-read', 'property-write'] as $kind) {
            foreach (docTags($doc, $kind) as $tag) {
                $parsed = parsePropertyTag($kind, $tag);
                if (!$parsed) continue;
                $key = $parsed['name'] . ':' . $kind;
                if (isset($magicSeen['p:' . $key])) continue;
                $magicSeen['p:' . $key] = true;
                $parsed['declared_in'] = $src;
                $entry['magic_properties'][] = $parsed;
            }
        }
    }

    usort($entry['methods'], fn($a, $b) => strcasecmp($a['name'], $b['name']));
    usort($entry['magic_methods'], fn($a, $b) => strcasecmp($a['name'], $b['name']));
    usort($entry['magic_properties'], fn($a, $b) => strcasecmp($a['name'], $b['name']));
    $result['classes'][$class] = $entry;
}

echo json_encode($result, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
