<?php
/**
 * Extracts PHP's timezone datasets (TECHNICAL-DECISIONS D-12, WP18) → tools/data/tz-raw.json (encoded by build-tz.mjs into src/data/tz.json):
 *  - zones: per identifier, abbreviation transitions [epochSeconds, abbrIndex] (PHP getTransitions(),
 *    which lists explicit transitions up to 2037), the offset→abbreviation map of the last rule
 *    (for later dates), location (getLocation) and whether it is a backward-compatible (BC) alias
 *  - abbreviations: timezone_abbreviations_list()
 *  - fallback: timezone_name_from_abbr('', offset, isdst) for every 15-minute offset (toRegionName)
 *  - groups: listIdentifiers() per DateTimeZone group constant
 */
$out = ['php_version' => PHP_VERSION, 'tzdb_version' => timezone_version_get(), 'abbrs' => [], 'zones' => [], 'abbreviations' => [], 'fallback' => [], 'groups' => []];
$abbrIndex = [];
$idx = function (string $a) use (&$out, &$abbrIndex) { if (!isset($abbrIndex[$a])) { $abbrIndex[$a] = count($out['abbrs']); $out['abbrs'][] = $a; } return $abbrIndex[$a]; };
$all = DateTimeZone::listIdentifiers(DateTimeZone::ALL);
$bc = array_values(array_diff(DateTimeZone::listIdentifiers(DateTimeZone::ALL_WITH_BC), $all));
foreach (DateTimeZone::listIdentifiers(DateTimeZone::ALL_WITH_BC) as $id) {
    $tz = new DateTimeZone($id);
    $t = $tz->getTransitions() ?: [];
    $list = [];
    foreach ($t as $i => $x) {
        $ts = $i === 0 ? null : $x['ts']; // first entry: PHP_INT_MIN (before the first transition)
        $list[] = [$ts, $idx($x['abbr']), $x['offset'], $x['isdst'] ? 1 : 0];
    }
    // the repeating rule after the last explicit transition: offset → abbreviation of the last two entries
    $tail = [];
    foreach (array_slice($t, -2) as $x) $tail[(string) $x['offset']] = [$idx($x['abbr']), $x['isdst'] ? 1 : 0];
    if (!$t) {
        // legacy zones (CET, EST, …) list no transitions: record what format('T') gives in January and July
        foreach (['2026-01-15 12:00', '2026-07-15 12:00'] as $when) {
            $d = new DateTimeImmutable($when, $tz);
            $tail[(string) $d->getOffset()] = [$idx($d->format('T')), (int) $d->format('I')];
        }
    }
    $loc = $tz->getLocation();
    $out['zones'][$id] = [
        'tr' => $list,
        'tail' => $tail,
        'loc' => $loc ? [$loc['country_code'], $loc['latitude'], $loc['longitude'], $loc['comments']] : null,
        'bc' => in_array($id, $bc, true) ? 1 : 0,
    ];
}
$out['abbreviations'] = timezone_abbreviations_list();
for ($o = -14 * 3600; $o <= 14 * 3600; $o += 900) {
    foreach ([0, 1] as $dst) {
        $n = timezone_name_from_abbr('', $o, $dst);
        if ($n !== false) $out['fallback']["$o:$dst"] = $n;
    }
}
$c = new ReflectionClass(DateTimeZone::class);
foreach ($c->getConstants() as $name => $value) {
    if ($name === 'PER_COUNTRY') continue;
    $out['groups'][$name] = [$value, DateTimeZone::listIdentifiers($value)];
}
file_put_contents($argv[1] ?? (__DIR__ . '/tz-raw.json'), json_encode($out, JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR));
fprintf(STDERR, "zones %d, abbreviations %d, transitions %d\n", count($out['zones']), count($out['abbrs']), array_sum(array_map(fn ($z) => count($z['tr']), $out['zones'])));
