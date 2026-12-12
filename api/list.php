<?php
/*
 * GET list.php → the setups that are live, newest first.
 *
 *   { "base": "https://…/files", "files": [ { "n": name, "s": bytes, "t": unix time, "shots": [...], "look": "<x>.look.odock" } ] }
 *
 * This is only a listing of the files/ folder; every detail (title, wallpaper, settings) is read
 * by the browser from the files themselves. Answers 304 when nothing changed since the
 * browser's copy (ETag), so a repeat visit costs a few hundred bytes.
 */
declare(strict_types=1);
require __DIR__ . '/lib.php';
// Site visits also send scheduled notifications that are due (after this reply has gone).
push_run_due_later();

header('Access-Control-Allow-Origin: *');
header('Access-Control-Expose-Headers: ETag');
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    header('Access-Control-Allow-Headers: If-None-Match');
    http_response_code(204);
    exit;
}

$dir = dir_files();
$files = setup_files($dir);
$slugs = setup_slugs();
$out = [];
foreach ($files as $name => [$size, $mtime]) {
    $row = ['n' => $name, 's' => $size, 't' => $mtime, 'u' => $slugs[$name] ?? ''];
    $shots = shots_for($dir, $name);
    if ($shots) $row['shots'] = $shots;
    if (substr($name, -6) === '.orion' && is_file("$dir/" . look_name($name))) $row['look'] = look_name($name);
    $out[] = $row;
}

$etag = '"' . substr(sha1(json_encode($out)), 0, 20) . '"';
header('ETag: ' . $etag);
// Browsers and CDNs may reuse it for a minute, and serve the old one while checking for 10.
header('Cache-Control: public, max-age=60, stale-while-revalidate=600');
if (trim((string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? '')) === $etag) {
    http_response_code(304);
    exit;
}
json_out(200, ['base' => rtrim((string) cfg('public_base'), '/'), 'files' => $out]);
