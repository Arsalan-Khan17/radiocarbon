<?php
/**
 * Extracts every timezone abbreviation PHP's DateTimeZone accepts, with the fixed offset,
 * DST flag and canonical name PHP reports (TECHNICAL-DECISIONS D-12).
 * PHP treats an abbreviation timezone (type 2) as a fixed offset plus a DST flag.
 *
 * Usage: php tools/data/extract-tz-abbr.php > src/data/tz-abbr.json
 */
$out = [];
foreach (array_keys(DateTimeZone::listAbbreviations()) as $abbr) {
    try {
        $tz = new DateTimeZone($abbr);
    } catch (Throwable) {
        continue;
    }
    $d = new DateTimeImmutable('2026-01-01 00:00:00', $tz);
    $type = json_decode(json_encode($tz), true)['timezone_type'];
    if ($type !== 2) continue;
    $out[strtolower($abbr)] = [$tz->getName(), $tz->getOffset($d), (int) $d->format('I')];
}
ksort($out);
echo json_encode(['php_version' => PHP_VERSION, 'tzdb_version' => timezone_version_get(), 'abbreviations' => $out], JSON_UNESCAPED_SLASHES), "\n";
