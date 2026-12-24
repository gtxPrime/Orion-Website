<?php
/*
 * POST upload.php (multipart/form-data) → submit a setup.
 *
 *   setup        the .halcyon or .hdock file (required)
 *   title        shown on the site (required)
 *   author       handle, without @ (required)
 *   description  optional, up to 400 characters
 *   tags         optional, comma separated
 *   shot_home    optional screenshot of the home screen
 *   shot_drawer  optional screenshot of the drawer
 *   website      must be empty (a trap for bots)
 *
 * The file is checked, private fields are stripped, title/author/description/tags go into it
 * as listing.json, and it is saved as "<slug>--<author>--<hash>.<ext>". It waits in pending/
 * until approved in admin.php (or goes live at once with auto_approve).
 */
declare(strict_types=1);
require __DIR__ . '/lib.php';

cors_site();
$salt = (string) cfg('ip_salt');
if (strlen($salt) < 16 || $salt === 'change-me-to-something-random') json_out(500, ['error' => 'Server not set up: set ip_salt in config.php']);
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') json_out(405, ['error' => 'POST only']);
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '' && !in_array($origin, (array) cfg('allowed_origins'), true)) json_out(403, ['error' => 'Uploads are only taken from the Halcyon site']);

if (!empty($_POST['website'])) json_out(200, ['ok' => true, 'status' => 'pending']); // bot: pretend it worked
rate_gc();

// A full review queue means someone is flooding it: stop taking uploads until it is cleared.
if (!cfg('auto_approve') && count(setup_files(dir_pending())) >= (int) (cfg('max_pending') ?: 200)) {
    json_out(503, ['error' => 'Lots of setups are waiting for review. Try again tomorrow.'], ['Retry-After: 86400']);
}

// No cap on how many setups a person shares. Only bots are stopped:
// - junk: a connection whose uploads keep getting refused (not a setup, too big, sent twice)
//   is shut out for an hour; good uploads never count towards this;
// - floods: more uploads in two minutes than anyone could pick and send by hand.
$junkMax = (int) (cfg('upload_rejects_per_hour') ?: 15);
if (!rate_ok('up-bad', $junkMax, 3600, false)) {
    json_out(429, ['error' => 'Too many refused uploads from here. Try again in an hour.'], ['Retry-After: 3600']);
}
if (!rate_ok('up-burst', (int) (cfg('upload_burst') ?: 10), 120, false)) {
    json_out(429, ['error' => 'That was a lot of uploads at once. Wait a minute and try again.'], ['Retry-After: 120']);
}
register_shutdown_function(function () use ($junkMax) {
    $code = (int) http_response_code();
    if ($code >= 400 && $code !== 429 && $code !== 503 && $code < 500) rate_ok('up-bad', $junkMax, 3600);
});

$f = $_FILES['setup'] ?? null;
if (!$f || ($f['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
    $code = $f['error'] ?? UPLOAD_ERR_NO_FILE;
    $msg = in_array($code, [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true) ? 'File too large' : 'No file received';
    json_out(400, ['error' => $msg]);
}
if ((int) $f['size'] > (int) (cfg('max_setup_bytes') ?: 10 * 1024 * 1024)) json_out(413, ['error' => 'File too large (10 MB at most)']);
if (!is_uploaded_file((string) $f['tmp_name'])) json_out(400, ['error' => 'No file received']);
$ext = strtolower(pathinfo((string) $f['name'], PATHINFO_EXTENSION));
if (!in_array($ext, SETUP_EXTS, true)) json_out(400, ['error' => 'Send a .halcyon or .hdock file']);

$title = clean_text($_POST['title'] ?? '', 60);
$author = slugify(ltrim(clean_text($_POST['author'] ?? '', 40), '@'), 30);
if ($title === '' || $author === '') json_out(400, ['error' => 'Title and author are needed']);
$tags = array_values(array_unique(array_filter(array_map(fn($t) => clean_text($t, 24), explode(',', (string) ($_POST['tags'] ?? ''))))));
$listing = [
    'title' => $title,
    'author' => $author,
    'description' => clean_text($_POST['description'] ?? '', 400),
    'tags' => array_slice($tags, 0, 6),
    'uploaded' => time(),
];

$tmpOut = tempnam(sys_get_temp_dir(), 'orn');
try {
    $kind = rebuild_setup((string) $f['tmp_name'], $tmpOut, $listing);
} catch (RuntimeException $e) {
    @unlink($tmpOut);
    json_out(422, ['error' => $e->getMessage()]);
}
if ($kind !== $ext) $ext = $kind; // trust the contents over the name

// Hash of what was sent: the same file sent twice gets the same name.
$hash = substr(hash_file('sha256', (string) $f['tmp_name']), 0, 12);
$base = slugify($title, 60) . '--' . $author . '--' . $hash;
$name = "$base.$ext";

$dest = cfg('auto_approve') ? dir_files() : dir_pending();
if (!is_dir($dest)) @mkdir($dest, 0755, true);
if (is_file(dir_files() . "/$name") || is_file(dir_pending() . "/$name")) {
    @unlink($tmpOut);
    json_out(409, ['error' => 'This exact setup was already sent']);
}
if (!@rename($tmpOut, "$dest/$name") && !@copy($tmpOut, "$dest/$name")) {
    @unlink($tmpOut);
    json_out(500, ['error' => 'Could not save the file']);
}
@unlink($tmpOut);
@chmod("$dest/$name", 0644);

foreach (SHOT_KINDS as $k) {
    $s = $_FILES["shot_$k"] ?? null;
    if ($s && ($s['error'] ?? 1) === UPLOAD_ERR_OK && (int) $s['size'] <= (int) cfg('max_shot_bytes')) {
        save_shot((string) $s['tmp_name'], $dest, $base, $k);
    }
}

rate_ok('up-burst', (int) (cfg('upload_burst') ?: 10), 120);

if (cfg('auto_approve')) make_poster(dir_files(), $name);
else register_shutdown_function(function () use ($name) {
    // Answer the uploader first, then message the admins (photos and the file take a few seconds).
    if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
    elseif (function_exists('litespeed_finish_request')) litespeed_finish_request();
    @set_time_limit(120);
    notify_admins($name);
});

json_out(201, [
    'ok' => true,
    'name' => $name,
    'status' => cfg('auto_approve') ? 'live' : 'pending',
]);
