<?php
/**
 * Extracts first_day_of_week and day_of_first_week_of_year for every Carbon locale
 * (resolving parent-locale inheritance via Carbon's Translator).
 * Usage: php tools/data/extract-locale-week.php > src/data/locale-week.json
 */
require __DIR__ . '/../carbon-reference/vendor/autoload.php';
$out = [];
foreach (glob(__DIR__ . '/../carbon-reference/vendor/nesbot/carbon/src/Carbon/Lang/*.php') as $file) {
    $locale = basename($file, '.php');
    $t = \Carbon\Translator::get($locale);
    $messages = $t->getMessages($locale) ?: [];
    $out[$locale] = [
        isset($messages['first_day_of_week']) ? (int) $messages['first_day_of_week'] : null,
        isset($messages['day_of_first_week_of_year']) ? (int) $messages['day_of_first_week_of_year'] : null,
    ];
}
ksort($out);
echo json_encode(['carbon_version' => \Composer\InstalledVersions::getPrettyVersion('nesbot/carbon'), 'locales' => $out], JSON_UNESCAPED_SLASHES), "\n";
