<?php
/*
 * GET site.php → site-wide settings chosen in admin.php, read by orionlauncher.space on load.
 *
 *   { "festival": "auto" | "off" | "christmas" | "newyear" | …,
 *     "app_season": "off" | "auto" | "winter" | "christmas" | "newyear" }
 *
 * "auto" follows the calendar, "off" shows no festive theme at all, anything else is that festival.
 * Visitors can still turn the festive look off (and back on) for themselves.
 * "app_season" is the Halcyon app's seasonal effects in Settings (util/Seasonal.kt). admin.php also
 * pushes it on save; the app asks here again whenever Settings opens.
 */
declare(strict_types=1);
require __DIR__ . '/lib.php';

header('Access-Control-Allow-Origin: *');
header('Access-Control-Expose-Headers: ETag');
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    header('Access-Control-Allow-Headers: If-None-Match');
    http_response_code(204);
    exit;
}

$out = site_settings();
$etag = '"' . substr(sha1(json_encode($out)), 0, 16) . '"';
header('ETag: ' . $etag);
header('Cache-Control: public, max-age=120, stale-while-revalidate=3600');
if (trim((string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? '')) === $etag) {
    http_response_code(304);
    exit;
}
json_out(200, $out);
