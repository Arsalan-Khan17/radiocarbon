<?php
// Dumps PHP date_parse() for strings given as arguments (timelib fields), to compare with the scanner port.
foreach (array_slice($argv, 1) as $s) {
    $p = date_parse($s);
    $out = array_filter([
        'y' => $p['year'], 'm' => $p['month'], 'd' => $p['day'], 'h' => $p['hour'], 'i' => $p['minute'], 's' => $p['second'], 'f' => $p['fraction'],
        'zt' => $p['zone_type'] ?? null, 'zone' => $p['zone'] ?? null, 'abbr' => $p['tz_abbr'] ?? null, 'tzid' => $p['tz_id'] ?? null, 'dst' => $p['is_dst'] ?? null,
        'rel' => $p['relative'] ?? null, 'err' => $p['errors'] ?: null, 'warn' => $p['warnings'] ?: null,
    ], fn ($v) => $v !== false && $v !== null);
    echo str_pad(json_encode($s), 40), json_encode($out), "\n";
}
