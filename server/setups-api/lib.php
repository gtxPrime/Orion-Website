<?php
/*
 * Shared helpers for the Setups API. Not reachable over the web (.htaccess denies it).
 */
declare(strict_types=1);

/** Endings an upload may have: the new names and the old ones. Stored files keep .orion / .odock, which every app version knows. */
const SETUP_EXTS = ['halcyon', 'hdock', 'orion', 'odock'];
const SHOT_KINDS = ['home', 'drawer'];
/** "<slug>--<author>--<hash>.<ext>" */
const NAME_RE = '/^[a-z0-9-]{1,60}--[a-z0-9_.-]{1,40}--[a-f0-9]{12}\.(orion|odock)$/';
/** Biggest wallpaper side we accept: bigger images could knock over a phone or browser decoding them. */
const MAX_IMAGE_SIDE = 6000;
const MAX_ZIP_ENTRIES = 32;

/** Keep in step with BackupManager.LOOK_KEYS in the app: a .hdock carries only these. */
const LOOK_KEYS = [
    'homeBackgroundEffect', 'homeEffectIntensity', 'wallpaperEffectOnWorkspace', 'wallpaperBlurLayer',
    'drawerBackgroundEffect', 'drawerEffectIntensity', 'drawerBackgroundBlur', 'wallpaperDimLevel',
    'applyWallpaperToDrawer', 'applyWallpaperToLockScreen', 'textHomeWallpaperDim', 'textHomeWallpaperBlur',
    'wallpaperDepthClockEnabled', 'wallpaperDepthThreshold', 'wallpaperDepthCutoutAlpha', 'wallpaperDepthSoftness',
    'showClock', 'clockType', 'clockFont', 'clockColorTheme', 'clockCardStyle', 'clockScale', 'clockDigitMotion',
    'depthClockOnHome', 'depthClockFace', 'depthClockStyle', 'depthClockShowDate', 'depthClockFitSubject', 'depthClockFitGap',
    'depthClockX', 'depthClockY', 'depthClockW', 'depthClockH', 'depthClockFx', 'depthClockWallTone', 'depthClockWeight',
    'clockCustomArgb', 'clockColorBrightness', 'clockColorAlpha', 'clockFill', 'clockGradDir', 'clockGradEndArgb', 'clockGradBalance',
    'drawerDefaultLayoutMode', 'drawerGridColumns', 'drawerGridRows', 'drawerGridFillPage', 'drawerLongScroll',
    'drawerTabBarPosition', 'drawerTabBarStyle', 'drawerTabCardCurve', 'drawerCellHeightFactor', 'drawerLeftRightMarginFactor',
    'drawerPaddingTopFactor', 'drawerIconSizeFactor', 'drawerIconLabelSizeFactor', 'showIconLabelsInDrawer', 'twoLineAllApps',
    'drawerOpacity', 'pageTransition',
    'iconShape', 'iconScale', 'iconStyle', 'iconBgPalette', 'iconBadgeEffect', 'iconMonochromeThemed', 'iconMonochromeTint',
    'showLabels', 'labelFontSize', 'twoLineLabels', 'accentColorHex', 'amoledBlack',
    'searchBarStyle', 'searchBarGlass', 'searchBarFill', 'searchBarFillColor', 'pageIndicatorStyle', 'weatherPillStyle', 'hideStatusBar',
];

function cfg(string $key)
{
    static $c = null;
    if ($c === null) {
        $file = __DIR__ . '/config.php';
        if (!is_file($file)) {
            json_out(500, ['error' => 'Server not set up: copy config.sample.php to config.php']);
        }
        $c = require $file;
    }
    return $c[$key] ?? null;
}

function dir_files(): string { return __DIR__ . '/files'; }
function dir_pending(): string { return __DIR__ . '/pending'; }
function dir_data(): string { return __DIR__ . '/data'; }

function json_out(int $code, $data, array $headers = []): void
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    header('X-Robots-Tag: noindex');
    if ($code >= 400 || ($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') header('Cache-Control: no-store');
    foreach ($headers as $h) header($h);
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

/** CORS for the upload endpoint: only the site itself may post. */
function cors_site(): void
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin !== '' && in_array($origin, (array) cfg('allowed_origins'), true)) {
        header('Access-Control-Allow-Origin: ' . $origin);
        header('Vary: Origin');
        header('Access-Control-Allow-Methods: POST, OPTIONS');
        header('Access-Control-Allow-Headers: Content-Type');
        header('Access-Control-Max-Age: 86400');
    }
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

/**
 * A visitor's IP, hashed: the rate limit never stores the raw address. Behind Cloudflare every
 * request comes from Cloudflare's own addresses, so the real one is taken from its header, but
 * only when config says the site is behind it (anyone can send that header otherwise).
 * An IPv6 visitor counts by their /64, which is what one home or phone gets.
 */
function visitor_key(): string
{
    $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0');
    if (cfg('behind_cloudflare') && !empty($_SERVER['HTTP_CF_CONNECTING_IP'])) {
        $ip = (string) $_SERVER['HTTP_CF_CONNECTING_IP'];
    }
    $bin = @inet_pton($ip);
    if ($bin !== false && strlen($bin) === 16) $ip = bin2hex(substr($bin, 0, 8)) . '::/64';
    return substr(hash('sha256', cfg('ip_salt') . '|' . $ip), 0, 24);
}

/** Once in a while, forget rate-limit counters nobody touched for two days. */
function rate_gc(): void
{
    if (random_int(1, 50) !== 1) return;
    foreach ((array) glob(dir_data() . '/rate/*.json') as $f) {
        if (is_string($f) && filemtime($f) < time() - 172800) @unlink($f);
    }
}

/**
 * Allows [max] events per [window] seconds for this visitor in [bucket]. Returns false when
 * the limit is hit. Timestamps live in data/rate/<hash>.json, under a file lock.
 */
function rate_ok(string $bucket, int $max, int $window, bool $count = true): bool
{
    $dir = dir_data() . '/rate';
    if (!is_dir($dir)) @mkdir($dir, 0750, true);
    $path = $dir . '/' . $bucket . '-' . visitor_key() . '.json';
    $fh = @fopen($path, 'c+');
    if (!$fh) return true; // never block on a storage problem
    flock($fh, LOCK_EX);
    $raw = stream_get_contents($fh);
    $now = time();
    $times = array_values(array_filter((array) json_decode($raw ?: '[]', true), fn($t) => is_int($t) && $t > $now - $window));
    $ok = count($times) < $max;
    if ($ok && $count) $times[] = $now;
    ftruncate($fh, 0);
    rewind($fh);
    fwrite($fh, json_encode($times));
    flock($fh, LOCK_UN);
    fclose($fh);
    return $ok;
}

function slugify(string $s, int $max): string
{
    $s = strtolower(trim($s));
    if (function_exists('iconv')) {
        $t = @iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $s);
        if ($t !== false) $s = strtolower($t);
    }
    $s = preg_replace('/[^a-z0-9]+/', '-', $s);
    $s = trim((string) $s, '-');
    return trim(substr($s, 0, $max), '-') ?: 'setup';
}

function clean_text(?string $s, int $max): string
{
    $s = (string) $s;
    $s = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $s) ?? '';
    $s = trim(preg_replace('/\s+/u', ' ', $s) ?? '');
    return mb_substr($s, 0, $max);
}

/** The image type from its first bytes, or null if it is not an image we take. */
function sniff_image(string $bytes): ?string
{
    if (strlen($bytes) < 12) return null;
    if (substr($bytes, 0, 4) === 'RIFF' && substr($bytes, 8, 4) === 'WEBP') return 'webp';
    if (substr($bytes, 0, 8) === "\x89PNG\r\n\x1a\n") return 'png';
    if (substr($bytes, 0, 3) === "\xFF\xD8\xFF") return 'jpg';
    return null;
}

/**
 * Takes out of a .halcyon's backup.json anything that says something about the person rather
 * than the look: hidden apps, lock state, their name, their city, a font file path, and the
 * security settings. The app already does this when it writes a file; this is the backstop
 * for files written by older versions.
 */
function strip_private_backup(object $b): object
{
    if (isset($b->appPreferencesList) && is_array($b->appPreferencesList)) {
        $hidden = [];
        $kept = [];
        foreach ($b->appPreferencesList as $p) {
            if (!is_object($p)) continue;
            if (!empty($p->isHidden)) { $hidden[(string) ($p->packageName ?? '')] = true; continue; }
            $p->isLocked = false;
            if (isset($p->isHiddenFromSearch)) $p->isHiddenFromSearch = false;
            $kept[] = $p;
        }
        $b->appPreferencesList = $kept;
        foreach (['drawerTabs', 'homeFolders'] as $list) {
            if (!isset($b->$list) || !is_array($b->$list)) continue;
            foreach ($b->$list as $item) {
                if (is_object($item) && isset($item->packageNames) && is_array($item->packageNames)) {
                    $item->packageNames = array_values(array_filter($item->packageNames, fn($pkg) => !isset($hidden[$pkg])));
                }
            }
        }
    }
    if (isset($b->settings) && is_object($b->settings)) {
        $b->settings = strip_private_settings($b->settings);
    }
    unset($b->hiddenApps, $b->lockedApps);
    return $b;
}

function strip_private_settings(object $s): object
{
    $reset = [
        'greetingName' => '',
        'weatherCity' => 'Auto',
        'autoLocationEnabled' => false,
        'clockCustomFontPath' => null,
    ];
    foreach ($reset as $k => $v) if (property_exists($s, $k)) $s->$k = $v;
    if (($s->clockFont ?? null) === 'CUSTOM') $s->clockFont = 'SYSTEM_SANS';
    // Security settings: removed, so whoever restores the file keeps their own.
    foreach (['appLockEnabled', 'appLockMethod', 'appLockTimeoutSeconds', 'appLockExcludeFromRecents',
              'showHiddenAppsInSearch', 'requireAuthForHiddenApps', 'privateSpaceEnabled', 'searchHiddenApps'] as $k) {
        unset($s->$k);
    }
    foreach (array_keys(get_object_vars($s)) as $k) {
        if (preg_match('/(password|passcode|secret|token|pin$|pinCode)/i', $k)) unset($s->$k);
    }
    return $s;
}

/** JSON as the app expects it: objects stay objects (even empty ones), 1.0 stays 1.0. */
function encode_json($v): string
{
    return json_encode($v, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION | JSON_PRETTY_PRINT);
}

/**
 * Checks an uploaded setup and writes a clean copy to [$out]: only the entries the app knows,
 * private fields stripped, listing.json added, images stored as they are (no recompression).
 * Returns the kind ('orion' | 'odock'). Throws RuntimeException with a message for the user.
 */
/**
 * A real Halcyon export carries Halcyon's own settings: a renamed zip with a settings object
 * full of other keys is refused. At least three of the look keys must be there.
 */
function looks_like_orion(object $settings): bool
{
    $hits = 0;
    foreach (LOOK_KEYS as $k) if (property_exists($settings, $k)) $hits++;
    return $hits >= 3;
}

function rebuild_setup(string $in, string $out, array $listing): string
{
    if (!class_exists('ZipArchive')) throw new RuntimeException('Server is missing the PHP zip extension');
    $zip = new ZipArchive();
    if ($zip->open($in, defined('ZipArchive::RDONLY') ? ZipArchive::RDONLY : 0) !== true) throw new RuntimeException('That file is not a .halcyon or .hdock (not a zip)');

    $allowed = ['backup.json', 'odock.json', 'wallpaper_portrait.png', 'wallpaper_portrait.jpg', 'wallpaper_portrait.webp',
                'wallpaper_landscape.jpg', 'wallpaper_landscape.png', 'wallpaper_landscape.webp', 'listing.json',
                'depth_subject.webp', 'depth_subject.json', 'preview.json'];
    if ($zip->numFiles < 1 || $zip->numFiles > MAX_ZIP_ENTRIES) throw new RuntimeException('That is not a Halcyon setup file');
    $total = 0;
    $entries = [];
    for ($i = 0; $i < $zip->numFiles; $i++) {
        $st = $zip->statIndex($i);
        if (!$st) continue;
        $name = $st['name'];
        if (substr($name, -1) === '/') continue;
        if (!in_array($name, $allowed, true)) continue; // unknown entries are dropped
        if (!empty($st['encryption_method'])) throw new RuntimeException('Encrypted files are not taken');
        $total += (int) $st['size'];
        if ($total > (int) cfg('max_unzipped_bytes')) throw new RuntimeException('File unpacks too large');
        $entries[$name] = (int) $st['size'];
    }
    // Reads an entry, never more than it says it holds (a zip can lie about sizes: "zip bombs").
    $read = function (string $name) use ($zip, $entries): string {
        $want = $entries[$name];
        $bytes = $want > 0 ? $zip->getFromName($name, $want) : '';
        if ($bytes === false || strlen($bytes) !== $want) throw new RuntimeException("$name is damaged");
        return $bytes;
    };
    $jsonMax = 4 * 1024 * 1024;

    if (isset($entries['backup.json'])) {
        $kind = 'orion';
        if ($entries['backup.json'] > $jsonMax) throw new RuntimeException('backup.json is too large');
        $root = json_decode($read('backup.json'), false, 64);
        if (!is_object($root) || !isset($root->settings) || !is_object($root->settings) || !looks_like_orion($root->settings)) {
            throw new RuntimeException('backup.json is not a Halcyon backup');
        }
        $root = strip_private_backup($root);
        $mainName = 'backup.json';
    } elseif (isset($entries['odock.json'])) {
        $kind = 'odock';
        if ($entries['odock.json'] > $jsonMax) throw new RuntimeException('odock.json is too large');
        $root = json_decode($read('odock.json'), false, 64);
        if (!is_object($root) || ($root->format ?? '') !== 'odock' || !isset($root->settings) || !is_object($root->settings) || !looks_like_orion($root->settings)) {
            throw new RuntimeException('odock.json is not a Halcyon look');
        }
        // Only the look settings: anything else in a .hdock is ignored by the app anyway.
        $look = new stdClass();
        foreach (get_object_vars($root->settings) as $k => $v) if (in_array($k, LOOK_KEYS, true)) $look->$k = $v;
        $root = (object) ['format' => 'odock', 'version' => (int) ($root->version ?? 1), 'timestamp' => (int) ($root->timestamp ?? time() * 1000), 'settings' => strip_private_settings($look)];
        $mainName = 'odock.json';
    } else {
        throw new RuntimeException('No backup.json or odock.json inside: not a Halcyon setup');
    }

    $images = [];
    foreach (array_keys($entries) as $name) {
        if (strpos($name, 'wallpaper_') !== 0 && $name !== 'depth_subject.webp') continue;
        $bytes = $read($name);
        if (sniff_image($bytes) === null) throw new RuntimeException("$name is not an image");
        $size = @getimagesizefromstring($bytes);
        if ($size === false) throw new RuntimeException("$name is damaged");
        if ($size[0] < 16 || $size[1] < 16 || $size[0] > MAX_IMAGE_SIDE || $size[1] > MAX_IMAGE_SIDE) {
            throw new RuntimeException('The wallpaper is too large (max ' . MAX_IMAGE_SIDE . ' px a side)');
        }
        $images[$name] = $bytes;
    }
    // The depth clock's subject cut-out (newer Halcyon): kept only with its place, as plain numbers.
    $subjectMeta = null;
    if (isset($images['depth_subject.webp'], $entries['depth_subject.json']) && $entries['depth_subject.json'] < 2048) {
        $m = json_decode($read('depth_subject.json'), true);
        $keys = ['left', 'top', 'width', 'height', 'fullW', 'fullH'];
        if (is_array($m) && count(array_filter($keys, fn($k) => isset($m[$k]) && is_int($m[$k]) && $m[$k] >= 0 && $m[$k] <= 20000)) === count($keys) && $m['fullW'] > 0 && $m['fullH'] > 0) {
            $subjectMeta = array_intersect_key($m, array_flip($keys));
        }
    }
    if ($subjectMeta === null) unset($images['depth_subject.webp']);
    // How the phone drew it (newer Halcyon): screen size and clock colours, rebuilt from checked values.
    $preview = isset($entries['preview.json']) && $entries['preview.json'] < 16384 ? clean_preview($read('preview.json')) : null;
    $zip->close();
    if (!array_filter(array_keys($images), fn($n) => strpos($n, 'wallpaper_portrait') === 0)) {
        throw new RuntimeException('This file has no wallpaper. Export it again from Halcyon with a wallpaper set.');
    }

    $w = new ZipArchive();
    if ($w->open($out, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) throw new RuntimeException('Could not write file');
    $w->addFromString($mainName, encode_json($root));
    // Images first after the JSON is not required; keep JSON small and at the front.
    $w->addFromString('listing.json', encode_json((object) $listing));
    foreach ($images as $name => $bytes) {
        $w->addFromString($name, $bytes);
        if (method_exists($w, 'setCompressionName')) $w->setCompressionName($name, ZipArchive::CM_STORE);
    }
    if ($subjectMeta !== null) $w->addFromString('depth_subject.json', json_encode($subjectMeta));
    if ($preview !== null) $w->addFromString('preview.json', json_encode($preview, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
    if (!$w->close()) throw new RuntimeException('Could not write file');
    return $kind;
}

/** A setup's preview.json, rebuilt from its checked values only; null if it doesn't read right. */
function clean_preview(string $text): ?array
{
    $p = json_decode($text, true, 8);
    if (!is_array($p)) return null;
    $hex = fn($v) => is_string($v) && preg_match('/^#[0-9A-Fa-f]{8}$/', $v) ? strtoupper($v) : null;
    $out = ['version' => 1];
    $sc = $p['screen'] ?? null;
    if (is_array($sc) && is_int($sc['widthDp'] ?? null) && is_int($sc['heightDp'] ?? null) && is_numeric($sc['density'] ?? null)
        && $sc['widthDp'] >= 200 && $sc['widthDp'] <= 2000 && $sc['heightDp'] >= 200 && $sc['heightDp'] <= 3000 && $sc['density'] > 0 && $sc['density'] <= 8) {
        $out['screen'] = ['widthDp' => $sc['widthDp'], 'heightDp' => $sc['heightDp'], 'density' => round((float) $sc['density'], 3)];
    }
    $c = $p['clock'] ?? null;
    if (is_array($c)) {
        $clock = [];
        foreach (['depthMain', 'depthPartner', 'classic'] as $k) if (($v = $hex($c[$k] ?? null)) !== null) $clock[$k] = $v;
        if ($clock) $out['clock'] = $clock;
    }
    if (is_array($p['tones'] ?? null)) $out['tones'] = array_values(array_filter(array_map($hex, array_slice($p['tones'], 0, 16))));
    $ti = $p['themedIcons'] ?? null;
    if (is_array($ti) && ($bg = $hex($ti['bg'] ?? null)) !== null && ($fg = $hex($ti['fg'] ?? null)) !== null) $out['themedIcons'] = ['bg' => $bg, 'fg' => $fg];
    return $out;
}

/**
 * Saves a screenshot re-encoded as WebP, max 720 px wide. Re-encoding also drops any EXIF
 * (camera, GPS) the picture carried. Returns the written file name or null.
 */
function save_shot(string $tmp, string $dir, string $base, string $kind): ?string
{
    $bytes = (string) @file_get_contents($tmp);
    $type = sniff_image($bytes);
    $size = $type === null ? false : @getimagesizefromstring($bytes);
    // Checked before decoding: a tiny file can claim a huge picture and eat all the memory.
    if ($size === false || $size[0] < 16 || $size[1] < 16 || $size[0] > 4096 || $size[1] > 9000) return null;
    if (function_exists('imagewebp') && function_exists('imagecreatefromstring')) {
        $img = @imagecreatefromstring($bytes);
        if ($img) {
            $w = imagesx($img);
            $h = imagesy($img);
            if ($w > 720) {
                $nh = (int) round($h * 720 / $w);
                $scaled = imagecreatetruecolor(720, $nh);
                imagecopyresampled($scaled, $img, 0, 0, 0, 0, 720, $nh, $w, $h);
                imagedestroy($img);
                $img = $scaled;
            }
            $name = "$base.$kind.webp";
            $ok = imagewebp($img, "$dir/$name", 80);
            imagedestroy($img);
            if ($ok) return $name;
        }
    }
    // Without GD the picture can't be re-encoded, and a phone photo as sent can carry its GPS
    // position in EXIF: so it is not kept at all.
    return null;
}

/** Screenshot files that belong to a setup file, e.g. ["x.home.webp"]. */
function shots_for(string $dir, string $setupName): array
{
    $base = preg_replace('/\.(orion|odock)$/', '', $setupName);
    $out = [];
    foreach (SHOT_KINDS as $k) {
        foreach (['webp', 'jpg'] as $ext) {
            if (is_file("$dir/$base.$k.$ext")) { $out[] = "$base.$k.$ext"; break; }
        }
    }
    return $out;
}

/** Setup files in a folder, newest first: [name => [size, mtime]]. */
function setup_files(string $dir): array
{
    $list = [];
    foreach ((array) @scandir($dir) as $f) {
        if (!is_string($f) || !preg_match(NAME_RE, $f)) continue;
        $list[$f] = [filesize("$dir/$f"), filemtime("$dir/$f")];
    }
    uasort($list, fn($a, $b) => $b[1] <=> $a[1]);
    return $list;
}

// ── Share posters ────────────────────────────────────────────────────────────

/** Site paths under /setups/ that are pages, or the old hand-made setups, never a setup's name. */
const RESERVED_SLUGS = ['view', 'submit', 'community', 'vice-city-depth', 'the-batman', 'joker-dark-knight', 'miles-morales-depth'];

/**
 * Every live setup's address on the site, orionlauncher.space/setups/<id>-<name>, as
 * [file => ['id' => …, 'name' => …, 'link' => "<id>-<name>"]].
 * id: when it was uploaded (listing.json "uploaded", else the file's date) in base 36, six
 * characters, unique: it is what finds the setup, so a new title never breaks a shared link.
 * name: the one set in the admin panel (listing.json "slug"), else the title's. Two setups may share
 * it; a plain /setups/<name> link (given out before ids) finds the one approved first.
 * Kept in data/slugs.json until a setup is added, removed or edited.
 */
function setup_index(): array
{
    $files = setup_files(dir_files());
    uasort($files, fn($a, $b) => $a[1] <=> $b[1]);
    $sig = 'v2:' . sha1(json_encode($files));
    $cache = dir_data() . '/slugs.json';
    $c = json_decode((string) @file_get_contents($cache), true);
    if (is_array($c) && ($c['sig'] ?? '') === $sig && is_array($c['index'] ?? null)) return $c['index'];
    $out = []; $ids = [];
    foreach ($files as $n => [, $mtime]) {
        $l = listing_of(dir_files() . "/$n");
        $want = is_string($l['slug'] ?? null) && $l['slug'] !== '' ? slugify($l['slug'], 60)
            : (($l['title'] ?? '') !== '' ? slugify((string) $l['title'], 60) : explode('--', $n)[0]);
        $s = in_array($want, RESERVED_SLUGS, true) ? "$want-setup" : $want;
        $t = (int) ($l['uploaded'] ?? 0) ?: (int) $mtime;
        while (isset($ids[base_convert((string) $t, 10, 36)])) $t++;
        $id = base_convert((string) $t, 10, 36);
        $ids[$id] = true;
        $out[$n] = ['id' => $id, 'name' => $s, 'link' => "$id-$s"];
    }
    @file_put_contents($cache, json_encode(['sig' => $sig, 'index' => $out]), LOCK_EX);
    return $out;
}

/** [file => "<id>-<name>"]: each live setup's address under /setups/. */
function setup_slugs(): array
{
    return array_map(fn($e) => $e['link'], setup_index());
}

/** A setup's address on the site, "https://orionlauncher.space/setups/tpq351-laughing-joker". */
function setup_link(string $name): string
{
    $root = preg_replace('#/setups(/.*)?$#', '', rtrim((string) cfg('site_url'), '/'));
    $slug = setup_slugs()[$name] ?? null;
    return $slug !== null ? "$root/setups/$slug" : "$root/setups/view?s=" . rawurlencode($name);
}

/**
 * The live setup an address names: "tpq351-laughing-joker" (found by its id, whatever the name
 * after it), the plain "laughing-joker", or the older "<title>-<hash>" / "<hash>" forms. Null if none.
 */
function setup_by_ref(string $ref): ?string
{
    $ref = strtolower($ref);
    $index = setup_index();
    foreach ($index as $n => $e) if ($e['link'] === $ref) return (string) $n;
    if (preg_match('/^([a-z0-9]{6})-/', $ref, $m)) {
        foreach ($index as $n => $e) if ($e['id'] === $m[1]) return (string) $n;
    }
    foreach ($index as $n => $e) if ($e['name'] === $ref) return (string) $n;
    if (!preg_match('/^(?:[a-z0-9-]*-)?([a-f0-9]{6,12})$/', $ref, $m)) return null;
    foreach (array_keys($index) as $n) {
        if (preg_match('/--([a-f0-9]{12})\.(orion|odock)$/', $n, $h) && strpos($h[1], $m[1]) === 0) return (string) $n;
    }
    return null;
}

/**
 * The poster file next to a setup: "<base>.poster4.jpg" (4: the Halcyon name; 3: phones nearer the middle, lit
 * screens). A new number makes every poster again and gives chat apps a new image to fetch.
 */
function poster_name(string $setupName): string
{
    return preg_replace('/\.(orion|odock)$/', '', $setupName) . '.poster4.jpg';
}

/** title/author/description/tags from a setup's listing.json, plus the facts a card shows. */
function setup_meta(string $path): array
{
    $z = new ZipArchive();
    if ($z->open($path) !== true) return [];
    $l = json_decode((string) $z->getFromName('listing.json', 64 * 1024), true) ?: [];
    $main = $z->locateName('backup.json') !== false ? 'backup.json' : 'odock.json';
    $root = json_decode((string) $z->getFromName($main, 4 * 1024 * 1024), true) ?: [];
    $pv = json_decode((string) $z->getFromName('preview.json', 256 * 1024), true) ?: [];
    $z->close();
    $s = is_array($root['settings'] ?? null) ? $root['settings'] : [];
    $words = fn($v) => ucwords(strtolower(str_replace('_', ' ', (string) $v)));
    $facts = [];
    if ($main === 'backup.json') $facts[] = ($s['gridColumns'] ?? 4) . ' × ' . ($s['gridRows'] ?? 6) . ' grid';
    if (!empty($s['iconShape'])) $facts[] = $words($s['iconShape']) . ' icons';
    if (!empty($s['depthClockOnHome'] ?? $s['wallpaperDepthClockEnabled'] ?? false)) $facts[] = $words($s['depthClockStyle'] ?? $s['depthClockFace'] ?? 'Depth') . ' depth clock';
    if (!empty($s['drawerBackgroundEffect'])) $facts[] = $words($s['drawerBackgroundEffect']) . ' drawer';
    $accent = (string) ($s['accentColorHex'] ?? '#F56A36');
    if (!preg_match('/^#[0-9a-fA-F]{6}$/', $accent)) $accent = '#F56A36';
    // Material You: the app takes its colours from the wallpaper, so the setup's colour is the
    // wallpaper's main tone (preview.json), not the accent picked before it was turned on.
    $tone = (string) (($pv['tones'] ?? [])[0] ?? '');
    if (!empty($s['useDynamicColor']) && preg_match('/^#(?:[0-9a-fA-F]{2})?([0-9a-fA-F]{6})$/', $tone, $m)) $accent = '#' . strtoupper($m[1]);
    return [
        'title' => (string) ($l['title'] ?? ''),
        'author' => (string) ($l['author'] ?? ''),
        'description' => (string) ($l['description'] ?? ''),
        'tags' => array_values(array_filter((array) ($l['tags'] ?? []), 'is_string')),
        'kind' => $main === 'backup.json' ? 'orion' : 'odock',
        'facts' => $facts,
        'accent' => $accent,
    ];
}

/** Text cut to fit [maxW] px, with "…" when cut. */
function fit_text(string $font, float $size, string $text, int $maxW): string
{
    $w = fn($t) => (function ($b) { return $b[2] - $b[0]; })(imagettfbbox($size, 0, $font, $t));
    if ($w($text) <= $maxW) return $text;
    while (mb_strlen($text) > 1 && $w($text . '…') > $maxW) $text = mb_substr($text, 0, -1);
    return rtrim($text) . '…';
}

/** Words wrapped into at most [lines] lines of [maxW] px; the last line ends in "…" if cut. */
function wrap_text(string $font, float $size, string $text, int $maxW, int $lines): array
{
    $width = fn($t) => (function ($b) { return $b[2] - $b[0]; })(imagettfbbox($size, 0, $font, $t));
    $words = preg_split('/\s+/u', trim($text)) ?: [];
    $out = [];
    while ($words && count($out) < $lines - 1) {
        $line = array_shift($words);
        while ($words && $width($line . ' ' . $words[0]) <= $maxW) $line .= ' ' . array_shift($words);
        $out[] = fit_text($font, $size, $line, $maxW);
    }
    if ($words) $out[] = fit_text($font, $size, implode(' ', $words), $maxW);
    return $out;
}

function hex_color($img, string $hex, int $alpha = 0)
{
    $hex = ltrim($hex, '#');
    return imagecolorallocatealpha($img, hexdec(substr($hex, 0, 2)), hexdec(substr($hex, 2, 2)), hexdec(substr($hex, 4, 2)), $alpha);
}

/** An image file decoded by GD, or null (missing, unreadable, or past 24 MP). */
function poster_load(string $path)
{
    $bytes = is_file($path) ? (string) @file_get_contents($path) : '';
    $dims = $bytes !== '' ? @getimagesizefromstring($bytes) : false;
    return $dims && $dims[0] * $dims[1] <= 24000000 ? @imagecreatefromstring($bytes) : null;
}

/** A rounded rectangle filled with [col] (GD has none). */
function poster_round_rect($img, int $x, int $y, int $w, int $h, int $r, $col): void
{
    imagefilledrectangle($img, $x + $r, $y, $x + $w - $r, $y + $h, $col);
    imagefilledrectangle($img, $x, $y + $r, $x + $w, $y + $h - $r, $col);
    foreach ([[$x + $r, $y + $r], [$x + $w - $r, $y + $r], [$x + $r, $y + $h - $r], [$x + $w - $r, $y + $h - $r]] as [$cx, $cy]) {
        imagefilledellipse($img, $cx, $cy, $r * 2, $r * 2, $col);
    }
}

/**
 * A phone on the poster: a dark frame with a light rim and [screen] cover-fit inside it with all
 * four corners rounded. [dim] (0–1) darkens the screen, for a phone laid behind another.
 */
function poster_phone($img, $screen, int $x, int $y, int $w, int $h, float $dim = 0.0): void
{
    $r = (int) round($w * 0.15);
    // No drop shadow: the poster's glow sets the phones apart, and GD's stacked shadow layers
    // showed as hard steps on it.
    poster_round_rect($img, $x, $y, $w, $h, $r, hex_color($img, '#050506'));
    // A light rim catches the eye on the dark backdrop.
    poster_round_rect($img, $x + 1, $y + 1, $w - 2, $h - 2, $r - 1, hex_color($img, '#6A6C74'));
    poster_round_rect($img, $x + 3, $y + 3, $w - 6, $h - 6, $r - 3, hex_color($img, '#050506'));
    $b = max(6, (int) round($w * 0.032));
    $iw = $w - 2 * $b; $ih = $h - 2 * $b; $ir = $r - $b;
    $sc = imagecreatetruecolor($iw, $ih);
    $sw0 = imagesx($screen); $sh0 = imagesy($screen);
    $k = max($iw / $sw0, $ih / $sh0);
    $cw = (int) ceil($iw / $k); $ch = (int) ceil($ih / $k);
    imagecopyresampled($sc, $screen, 0, 0, (int) (($sw0 - $cw) / 2), (int) (($sh0 - $ch) / 2), $iw, $ih, $cw, $ch);
    // Lift the screen a little so it reads as lit against the darkened backdrop.
    imagefilter($sc, IMG_FILTER_BRIGHTNESS, 10);
    imagefilter($sc, IMG_FILTER_CONTRAST, -8);
    if ($dim > 0) imagefilledrectangle($sc, 0, 0, $iw, $ih, imagecolorallocatealpha($sc, 0, 0, 0, (int) round(127 * (1 - $dim))));
    // Round the four corners: clear the pixels outside each arc, so whatever is behind (the
    // frame, the glow) shows there rather than a square corner.
    imagealphablending($sc, false);
    imagesavealpha($sc, true);
    $frame = imagecolorallocatealpha($sc, 0, 0, 0, 127);
    for ($yy = 0; $yy < $ir; $yy++) {
        for ($xx = 0; $xx < $ir; $xx++) {
            $dx = $ir - $xx - 0.5; $dy = $ir - $yy - 0.5;
            if ($dx * $dx + $dy * $dy > $ir * $ir) {
                imagesetpixel($sc, $xx, $yy, $frame); imagesetpixel($sc, $iw - 1 - $xx, $yy, $frame);
                imagesetpixel($sc, $xx, $ih - 1 - $yy, $frame); imagesetpixel($sc, $iw - 1 - $xx, $ih - 1 - $yy, $frame);
            }
        }
    }
    imagealphablending($img, true);
    imagecopy($img, $sc, $x + $b, $y + $b, 0, 0, $iw, $ih);
    imagedestroy($sc);
    // The camera hole.
    imagefilledellipse($img, $x + (int) ($w / 2), $y + $b + (int) round($w * 0.05), (int) round($w * 0.04), (int) round($w * 0.04), hex_color($img, '#050506'));
}

/**
 * A soft glow of [hex] centred on (cx, cy), [rw]×[rh] across: a gaussian falloff worked out on a
 * small grid and scaled up smooth, so it melts into the backdrop with no rings or edge.
 */
function poster_glow($img, int $cx, int $cy, int $rw, int $rh, string $hex, float $strength = 0.55): void
{
    $W = imagesx($img); $H = imagesy($img);
    $gw = 160; $gh = (int) max(1, round($gw * $H / $W));
    $hex = ltrim($hex, '#');
    [$r, $g, $b] = [hexdec(substr($hex, 0, 2)), hexdec(substr($hex, 2, 2)), hexdec(substr($hex, 4, 2))];
    $small = imagecreatetruecolor($gw, $gh);
    imagealphablending($small, false);
    imagesavealpha($small, true);
    $sx = $gw / $W; $sy = $gh / $H;
    for ($y = 0; $y < $gh; $y++) {
        $dy = (($y + 0.5) / $sy - $cy) / ($rh / 2);
        for ($x = 0; $x < $gw; $x++) {
            $dx = (($x + 0.5) / $sx - $cx) / ($rw / 2);
            $a = $strength * exp(-2.2 * ($dx * $dx + $dy * $dy));
            imagesetpixel($small, $x, $y, imagecolorallocatealpha($small, $r, $g, $b, 127 - (int) round(127 * $a)));
        }
    }
    $big = imagecreatetruecolor($W, $H);
    imagealphablending($big, false);
    imagesavealpha($big, true);
    imagecopyresampled($big, $small, 0, 0, 0, 0, $W, $H, $gw, $gh);
    imagedestroy($small);
    imagealphablending($img, true);
    imagecopy($img, $big, 0, 0, 0, 0, $W, $H);
    imagedestroy($big);
}

/**
 * A 1200×630 share poster for a setup: the setup's own home screen on a phone, its drawer on a
 * second phone tucked behind (both drawn from the file: see the admin panel and the submit page),
 * over the wallpaper blurred; title, author and what's in it on the left. Without drawn screens
 * the wallpaper stands in for home. Saved as poster_name() next to the setup.
 * Returns the poster's file name, or null when GD can't (no FreeType support).
 */
function make_poster(string $dir, string $setupName): ?string
{
    if (!function_exists('imagecreatefromstring') || !function_exists('imagettftext')) return null;
    $out = "$dir/" . poster_name($setupName);
    if (is_file($out)) return basename($out);
    // Posters from before (poster.jpg, poster2.jpg) aren't used any more.
    $base = preg_replace('/\.(orion|odock)$/', '', $setupName);
    foreach (['.poster.jpg', '.poster2.jpg'] as $old) @unlink("$dir/$base$old");

    $z = new ZipArchive();
    if ($z->open("$dir/$setupName") !== true) return null;
    $wallBytes = null;
    foreach (['wallpaper_portrait.png', 'wallpaper_portrait.webp', 'wallpaper_portrait.jpg'] as $n) {
        if ($z->locateName($n) !== false) { $wallBytes = $z->getFromName($n, 40 * 1024 * 1024); break; }
    }
    $z->close();
    $meta = setup_meta("$dir/$setupName") + ['title' => '', 'author' => '', 'facts' => [], 'kind' => 'orion', 'accent' => '#F56A36'];
    $dims = $wallBytes ? @getimagesizefromstring($wallBytes) : false;
    $wall = $dims && $dims[0] * $dims[1] <= 24000000 ? @imagecreatefromstring($wallBytes) : null;
    $wallBytes = null;
    $home = $drawer = null;
    foreach (shots_for($dir, $setupName) as $shot) {
        if (strpos($shot, '.home.') !== false) $home = poster_load("$dir/$shot");
        elseif (strpos($shot, '.drawer.') !== false) $drawer = poster_load("$dir/$shot");
    }
    $front = $home ?: $wall;

    $W = 1200; $H = 630;
    $img = imagecreatetruecolor($W, $H);
    imagefilledrectangle($img, 0, 0, $W, $H, hex_color($img, '#0B0B0C'));

    $bg = $wall ?: $front;
    if ($bg) {
        // Backdrop: cover-fit and blurred in steps (shrink, blur, grow, blur again) so it comes out
        // smooth rather than blocky; then darkened, more on the left where the text sits.
        $ww = imagesx($bg); $wh = imagesy($bg);
        $small = imagecreatetruecolor(60, 32);
        $scale = max(60 / $ww, 32 / $wh);
        $sw = (int) ceil(60 / $scale); $sh = (int) ceil(32 / $scale);
        imagecopyresampled($small, $bg, 0, 0, (int) (($ww - $sw) / 2), (int) (($wh - $sh) / 2), 60, 32, $sw, $sh);
        for ($i = 0; $i < 4; $i++) imagefilter($small, IMG_FILTER_GAUSSIAN_BLUR);
        foreach ([[150, 79], [300, 158], [600, 315]] as [$gw, $gh]) {
            $grow = imagecreatetruecolor($gw, $gh);
            imagecopyresampled($grow, $small, 0, 0, 0, 0, $gw, $gh, imagesx($small), imagesy($small));
            imagedestroy($small);
            for ($i = 0; $i < 3; $i++) imagefilter($grow, IMG_FILTER_GAUSSIAN_BLUR);
            $small = $grow;
        }
        imagecopyresampled($img, $small, 0, 0, 0, 0, $W, $H, imagesx($small), imagesy($small));
        imagedestroy($small);
        imagefilledrectangle($img, 0, 0, $W, $H, imagecolorallocatealpha($img, 8, 8, 10, 40));
        // Darker towards both sides, where the text sits; the phones stay in the light.
        for ($x = 0; $x < $W; $x += 8) {
            $d = min(1, abs($x + 4 - $W / 2) / 330);
            imagefilledrectangle($img, $x, 0, $x + 7, $H, imagecolorallocatealpha($img, 8, 8, 10, (int) (127 - 70 * $d)));
        }
    }

    // The phones in the middle, where a glance lands and where chat apps crop small previews:
    // home in front, the drawer tucked behind to its right, both on a glow of the accent colour.
    $pw = 256; $ph = (int) round($pw * 2.16); $py = (int) (($H - $ph) / 2);
    $fx = $drawer ? 600 - 192 : 600 - (int) ($pw / 2);
    if ($front) poster_glow($img, 600, (int) ($H / 2), 900, 820, $meta['accent'] ?? '#F56A36');
    if ($drawer) {
        $dw = (int) round($pw * 0.9); $dh = (int) round($ph * 0.9);
        poster_phone($img, $drawer, $fx + 154, $py + (int) (($ph - $dh) / 2), $dw, $dh, 0.08);
    }
    if ($front) poster_phone($img, $front, $fx, $py, $pw, $ph);
    if ($wall) imagedestroy($wall);
    if ($home) imagedestroy($home);
    if ($drawer) imagedestroy($drawer);

    $display = __DIR__ . '/fonts/display.ttf';
    $text = __DIR__ . '/fonts/text.ttf';
    $mono = __DIR__ . '/fonts/mono.ttf';
    $white = hex_color($img, '#F4F2ED');
    $dim = hex_color($img, '#C9C6BE');
    $mute = hex_color($img, '#8E8B84');
    $accent = hex_color($img, $meta['accent'] ?? '#F56A36');
    $L = 60; $leftW = 318;          // left column: what it is and who made it
    $R = 836; $rightW = 310;        // right column: what's in it

    // GD sizes are points at 96 dpi: 1 pt = 1.33 px.
    $kicker = ($meta['kind'] ?? 'orion') === 'odock' ? 'HALCYON LOOK' : 'HALCYON SETUP';
    imagefilledellipse($img, $L + 6, 86, 12, 12, $accent);
    imagettftext($img, 12.5, 0, $L + 24, 93, $dim, $mono, $kicker);

    // The title, as large as fits in up to three lines.
    $title = $meta['title'] !== '' ? $meta['title'] : ucwords(str_replace('-', ' ', explode('--', $setupName)[0]));
    $size = 42;
    while ($size > 26 && count(wrap_text($display, $size, $title, $leftW, 4)) > 3) $size -= 2;
    $lines = wrap_text($display, $size, $title, $leftW, 3);
    $lh = (int) round($size * 1.5);
    $y = 150 + $lh - 10;
    foreach ($lines as $line) { imagettftext($img, $size, 0, $L - 2, $y, $white, $display, $line); $y += $lh; }
    if (($meta['author'] ?? '') !== '') {
        imagettftext($img, 16, 0, $L, $y - 14, $accent, $mono, fit_text($mono, 16, '@' . $meta['author'], $leftW));
    }

    imagettftext($img, 11.5, 0, $L, 560, $mute, $mono, 'FREE  ·  FOR ANDROID');
    imagettftext($img, 11.5, 0, $L, 582, $mute, $mono, 'OPENS IN HALCYON LAUNCHER');

    // What's in it, one per line, centred on the right.
    $facts = array_slice($meta['facts'] ?? [], 0, 4);
    if ($facts) {
        $step = 46;
        $y = (int) ($H / 2 - (count($facts) * $step) / 2) + 24;
        imagettftext($img, 11.5, 0, $R, $y - 34, $mute, $mono, "WHAT'S IN IT");
        imagefilledrectangle($img, $R, $y - 22, $R + 44, $y - 20, $accent);
        foreach ($facts as $i => $fact) {
            imagefilledellipse($img, $R + 6, $y + 12 + $i * $step - 8, 9, 9, $accent);
            imagettftext($img, 17, 0, $R + 24, $y + 12 + $i * $step, $dim, $text, fit_text($text, 17, $fact, $rightW - 24));
        }
    }

    $ok = imagejpeg($img, $out, 88);
    imagedestroy($img);
    if ($ok) @chmod($out, 0644);
    return $ok ? basename($out) : null;
}

// ── Update from GitHub ───────────────────────────────────────────────────────
//
// Every push to main builds the site and publishes a "hosting" branch: the API in api/ and the
// built site in site/ (see .github/workflows/deploy.yml). These pull it, so nothing has to be
// uploaded by hand. config.php, setups, uploads and counters are never touched.

/** Downloads the hosting branch as a zip to a temp file. Throws with a message for the admin. */
function fetch_hosting_zip(): string
{
    $repo = (string) (cfg('update_repo') ?: 'gtxPrime/Orion-Website');
    $branch = (string) (cfg('update_branch') ?: 'hosting');
    if (!preg_match('#^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$#', $repo) || !preg_match('#^[A-Za-z0-9_./-]+$#', $branch)) {
        throw new RuntimeException('update_repo / update_branch look wrong in config.php');
    }
    $url = "https://codeload.github.com/$repo/zip/refs/heads/$branch";
    $headers = ['User-Agent: Orion-Setups-Updater'];
    if (cfg('github_token')) $headers[] = 'Authorization: Bearer ' . cfg('github_token');
    $tmp = tempnam(sys_get_temp_dir(), 'orh');
    $fh = fopen($tmp, 'wb');
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_FILE => $fh, CURLOPT_FOLLOWLOCATION => true, CURLOPT_MAXREDIRS => 3,
            CURLOPT_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTPS,
            CURLOPT_HTTPHEADER => $headers, CURLOPT_TIMEOUT => 120, CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_NOPROGRESS => false,
            CURLOPT_PROGRESSFUNCTION => fn($c, $dlTotal, $dl) => $dl > 300 * 1024 * 1024 ? 1 : 0,
        ]);
        $ok = curl_exec($ch);
        $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        curl_close($ch);
        fclose($fh);
        if (!$ok || $code !== 200) { @unlink($tmp); throw new RuntimeException("GitHub answered $code: no hosting branch yet. On GitHub open the repo → Actions → enable workflows, then push to main (or run the workflow)."); }
    } else {
        $ctx = stream_context_create(['http' => ['header' => implode("\r\n", $headers), 'timeout' => 120, 'follow_location' => 1]]);
        $in = @fopen($url, 'rb', false, $ctx);
        if (!$in) { fclose($fh); @unlink($tmp); throw new RuntimeException('Could not reach GitHub (allow_url_fopen off and no curl?)'); }
        stream_copy_to_stream($in, $fh, 300 * 1024 * 1024);
        fclose($in);
        fclose($fh);
    }
    return $tmp;
}

/** Whether an install path is unsafe or protected (settings, setups, uploads, counters). */
function install_skip(string $rel, string $sub, array $protect): bool
{
    if ($rel === '' || strpos($rel, '..') !== false || strpos($rel, "\\") !== false || $rel[0] === '/' || preg_match('#(^|/)\.git(/|$)#', $rel)) return true;
    // The site is static: nothing that could run as code goes into its folder.
    if ($sub === 'site' && preg_match('/\.(php\d?|phtml|phar|pht|cgi|pl|py|sh)$/i', $rel)) return true;
    foreach ($protect as $p) if ($rel === $p || (substr($p, -1) === '/' && strpos($rel, $p) === 0 && substr($rel, -9) !== '.htaccess')) return true;
    return false;
}

/** GET with curl. Returns [status, body]. */
function http_get(string $url, int $timeout = 60): array
{
    $headers = ['User-Agent: Orion-Setups-Updater'];
    if (cfg('github_token') && strpos($url, 'github') !== false) $headers[] = 'Authorization: Bearer ' . cfg('github_token');
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_MAXREDIRS => 3,
        CURLOPT_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_HTTPHEADER => $headers, CURLOPT_TIMEOUT => $timeout]);
    $body = (string) curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);
    return [$code, $body];
}

/**
 * Fast path: read the hosting build's MANIFEST.json (sha1 of every file), compare with what is
 * here, and download only the files that differ, 8 at a time, from that exact commit (so a
 * cache can never mix old and new files). Returns [written, skipped, removed, commit] or null
 * when there is no manifest or so much changed that the one-zip download is quicker.
 */
function install_changed(string $sub, string $dest, array $protect, bool $pruneAstro = false): ?array
{
    if (!function_exists('curl_multi_init')) return null;
    $repo = (string) (cfg('update_repo') ?: 'gtxPrime/Orion-Website');
    $branch = (string) (cfg('update_branch') ?: 'hosting');
    if (!preg_match('#^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$#', $repo) || !preg_match('#^[A-Za-z0-9_./-]+$#', $branch)) return null;
    [$c, $b] = http_get("https://api.github.com/repos/$repo/commits/" . rawurlencode($branch), 20);
    $sha = $c === 200 ? (string) (json_decode($b, true)['sha'] ?? '') : '';
    if (!preg_match('/^[a-f0-9]{40}$/', $sha)) return null;
    $raw = "https://raw.githubusercontent.com/$repo/$sha/";
    [$c, $b] = http_get($raw . 'MANIFEST.json', 30);
    $man = $c === 200 ? json_decode($b, true) : null;
    if (!is_array($man) || !is_array($man['files'] ?? null)) return null;

    $dest = rtrim($dest, '/');
    if (!is_dir($dest) || !is_writable($dest)) throw new RuntimeException("$dest is not a writable folder");
    $want = []; $skipped = 0; $seen = [];
    foreach ($man['files'] as $path => $hash) {
        if (strpos($path, "$sub/") !== 0) continue;
        $rel = substr($path, strlen($sub) + 1);
        if (install_skip($rel, $sub, $protect)) { $skipped++; continue; }
        $seen[$rel] = true;
        $target = "$dest/$rel";
        if (is_file($target) && hash_file('sha1', $target) === $hash) continue;
        $want[$rel] = $hash;
    }
    if (count($want) > 250) return null;

    $written = 0;
    foreach (array_chunk($want, 8, true) as $batch) {
        $mh = curl_multi_init();
        $hs = [];
        foreach ($batch as $rel => $hash) {
            $ch = curl_init($raw . implode('/', array_map('rawurlencode', explode('/', "$sub/$rel"))));
            curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
                CURLOPT_TIMEOUT => 120, CURLOPT_HTTPHEADER => ['User-Agent: Orion-Setups-Updater']]);
            curl_multi_add_handle($mh, $ch);
            $hs[$rel] = $ch;
        }
        do { $st = curl_multi_exec($mh, $running); if ($running) curl_multi_select($mh, 1.0); } while ($running && $st === CURLM_OK);
        foreach ($hs as $rel => $ch) {
            $bytes = (string) curl_multi_getcontent($ch);
            $ok = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE) === 200 && sha1($bytes) === $batch[$rel];
            curl_multi_remove_handle($mh, $ch);
            curl_close($ch);
            if (!$ok) throw new RuntimeException("Download of $sub/$rel failed or did not match; nothing half-done is left, try again.");
            $target = "$dest/$rel";
            if (!is_dir(dirname($target))) @mkdir(dirname($target), 0755, true);
            $tmp = $target . '.upd-' . bin2hex(random_bytes(4));
            if (file_put_contents($tmp, $bytes) === false || !@rename($tmp, $target)) { @unlink($tmp); $skipped++; continue; }
            @chmod($target, 0644);
            $written++;
        }
        curl_multi_close($mh);
    }
    $removed = 0;
    if ($pruneAstro && is_dir("$dest/_astro") && count($seen) > 10) {
        foreach ((array) scandir("$dest/_astro") as $f) {
            if (!is_string($f) || $f[0] === '.') continue;
            if (!isset($seen["_astro/$f"]) && is_file("$dest/_astro/$f")) { @unlink("$dest/_astro/$f"); $removed++; }
        }
    }
    return [$written, $skipped, $removed, ['commit' => (string) ($man['commit'] ?? $sha), 'date' => (string) ($man['date'] ?? '')]];
}

/**
 * Copies [$sub]/ from the hosting zip into [$dest]. Files are written beside their target and
 * renamed over it, so a visitor never gets half a file. Paths are checked; protected ones
 * (settings, setups, uploads, counters) are skipped. With [$pruneAstro], built assets that the
 * new site no longer uses (old hashed files in _astro/) are removed afterwards.
 * Returns [written, skipped, removed].
 */
function install_from_zip(string $zipPath, string $sub, string $dest, array $protect, bool $pruneAstro = false): array
{
    $z = new ZipArchive();
    if ($z->open($zipPath) !== true) throw new RuntimeException('The download is not a zip');
    $dest = rtrim($dest, '/');
    if (!is_dir($dest) || !is_writable($dest)) throw new RuntimeException("$dest is not a writable folder");
    $written = 0; $skipped = 0; $removed = 0; $seen = [];
    for ($i = 0; $i < $z->numFiles; $i++) {
        $name = (string) $z->getNameIndex($i);
        // "<repo>-<branch>/<sub>/path"
        $parts = explode('/', $name, 3);
        if (count($parts) < 3 || $parts[1] !== $sub || $parts[2] === '' || substr($name, -1) === '/') continue;
        $rel = $parts[2];
        if (install_skip($rel, $sub, $protect)) { $skipped++; continue; }
        $seen[$rel] = true;
        $target = "$dest/$rel";
        if (!is_dir(dirname($target))) @mkdir(dirname($target), 0755, true);
        $bytes = $z->getFromIndex($i);
        if ($bytes === false) { $skipped++; continue; }
        if (is_file($target) && filesize($target) === strlen($bytes) && hash_file('sha1', $target) === sha1($bytes)) continue;
        $tmp = $target . '.upd-' . bin2hex(random_bytes(4));
        if (file_put_contents($tmp, $bytes) === false || !@rename($tmp, $target)) { @unlink($tmp); $skipped++; continue; }
        @chmod($target, 0644);
        $written++;
    }
    $z->close();
    if ($pruneAstro && is_dir("$dest/_astro") && count($seen) > 10) {
        foreach ((array) scandir("$dest/_astro") as $f) {
            if (!is_string($f) || $f[0] === '.') continue;
            if (!isset($seen["_astro/$f"]) && is_file("$dest/_astro/$f")) { @unlink("$dest/_astro/$f"); $removed++; }
        }
    }
    return [$written, $skipped, $removed];
}

/** The hosting commit last installed (data/installed.json). */
function installed_version(): array
{
    return json_decode((string) @file_get_contents(dir_data() . '/installed.json'), true) ?: [];
}

/** Festive themes the site knows (src/data/festivals.ts), plus "auto" (calendar) and "off". */
const SITE_FESTIVALS = [
    'auto' => 'Calendar (changes with the season)',
    'off' => 'Off (no festive theme)',
    'christmas' => 'Christmas & Winter',
    'newyear' => 'New Year Fireworks',
    'sankranti' => 'Makar Sankranti / Pongal',
    'freedom' => 'Republic / Independence Day',
    'valentine' => 'Valentine’s Week',
    'holi' => 'Holi',
    'spring' => 'Spring Bloom',
    'baisakhi' => 'Baisakhi / Vishu',
    'eid' => 'Eid al-Fitr / al-Adha',
    'solstice' => 'Summer Solstice',
    'lantern' => 'Lantern Festival',
    'navratri' => 'Navratri & Dussehra',
    'halloween' => 'Halloween',
    'diwali' => 'Diwali',
];

/** Site-wide settings chosen in admin.php (data/site.json). */
/** Seasonal effects in Halcyon Settings (read via site.php, and pushed on save in admin.php). */
const APP_SEASONS = [
    'off' => 'Off (no seasonal effects)',
    'auto' => 'By date (winter Dec–Feb, Christmas 20–26 Dec, New Year 30 Dec–2 Jan)',
    'winter' => 'Winter (falling snow)',
    'christmas' => 'Christmas (snow, Santa and a tree)',
    'newyear' => 'New Year (confetti and fireworks)',
];

function site_settings(): array
{
    $s = json_decode((string) @file_get_contents(dir_data() . '/site.json'), true);
    $fest = is_array($s) ? (string) ($s['festival'] ?? 'auto') : 'auto';
    if (!array_key_exists($fest, SITE_FESTIVALS)) $fest = 'auto';
    $season = is_array($s) ? (string) ($s['app_season'] ?? 'off') : 'off';
    if (!array_key_exists($season, APP_SEASONS)) $season = 'off';
    return ['festival' => $fest, 'app_season' => $season];
}

function save_site_settings(array $s): bool
{
    if (!is_dir(dir_data())) @mkdir(dir_data(), 0755, true);
    return @file_put_contents(dir_data() . '/site.json', json_encode($s), LOCK_EX) !== false;
}

/* ---------- Small JSON stores in data/ ---------- */

function data_read(string $file, array $default = []): array
{
    $v = json_decode((string) @file_get_contents(dir_data() . "/$file"), true);
    return is_array($v) ? $v : $default;
}

function data_write(string $file, array $v): bool
{
    if (!is_dir(dir_data())) @mkdir(dir_data(), 0755, true);
    return @file_put_contents(dir_data() . "/$file", json_encode($v, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), LOCK_EX) !== false;
}

/** The admin password hash: one changed in admin.php (data/auth.json) wins over config.php. */
function admin_hash(): string
{
    $a = data_read('auth.json');
    return (string) ($a['hash'] ?? '') ?: (string) cfg('admin_password_hash');
}

/* ---------- Docs edits (shown on /docs at runtime, no rebuild) ---------- */

/** Chapter ids on /docs (src/data/orionGuideData.ts DOC_CHAPTERS). */
const DOC_CHAPTER_IDS = [
    'getting-started' => 'Getting started', 'where-everything-is' => 'Where everything is', 'home-screen' => 'Home screen',
    'clock-studio' => 'Clock, wallpaper & studio', 'app-drawer' => 'App drawer', 'universal-search' => 'Universal search',
    'scribe' => 'Scribe', 'gestures-motion' => 'Gestures and motion', 'look-and-feel' => 'Look and feel',
    'apps-privacy' => 'Apps and privacy', 'focus-bedtime' => 'Focus & bedtime', 'backup-restore' => 'Backup & restore',
    'flex-share' => 'Share your setup', 'edge-deck' => 'GxDevs apps', 'orion-prime' => 'Prime', 'about-permissions' => 'About permissions', 'settings-reference' => 'Settings reference',
    'troubleshooting' => 'Troubleshooting',
];

/** {banner: {text, tone}, notes: {chapterId: text}, fixes: [{find, replace}], updated} */
function docs_settings(): array
{
    $d = data_read('docs.json');
    return [
        'banner' => ['text' => (string) ($d['banner']['text'] ?? ''), 'tone' => (string) ($d['banner']['tone'] ?? 'info')],
        'notes' => array_filter((array) ($d['notes'] ?? []), 'is_string'),
        'fixes' => array_values(array_filter((array) ($d['fixes'] ?? []), fn($f) => is_array($f) && ($f['find'] ?? '') !== '')),
        // Text edits on the guide itself: {c: chapter id, o: the text as built, t: the new text}
        'edits' => array_values(array_filter((array) ($d['edits'] ?? []), fn($e) => is_array($e) && ($e['c'] ?? '') !== '' && ($e['o'] ?? '') !== '')),
        'updated' => (string) ($d['updated'] ?? ''),
    ];
}

const DOC_BLOCK_TAGS = ['h2', 'h3', 'h4', 'p', 'li', 'dt', 'dd', 'td', 'th'];

/**
 * Every text block of the live guide (/docs), per chapter, for the admin's editor: titles,
 * paragraphs, list items and table cells that hold no other block. Read from the site's built
 * docs/index.html on this server (or fetched), cached in data/ until that file changes.
 * Returns [chapterId => ['title' => …, 'blocks' => [[tag, text], …]]].
 */
function docs_blocks(): array
{
    $root = (string) cfg('site_root');
    $file = $root !== '' ? rtrim($root, '/') . '/docs/index.html' : '';
    $stamp = $file !== '' && is_file($file) ? (string) filemtime($file) : date('Y-m-d-H');
    $cache = data_read('docs-blocks.json');
    if (($cache['stamp'] ?? '') === $stamp && !empty($cache['chapters'])) return $cache['chapters'];
    $html = $file !== '' && is_file($file) ? (string) file_get_contents($file) : (http_get('https://orionlauncher.space/docs/', 30)[1] ?? '');
    if ($html === '') return [];
    $doc = new DOMDocument();
    libxml_use_internal_errors(true);
    $doc->loadHTML('<?xml encoding="utf-8"?>' . $html);
    libxml_clear_errors();
    $xp = new DOMXPath($doc);
    $isBlock = implode(' or ', array_map(fn($t) => "self::$t", DOC_BLOCK_TAGS));
    $hasBlock = implode(' or ', array_map(fn($t) => ".//$t", DOC_BLOCK_TAGS));
    $out = [];
    foreach ($xp->query('//section[contains(concat(" ", normalize-space(@class), " "), " doc-sec ")][@id]') as $sec) {
        $id = $sec->getAttribute('id');
        $blocks = [];
        foreach ($xp->query(".//*[$isBlock][not($hasBlock)]", $sec) as $el) {
            $t = trim((string) preg_replace('/[\s\x{00A0}]+/u', ' ', $el->textContent));
            if ($t === '' || mb_strlen($t) < 2) continue;
            $blocks[] = [$el->nodeName, $t];
        }
        $title = $xp->query('.//h2', $sec)->item(0);
        $out[$id] = ['title' => $title ? trim($title->textContent) : $id, 'blocks' => $blocks];
    }
    if ($out) data_write('docs-blocks.json', ['stamp' => $stamp, 'chapters' => $out]);
    return $out;
}

/* ---------- Push notifications (Firebase Cloud Messaging HTTP v1) ---------- */

/** The Firebase service-account key uploaded in admin.php (data/ is never served). */
function fcm_key(): ?array
{
    $k = data_read('fcm-key.json');
    return !empty($k['private_key']) && !empty($k['client_email']) && !empty($k['project_id']) ? $k : null;
}

function b64url(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }

/** OAuth token for FCM from the service account (signed JWT), cached until it nearly expires. */
function fcm_token(array $key): string
{
    $c = data_read('fcm-token.json');
    if (($c['exp'] ?? 0) > time() + 120 && ($c['who'] ?? '') === $key['client_email']) return (string) $c['token'];
    $now = time();
    $head = b64url(json_encode(['alg' => 'RS256', 'typ' => 'JWT']));
    $claims = b64url(json_encode([
        'iss' => $key['client_email'], 'scope' => 'https://www.googleapis.com/auth/firebase.messaging',
        'aud' => 'https://oauth2.googleapis.com/token', 'iat' => $now, 'exp' => $now + 3600,
    ]));
    $pk = openssl_pkey_get_private((string) $key['private_key']);
    if (!$pk || !openssl_sign("$head.$claims", $sig, $pk, OPENSSL_ALGO_SHA256)) throw new RuntimeException('The service-account key could not sign (is it the right JSON?)');
    [$code, $body] = http_post('https://oauth2.googleapis.com/token', http_build_query([
        'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer', 'assertion' => "$head.$claims." . b64url($sig),
    ]), ['Content-Type: application/x-www-form-urlencoded']);
    $r = json_decode($body, true);
    if ($code !== 200 || empty($r['access_token'])) throw new RuntimeException("Google sign-in failed ($code): " . substr($body, 0, 200));
    data_write('fcm-token.json', ['token' => $r['access_token'], 'exp' => $now + (int) ($r['expires_in'] ?? 3600), 'who' => $key['client_email']]);
    return (string) $r['access_token'];
}

/** POST with curl (or streams as a fallback). Returns [status, body]. */
function http_post(string $url, string $body, array $headers): array
{
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_HTTPHEADER => $headers,
            CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 30]);
        $out = (string) curl_exec($ch);
        $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        curl_close($ch);
        if ($code === 0) throw new RuntimeException("Network error: $err");
        return [$code, $out];
    }
    $ctx = stream_context_create(['http' => ['method' => 'POST', 'header' => implode("\r\n", $headers), 'content' => $body, 'ignore_errors' => true, 'timeout' => 30]]);
    $out = (string) @file_get_contents($url, false, $ctx);
    $code = isset($http_response_header[0]) && preg_match('#\s(\d{3})\s#', $http_response_header[0], $m) ? (int) $m[1] : 0;
    if ($code === 0) throw new RuntimeException('Network error');
    return [$code, $out];
}

/** Send one data message to a topic or a device token. Returns FCM's message name. */
function fcm_send(array $target, array $data): string
{
    $key = fcm_key();
    if (!$key) throw new RuntimeException('Upload the Firebase service-account key first (Notifications → Firebase key).');
    $data = array_map('strval', array_filter($data, fn($v) => $v !== null && $v !== ''));
    $msg = ['message' => $target + ['data' => $data, 'android' => ['priority' => 'high', 'ttl' => (7 * 86400) . 's']]];
    $json = json_encode($msg, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if (strlen(json_encode($data)) > 3800) throw new RuntimeException('Too long for a push (about 4 KB). Shorten the changelog.');
    [$code, $body] = http_post("https://fcm.googleapis.com/v1/projects/{$key['project_id']}/messages:send", $json,
        ['Authorization: Bearer ' . fcm_token($key), 'Content-Type: application/json; charset=UTF-8']);
    $r = json_decode($body, true);
    if ($code !== 200) throw new RuntimeException("Firebase answered $code: " . (string) ($r['error']['message'] ?? substr($body, 0, 200)));
    return (string) ($r['name'] ?? 'sent');
}

/** What a tap opens in Halcyon (tools/update_push/send_update.py TAP_TARGETS). [url, first versionCode or null]. */
const PUSH_TAP_TARGETS = [
    'play' => ['Play Store page (default)', '', null],
    'prime' => ['Prime sale sheet', 'orion://prime', 23],
    'prime_feature' => ['Prime sheet for one feature (name it below)', 'orion://prime?feature=', 24],
    'settings' => ['Settings', 'orion://settings', 23],
    'f:bedtime' => ['Feature · Bedtime home', 'orion://feature/bedtime', 24],
    'f:smart_line' => ['Feature · Smart line', 'orion://feature/smart_line', 24],
    'f:private_space' => ['Feature · Private space', 'orion://feature/private_space', 24],
    'f:daily_wallpaper' => ['Feature · Daily wallpaper', 'orion://feature/daily_wallpaper', 24],
    'f:automation' => ['Feature · Automation apps', 'orion://feature/automation', 24],
    'f:clock_style' => ['Feature · Clock styles', 'orion://feature/clock_style', 24],
    'f:scribble' => ['Feature · Scribble', 'orion://feature/scribble', 24],
    'p:home' => ['Settings · Home screen', 'orion://settings/home', 24],
    'p:drawer' => ['Settings · App drawer', 'orion://settings/drawer', 24],
    'p:look' => ['Settings · Look & feel', 'orion://settings/look', 24],
    'p:clock' => ['Settings · Clock & weather', 'orion://settings/clock', 24],
    'p:gestures' => ['Settings · Gestures & motion', 'orion://settings/gestures', 24],
    'p:search' => ['Settings · Search', 'orion://settings/search', 24],
    'p:privacy' => ['Settings · Apps & privacy', 'orion://settings/privacy', 24],
    'p:focus' => ['Settings · Focus', 'orion://settings/focus', 24],
    'p:backup' => ['Settings · Backup & restore', 'orion://settings/backup', 24],
    'p:about' => ['Settings · About', 'orion://settings/about', 24],
    'url' => ['A web link (type it below)', null, null],
];

/* ---------- Setup decisions (admin.php and the Telegram bot) ---------- */

/** Find a waiting or live setup by its name or by the 12-hex id at its end. [dir, name] or null. */
function find_setup(string $key): ?array
{
    foreach ([dir_pending(), dir_files()] as $dir) {
        foreach (array_keys(setup_files($dir)) as $n) {
            if ($n === $key || preg_match('/--' . preg_quote($key, '/') . '\.(orion|odock)$/', $n)) return [$dir, $n];
        }
    }
    return null;
}

/** The settings a .hdock carries (BackupManager.LOOK_KEYS in the app). */
const ODOCK_KEYS = [
    'homeBackgroundEffect', 'homeEffectIntensity', 'wallpaperEffectOnWorkspace', 'wallpaperBlurLayer',
    'drawerBackgroundEffect', 'drawerEffectIntensity', 'drawerBackgroundBlur', 'wallpaperDimLevel',
    'applyWallpaperToDrawer', 'applyWallpaperToLockScreen', 'textHomeWallpaperDim', 'textHomeWallpaperBlur',
    'wallpaperDepthClockEnabled', 'wallpaperDepthThreshold', 'wallpaperDepthCutoutAlpha', 'wallpaperDepthSoftness',
    'showClock', 'clockType', 'clockFont', 'clockColorTheme', 'clockCardStyle', 'clockScale', 'clockDigitMotion',
    'depthClockOnHome', 'depthClockFace', 'depthClockStyle', 'depthClockShowDate', 'depthClockFitSubject', 'depthClockFitGap',
    'depthClockX', 'depthClockY', 'depthClockW', 'depthClockH', 'depthClockFx', 'depthClockWallTone', 'depthClockWeight',
    'clockCustomArgb', 'clockColorBrightness', 'clockColorAlpha', 'clockFill', 'clockGradDir', 'clockGradEndArgb', 'clockGradBalance',
    'drawerDefaultLayoutMode', 'drawerGridColumns', 'drawerGridRows', 'drawerGridFillPage', 'drawerLongScroll',
    'drawerTabBarPosition', 'drawerTabBarStyle', 'drawerTabCardCurve',
    'drawerCellHeightFactor', 'drawerLeftRightMarginFactor', 'drawerPaddingTopFactor',
    'drawerIconSizeFactor', 'drawerIconLabelSizeFactor', 'showIconLabelsInDrawer', 'twoLineAllApps', 'drawerOpacity', 'pageTransition',
    'iconShape', 'iconScale', 'iconStyle', 'iconBgPalette', 'iconBadgeEffect', 'iconMonochromeThemed', 'iconMonochromeTint',
    'showLabels', 'labelFontSize', 'twoLineLabels', 'accentColorHex', 'amoledBlack',
    'searchBarStyle', 'searchBarGlass', 'searchBarFill', 'searchBarFillColor', 'pageIndicatorStyle', 'weatherPillStyle', 'hideStatusBar',
];

/** "<base>.look.odock" beside a .halcyon: its look only. (A .halcyon can't be made from a .hdock.) */
function look_name(string $setupName): string { return preg_replace('/\.orion$/', '.look.odock', $setupName); }

/**
 * Builds the .hdock for an approved .halcyon, like the app's Settings › Export look: odock.json with
 * the look settings only, plus the portrait wallpaper and the listing. Returns the file name or null.
 */
function make_look_odock(string $dir, string $name): ?string
{
    if (substr($name, -6) !== '.orion') return null;
    $in = new ZipArchive();
    if ($in->open("$dir/$name") !== true) return null;
    $root = json_decode((string) $in->getFromName('backup.json'), true);
    $set = is_array($root['settings'] ?? null) ? $root['settings'] : null;
    if (!$set) { $in->close(); return null; }
    $look = array_intersect_key($set, array_flip(ODOCK_KEYS));
    // A font file on the sender's phone means nothing on another: the default face instead.
    if (($look['clockFont'] ?? '') === 'CUSTOM') $look['clockFont'] = 'SYSTEM_SANS';
    $out = look_name($name);
    $tmp = "$dir/.tmp-" . bin2hex(random_bytes(4)) . '.odock';
    $z = new ZipArchive();
    if ($z->open($tmp, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) { $in->close(); return null; }
    $z->addFromString('odock.json', json_encode(['format' => 'odock', 'version' => 1, 'timestamp' => (int) (microtime(true) * 1000), 'settings' => (object) $look], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
    foreach (['wallpaper_portrait.png', 'listing.json', 'depth_subject.webp', 'depth_subject.json', 'preview.json'] as $e) {
        $b = $in->getFromName($e);
        if ($b !== false) { $z->addFromString($e, $b); if (substr($e, -5) !== '.json') $z->setCompressionName($e, ZipArchive::CM_STORE); }
    }
    $z->close();
    $in->close();
    if (!@rename($tmp, "$dir/$out")) { @unlink($tmp); return null; }
    @chmod("$dir/$out", 0644);
    return $out;
}

/** approve | reject | remove a setup. Returns a message for the admin. */
function setup_decide(string $act, string $name): string
{
    if (!preg_match(NAME_RE, $name)) return 'Bad name.';
    $from = $act === 'approve' || $act === 'reject' ? dir_pending() : dir_files();
    if (!is_file("$from/$name")) return 'Already handled (it is no longer there).';
    $group = array_merge([$name], shots_for($from, $name));
    if (is_file("$from/" . poster_name($name))) $group[] = poster_name($name);
    if (substr($name, -6) === '.orion' && is_file("$from/" . look_name($name))) $group[] = look_name($name);
    if ($act === 'approve') {
        if (!is_dir(dir_files())) @mkdir(dir_files(), 0755, true);
        foreach ($group as $f) { @rename("$from/$f", dir_files() . "/$f"); @touch(dir_files() . "/$f"); }
        make_poster(dir_files(), $name);
        $look = make_look_odock(dir_files(), $name);
        return "Approved $name. It is live on the gallery" . ($look ? ', with its look as a .hdock too.' : '.');
    }
    if ($act === 'reject' || $act === 'remove') {
        foreach ($group as $f) @unlink("$from/$f");
        return ($act === 'reject' ? 'Rejected and deleted ' : 'Took down ') . $name . '.';
    }
    return 'Unknown action.';
}

/** title/author/description from a setup file's listing.json. */
function listing_of(string $path): array
{
    $z = new ZipArchive();
    if ($z->open($path) !== true) return [];
    $l = json_decode((string) $z->getFromName('listing.json'), true) ?: [];
    $z->close();
    return $l;
}

/**
 * New title/author/description/tags for a setup, written into its listing.json (and into the
 * .hdock made from it, if any). The file keeps its name, so shared links still work.
 */
function setup_edit(string $name, bool $pending, array $in): string
{
    $dir = $pending ? dir_pending() : dir_files();
    if (!preg_match(NAME_RE, $name) || !is_file("$dir/$name")) return 'That setup is gone.';
    $title = clean_text($in['title'] ?? '', 60);
    $author = slugify(ltrim(clean_text($in['author'] ?? '', 40), '@'), 30);
    if ($title === '' || $author === '') return 'Title and author are needed.';
    $tags = array_values(array_unique(array_filter(array_map(fn($t) => clean_text($t, 24), explode(',', (string) ($in['tags'] ?? ''))))));
    // Its address: the one asked for, else the one it has now, so a new title doesn't break shared links.
    $current = $pending ? '' : (string) (setup_index()[$name]['name'] ?? '');
    $slug = trim((string) ($in['slug'] ?? '')) !== '' ? slugify((string) $in['slug'], 60) : ($current !== '' ? $current : slugify($title, 60));
    if (in_array($slug, RESERVED_SLUGS, true)) return "“{$slug}” is a page of the site; pick another name.";
    $files = [$name];
    if (is_file("$dir/" . look_name($name)) && look_name($name) !== $name) $files[] = look_name($name);
    foreach ($files as $f) {
        $l = listing_of("$dir/$f");
        $l['title'] = $title;
        $l['author'] = $author;
        $l['description'] = clean_text($in['description'] ?? '', 400);
        $l['tags'] = array_slice($tags, 0, 6);
        $l['slug'] = $slug;
        // Edited on a copy and moved over, so a failed write never leaves a broken file.
        $tmp = "$dir/.tmp-" . bin2hex(random_bytes(4)) . '.zip';
        if (!@copy("$dir/$f", $tmp)) return "Couldn't copy $f.";
        $z = new ZipArchive();
        if ($z->open($tmp) !== true) { @unlink($tmp); return "Couldn't open $f."; }
        $z->addFromString('listing.json', encode_json((object) $l));
        $kept = (int) @filemtime("$dir/$f");
        if (!$z->close() || !@rename($tmp, "$dir/$f")) { @unlink($tmp); return "Couldn't save $f."; }
        // Same date as before: it's still the same setup, in the same place in the list.
        if ($kept) @touch("$dir/$f", $kept);
    }
    @unlink("$dir/" . poster_name($name));
    @unlink(dir_data() . '/slugs.json');
    return "Saved the info for “{$title}”.";
}

/**
 * A new .halcyon / .hdock in place of a setup's file: checked and cleaned like an upload, with the
 * setup's own listing.json (title, info, address name, upload time) put back in. The file keeps
 * its name and date, so its link, ID and place in the list stay; the drawn pictures, the poster
 * and the .hdock made from it are made again.
 */
function setup_replace(string $name, bool $pending, ?array $f): string
{
    $dir = $pending ? dir_pending() : dir_files();
    if (!preg_match(NAME_RE, $name) || !is_file("$dir/$name")) return 'That setup is gone.';
    if (!$f || ($f['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK || !is_uploaded_file((string) $f['tmp_name'])) {
        return in_array($f['error'] ?? 0, [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true) ? 'That file is too large.' : 'No file received.';
    }
    if ((int) $f['size'] > (int) (cfg('max_setup_bytes') ?: 10 * 1024 * 1024)) return 'That file is too large (10 MB at most).';
    $want = substr($name, -6) === '.odock' ? 'odock' : 'orion';
    $tmp = "$dir/.tmp-" . bin2hex(random_bytes(4)) . ".$want";
    try {
        $kind = rebuild_setup((string) $f['tmp_name'], $tmp, listing_of("$dir/$name"));
    } catch (RuntimeException $e) {
        @unlink($tmp);
        return 'Not replaced: ' . $e->getMessage();
    }
    if ($kind !== $want) { @unlink($tmp); return 'Not replaced: that is a ' . ($kind === 'odock' ? '.hdock' : '.halcyon') . ', this setup is a ' . ($want === 'odock' ? '.hdock' : '.halcyon') . '.'; }
    $kept = (int) @filemtime("$dir/$name");
    if (!@rename($tmp, "$dir/$name")) { @unlink($tmp); return "Couldn't save the new file."; }
    @chmod("$dir/$name", 0644);
    if ($kept) @touch("$dir/$name", $kept);
    // What was drawn from the old file goes; it's drawn again from the new one.
    $base = preg_replace('/\.(orion|odock)$/', '', $name);
    foreach (glob("$dir/" . glob_escape($base) . '.poster*.jpg') ?: [] as $old) @unlink($old);
    foreach (SHOT_KINDS as $k) foreach (['webp', 'jpg'] as $e) @unlink("$dir/$base.$k.$e");
    // Telegram remembers files by name and date: forget this one so the new file is sent.
    $ids = data_read('tg-files.json');
    foreach (array_keys($ids) as $k) if (strpos($k, "$name@") === 0 || strpos($k, look_name($name) . '@') === 0) unset($ids[$k]);
    data_write('tg-files.json', $ids);
    if (!$pending && $want === 'orion' && is_file("$dir/" . look_name($name))) make_look_odock($dir, $name);
    return 'Replaced the file. Its link and info are the same; the pictures are drawn again now.';
}

/** [s] with glob()'s special characters escaped. */
function glob_escape(string $s): string { return preg_replace('/[*?\[\]]/', '[$0]', $s); }

/* ---------- Telegram bot: alerts with Approve/Reject, and admin commands ---------- */

/** {token, admins: [user ids], secret} from admin.php → Account → Telegram bot. */
function tg_settings(): array
{
    $t = data_read('telegram.json');
    return ['token' => (string) ($t['token'] ?? ''), 'admins' => array_values(array_map('intval', (array) ($t['admins'] ?? []))), 'secret' => (string) ($t['secret'] ?? '')];
}

/** Call the Bot API. $files: field => local path (multipart upload). */
function tg_api(string $method, array $params = [], array $files = []): array
{
    $t = tg_settings();
    if ($t['token'] === '') return ['ok' => false, 'description' => 'No bot token'];
    $ch = curl_init("https://api.telegram.org/bot{$t['token']}/$method");
    // CURLOPT_POST must come before CURLOPT_POSTFIELDS: set after, it turns a multipart upload
    // into an empty form and Telegram answers "there is no document in the request".
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 10, CURLOPT_TIMEOUT => $files ? 240 : 20]);
    if ($files) {
        foreach ($params as $k => $v) if (is_array($v)) $params[$k] = json_encode($v);
        foreach ($files as $k => $path) {
            if (!is_readable($path)) { tg_log("$method: can't read " . basename($path)); return ['ok' => false, 'description' => "Can't read " . basename($path) . ' on the server']; }
            $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
            $mime = ['jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp'][$ext] ?? 'application/octet-stream';
            $params[$k] = new CURLFile($path, $mime, basename($path));
        }
        curl_setopt($ch, CURLOPT_POSTFIELDS, $params);
    } else {
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($params));
        curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
    }
    $t0 = microtime(true);
    $raw = curl_exec($ch);
    $err = curl_error($ch);
    curl_close($ch);
    $r = json_decode((string) $raw, true);
    if (!is_array($r)) $r = ['ok' => false, 'description' => $err !== '' ? "Network: $err" : 'No answer from Telegram'];
    if (empty($r['ok']) && $method !== 'answerCallbackQuery') tg_log("$method failed after " . round(microtime(true) - $t0, 1) . 's: ' . (string) ($r['description'] ?? '?'));
    return $r;
}

/** Last 30 bot problems, newest first (shown in admin.php → Account). */
function tg_log(string $line): void
{
    $log = data_read('tg-log.json');
    array_unshift($log, ['at' => date('c'), 'msg' => mb_substr($line, 0, 300)]);
    data_write('tg-log.json', array_slice($log, 0, 30));
}

/**
 * Send a file to Telegram, uploading it only the first time: Telegram's file_id is kept
 * (data/tg-files.json, keyed by path + mtime) and reused, so later sends are instant.
 */
function tg_file_ref(string $path): ?string
{
    $ids = data_read('tg-files.json');
    $key = basename($path) . '@' . (int) @filemtime($path);
    return isset($ids[$key]) ? (string) $ids[$key] : null;
}

function tg_file_remember(string $path, ?string $fileId): void
{
    if (!$fileId) return;
    $ids = data_read('tg-files.json');
    $ids[basename($path) . '@' . (int) @filemtime($path)] = $fileId;
    data_write('tg-files.json', array_slice($ids, -400, null, true));
}

/** A small JPEG of a screenshot for Telegram (max 1280 px tall), cached in data/tg-prev/. Falls back to the original. */
function tg_preview(string $path): string
{
    if (!function_exists('imagecreatefromstring') || !function_exists('imagejpeg')) return $path;
    $dir = dir_data() . '/tg-prev';
    $out = "$dir/" . sha1(basename($path) . '@' . (int) @filemtime($path)) . '.jpg';
    if (is_file($out)) return $out;
    $img = @imagecreatefromstring((string) @file_get_contents($path));
    if (!$img) return $path;
    $w = imagesx($img); $h = imagesy($img);
    $nh = min($h, 1280); $nw = max(1, (int) round($w * $nh / $h));
    $dst = imagecreatetruecolor($nw, $nh);
    imagefill($dst, 0, 0, imagecolorallocate($dst, 11, 11, 12));
    imagecopyresampled($dst, $img, 0, 0, 0, 0, $nw, $nh, $w, $h);
    if (!is_dir($dir)) @mkdir($dir, 0755, true);
    $ok = @imagejpeg($dst, $out, 82);
    imagedestroy($img); imagedestroy($dst);
    return $ok ? $out : $path;
}

/**
 * One waiting setup to one chat, fastest first:
 *   1. the Home / Drawer screenshots (small JPEGs, or Telegram's cached copy),
 *   2. the details with ✅ Approve / 🗑 Reject (a plain message: no upload to wait for),
 *   3. the setup file itself (uploaded once, then reused for every other admin).
 * Problems are told in the chat and logged instead of failing silently.
 */
function tg_send_setup(int $chat, string $name, string $headline = ''): void
{
    $dir = dir_pending();
    $path = "$dir/$name";
    if (!is_file($path)) { tg_api('sendMessage', ['chat_id' => $chat, 'text' => 'That setup is no longer waiting.']); return; }
    $l = listing_of($path);
    $odock = substr($name, -6) === '.odock';
    tg_api('sendChatAction', ['chat_id' => $chat, 'action' => 'upload_photo']);

    $shots = shots_for($dir, $name);
    // Home first, then the drawer.
    usort($shots, fn($a, $b) => (strpos($a, '.home.') === false) <=> (strpos($b, '.home.') === false));
    if ($shots) {
        $media = []; $files = []; $paths = [];
        foreach ($shots as $i => $s) {
            $p = tg_preview("$dir/$s");
            $paths[] = $p;
            $ref = tg_file_ref($p);
            $cap = strpos($s, '.drawer.') !== false ? 'Drawer' : 'Home';
            if ($ref) { $media[] = ['type' => 'photo', 'media' => $ref, 'caption' => $cap]; }
            else { $media[] = ['type' => 'photo', 'media' => "attach://p$i", 'caption' => $cap]; $files["p$i"] = $p; }
        }
        $r = count($media) > 1
            ? tg_api('sendMediaGroup', ['chat_id' => $chat, 'media' => $media], $files)
            : ($files
                ? tg_api('sendPhoto', ['chat_id' => $chat, 'caption' => $media[0]['caption']], ['photo' => $files['p0']])
                : tg_api('sendPhoto', ['chat_id' => $chat, 'caption' => $media[0]['caption'], 'photo' => $media[0]['media']]));
        if (!empty($r['ok'])) {
            $msgs = isset($r['result'][0]) ? $r['result'] : [$r['result']];
            foreach ($msgs as $i => $msg) {
                $ph = $msg['photo'] ?? [];
                if ($ph && isset($paths[$i])) tg_file_remember($paths[$i], (string) end($ph)['file_id']);
            }
        }
    }

    $size = number_format(filesize($path) / 1048576, 1);
    $text = ($headline !== '' ? "$headline
" : '')
        . '<b>' . tg_esc((string) ($l['title'] ?? $name)) . '</b> by @' . tg_esc((string) ($l['author'] ?? '?'))
        . (($l['description'] ?? '') !== '' ? "
" . tg_esc(mb_substr((string) $l['description'], 0, 400)) : '')
        . "
<i>" . ($odock ? '🎨 .hdock · look only' : '📱 .halcyon · whole setup, a .hdock is made on approve') . " · $size MB</i>";
    tg_api('sendMessage', ['chat_id' => $chat, 'text' => $text, 'parse_mode' => 'HTML', 'reply_markup' => tg_setup_buttons($name)]);

    if (filesize($path) > 49 * 1048576) { tg_api('sendMessage', ['chat_id' => $chat, 'text' => "The file is $size MB, over Telegram's 50 MB limit for bots. Download it from admin.php → Setups."]); return; }
    tg_api('sendChatAction', ['chat_id' => $chat, 'action' => 'upload_document']);
    $ref = tg_file_ref($path);
    $r = $ref
        ? tg_api('sendDocument', ['chat_id' => $chat, 'document' => $ref])
        : tg_api('sendDocument', ['chat_id' => $chat], ['document' => $path]);
    if (!empty($r['ok'])) tg_file_remember($path, (string) ($r['result']['document']['file_id'] ?? ''));
    else tg_api('sendMessage', ['chat_id' => $chat, 'text' => "Couldn't send the file (" . mb_substr((string) ($r['description'] ?? '?'), 0, 150) . '). You can still Approve / Reject above, or download it in admin.php → Setups.']);
}

function tg_esc(string $s): string { return htmlspecialchars($s, ENT_QUOTES, 'UTF-8'); }

/** Buttons under a waiting setup (callback data stays under Telegram's 64 bytes: the 12-hex id). */
function tg_setup_buttons(string $name): array
{
    $id = preg_match('/--([a-f0-9]{12})\.(orion|odock)$/', $name, $m) ? $m[1] : '';
    return ['inline_keyboard' => [[['text' => '✅ Approve', 'callback_data' => "ap:$id"], ['text' => '🗑 Reject', 'callback_data' => "rj:$id"]]]];
}

/** A new setup to every admin: screenshots, then details with Approve / Reject, then the file. Never throws. */
function notify_admins(string $name): void
{
    try {
        $t = tg_settings();
        if ($t['token'] === '' || !$t['admins']) return;
        @set_time_limit(600);
        foreach ($t['admins'] as $chat) {
            try { tg_send_setup((int) $chat, $name, '🆕 <b>New setup waiting</b>'); }
            catch (Throwable $e) { tg_log('Alert to ' . $chat . ' failed: ' . $e->getMessage()); }
        }
    } catch (Throwable $e) {
        tg_log('Alert failed: ' . $e->getMessage());
    }
}

/**
 * Write small PHP files into the site's folder that run this API's code. The site's updater never
 * copies PHP into that folder, so these are how the site gets the few pages it runs:
 *   setup-card.php  a setup's preview card for link-preview bots, at the setup's own address
 *                   (orionlauncher.space/setups/<id>-<name>) with no redirect to the API. Chat apps
 *                   (WhatsApp, X) drop the picture when the card's address redirects to another
 *                   host and back.
 *   get.php         orionlauncher.space/get: Android to Google Play, everything else home.
 *   open-setup.php  a setup's address on Android: opens it in Halcyon, or Google Play without it.
 * The site's .htaccess uses each one only while it exists. Without this API's file, they send
 * the request on to the same page on the API.
 */
function write_site_card(): void
{
    $root = (string) cfg('site_root');
    if ($root === '' || !is_dir($root)) return;
    $api = preg_replace('#/files/?$#', '', rtrim((string) cfg('public_base'), '/'));
    // name in the site => [this API's file, where to send the request when that file is gone]
    $query = "(\$_SERVER['QUERY_STRING'] ?? '') !== '' ? '?' . \$_SERVER['QUERY_STRING'] : ''";
    $stubs = [
        'setup-card.php' => ['share.php', var_export("$api/s/", true) . " . rawurlencode((string) (\$_GET['f'] ?? ''))"],
        'get.php' => ['get.php', var_export("$api/get.php", true) . " . ($query)"],
        'open-setup.php' => ['open-setup.php', var_export("$api/open-setup.php", true) . " . ($query)"],
    ];
    $tpl = <<<'PHP'
<?php
// Written by the Halcyon API (write_site_card): runs the API's __FILE_NAME__.
$f = __API_FILE__;
if (!is_file($f)) {
    header('Location: ' . __FALLBACK__, true, 302);
    exit;
}
require $f;

PHP;
    foreach ($stubs as $name => [$file, $fallback]) {
        $php = strtr($tpl, [
            '__FILE_NAME__' => $file,
            '__API_FILE__' => var_export(__DIR__ . "/$file", true),
            '__FALLBACK__' => $fallback,
        ]);
        $dest = rtrim($root, '/') . '/' . $name;
        if (@file_get_contents($dest) !== $php) @file_put_contents($dest, $php);
    }
}

/** Pull the latest "hosting" build from GitHub into the API ('api') or the site folder ('site'). */
function run_update(string $which): string
{
    @set_time_limit(300);
    $zipPath = '';
    try {
        $inst = installed_version();
        if ($which === 'api') {
            $dest = __DIR__;
            $protect = ['config.php', 'files/', 'pending/', 'data/', 'media/'];
            $prune = false;
        } else {
            $dest = (string) cfg('site_root');
            if ($dest === '' || !is_dir($dest)) throw new RuntimeException('Set site_root in config.php to the site folder (e.g. /home/you/public_html)');
            // Never write over this API if it lives inside the site's folder.
            $protect = [];
            $real = realpath($dest);
            if ($real && strpos(__DIR__ . '/', $real . '/') === 0) $protect[] = trim(substr(__DIR__, strlen($real)), '/') . '/';
            $prune = true;
        }
        $label = $which === 'api' ? 'API' : 'Site';
        $fast = install_changed($which, $dest, $protect, $prune);
        if ($fast) {
            [$w, $sk, $rm, $version] = $fast;
            $msg = $w === 0 && $rm === 0 ? "$label is already up to date." : "$label updated: downloaded only the $w changed file(s)" . ($rm ? ", removed $rm old asset(s)" : '') . '.';
        } else {
            $zipPath = fetch_hosting_zip();
            $z = new ZipArchive();
            $version = [];
            if ($z->open($zipPath) === true) {
                for ($i = 0; $i < $z->numFiles; $i++) {
                    if (preg_match('#^[^/]+/VERSION\.json$#', (string) $z->getNameIndex($i))) { $version = json_decode((string) $z->getFromIndex($i), true) ?: []; break; }
                }
                $z->close();
            }
            [$w, $sk, $rm] = install_from_zip($zipPath, $which, $dest, $protect, $prune);
            $msg = "$label updated from the full build: $w file(s) changed" . ($rm ? ", $rm old asset(s) removed" : '') . '.';
            @unlink($zipPath);
        }
        $inst[$which] = $version + ['at' => date('c')];
        @file_put_contents(dir_data() . '/installed.json', json_encode($inst));
        write_site_card();
        return $msg;
    } catch (Throwable $e) {
        if ($zipPath !== '') @unlink($zipPath);
        return 'Update failed: ' . $e->getMessage();
    }
}

/** The bot's command menu. */
/* ---------- Push composer (Telegram bot) ---------- */

const PUSH_FIELDS = [
    'title' => ['Title', 'Send the title (up to 120 characters).', 120],
    'body' => ['Message', 'Send the message (up to 600 characters).', 600],
    'changelog' => ["What's new", "Send what's new, one item per line (up to 12). Shown in the dialog.", 2000],
    'image_url' => ['Picture', 'Send a picture (as a photo), or a https:// link to one.', 400],
    'video_url' => ['Video', 'Send a video for the dialog (up to 20 MB), or a https:// link to an .mp4.', 400],
    'button_text' => ['Button text', 'Send the button text, e.g. Update or Try it.', 40],
    'dismiss_text' => ['Dismiss text', 'Send the dismiss button text, e.g. Later.', 40],
    'tap_arg' => ['Link', '', 400],
    'version_n' => ['Version', '', 6],
    'test_token' => ['Test phone', "Send the FCM registration token of your test phone. Halcyon doesn't show it: take it from a debug build's log (FirebaseMessaging.getInstance().token) or Firebase console → Messaging → Send test message.", 400],
];

const PUSH_DISPLAY = ['both' => '🔔 + 🪟 Notification and dialog', 'notification' => '🔔 Notification only', 'dialog' => '🪟 In-app dialog only'];
const PUSH_EXPIRY = [0, 1, 3, 7, 30];

/** A fresh notification draft for the bot's composer. */
function push_draft_new(): array
{
    return ['title' => '', 'body' => '', 'display' => 'both', 'image_url' => '', 'video_url' => '', 'button_text' => '', 'dismiss_text' => '',
        'tap' => 'play', 'tap_arg' => '', 'changelog' => [], 'versions' => 'all', 'version_n' => '', 'wifi_only' => false, 'expires' => 0,
        'campaign' => 'u' . date('ymdHi')];
}

/** The FCM data for a draft: the same fields and rules as admin.php → Notifications. Returns [data, versions label]. */
function push_data(array $d): array
{
    $tap = PUSH_TAP_TARGETS[$d['tap']] ?? PUSH_TAP_TARGETS['play'];
    $url = $d['tap'] === 'url' ? (string) $d['tap_arg'] : ($d['tap'] === 'prime_feature' ? $tap[1] . rawurlencode((string) $d['tap_arg']) : (string) $tap[1]);
    $n = (int) $d['version_n'];
    [$min, $max] = match ($d['versions']) { 'older' => ['', (string) ($n - 1)], 'only' => [(string) $n, (string) $n], 'newer' => [(string) $n, ''], default => ['', ''] };
    if ($tap[2] && ($min === '' || (int) $min < $tap[2])) $min = (string) $tap[2];
    $data = [
        'type' => 'update', 'update_id' => (string) $d['campaign'], 'display' => (string) $d['display'],
        'title' => (string) $d['title'], 'body' => (string) $d['body'],
        'image_url' => (string) $d['image_url'], 'video_url' => (string) $d['video_url'],
        'button_text' => (string) $d['button_text'], 'button_url' => $url, 'dismiss_text' => (string) $d['dismiss_text'],
        'min_version' => $min, 'max_version' => $max,
        'expires_at' => $d['expires'] ? (string) (time() + (int) $d['expires'] * 86400) : '',
        'changelog' => $d['changelog'] ? json_encode(array_values($d['changelog']), JSON_UNESCAPED_UNICODE) : '',
        'wifi_only' => $d['wifi_only'] ? 'true' : '',
    ];
    return [$data, trim(($min !== '' ? "$min+" : '') . ($max !== '' ? " ≤$max" : '')) ?: 'all'];
}

/** Public base of the API (https://api.example/), from public_base (…/files). */
function api_base(): string
{
    return rtrim(preg_replace('#/files/?$#', '', (string) cfg('public_base')), '/') . '/';
}

/* ---------- Notification media library and scheduled sends ---------- */

/** media/: pictures and videos for notifications, public at api_base()/media/. */
function dir_media(): string { return __DIR__ . '/media'; }

const MEDIA_EXTS = ['jpg', 'png', 'webp', 'mp4'];

/** The kind of a media file from its first bytes (never its name), or null. */
function sniff_media(string $head): ?string
{
    // MP4 and its kin share 'ftyp'; HEIC / AVIF pictures do too, and phones can't play those.
    if (strlen($head) >= 12 && substr($head, 4, 4) === 'ftyp') return preg_match('/^(hei|hev|mif|msf|avi)/', substr($head, 8, 4)) ? null : 'mp4';
    return sniff_image($head);
}

/** Every file in media/, newest first: [name => [bytes, mtime, label, kind]] (kind: image | video). */
function media_list(): array
{
    $labels = data_read('media.json');
    $out = [];
    foreach (glob(dir_media() . '/*') ?: [] as $f) {
        $n = basename($f);
        if (!is_file($f) || !preg_match('/^[a-z0-9_-]+\.(' . implode('|', MEDIA_EXTS) . ')$/', $n)) continue;
        $out[$n] = [(int) filesize($f), (int) filemtime($f), (string) ($labels[$n] ?? $n), substr($n, -4) === '.mp4' ? 'video' : 'image'];
    }
    uasort($out, fn($a, $b) => $b[1] <=> $a[1]);
    return $out;
}

/**
 * Keeps an uploaded picture (JPEG, PNG, WebP up to 8 MB) or video (MP4 up to 40 MB) in
 * media/, named by its contents so the same file twice is kept once. Returns [name, error].
 */
function media_save(string $tmp, string $origName): array
{
    $head = (string) @file_get_contents($tmp, false, null, 0, 16);
    $kind = sniff_media($head);
    if ($kind === null) return [null, "$origName: only JPEG, PNG, WebP pictures and MP4 videos"];
    $size = (int) @filesize($tmp);
    if ($size > ($kind === 'mp4' ? 40 : 8) * 1024 * 1024) return [null, "$origName is too large (" . ($kind === 'mp4' ? '40' : '8') . ' MB at most)'];
    if ($kind !== 'mp4') {
        $dims = @getimagesize($tmp);
        if (!$dims || $dims[0] > 8000 || $dims[1] > 8000) return [null, "$origName isn't a readable picture"];
    }
    if (!is_dir(dir_media())) @mkdir(dir_media(), 0755, true);
    $name = substr((string) sha1_file($tmp), 0, 16) . ".$kind";
    if (!is_file(dir_media() . "/$name") && !@move_uploaded_file($tmp, dir_media() . "/$name") && !@copy($tmp, dir_media() . "/$name")) {
        return [null, "Couldn't save $origName"];
    }
    @chmod(dir_media() . "/$name", 0644);
    $labels = data_read('media.json');
    $labels[$name] = mb_substr(clean_text($origName, 80), 0, 80) ?: $name;
    data_write('media.json', $labels);
    return [$name, null];
}

function media_delete(string $name): bool
{
    if (!preg_match('/^[a-z0-9_-]+\.(' . implode('|', MEDIA_EXTS) . ')$/', $name) || !is_file(dir_media() . "/$name")) return false;
    $labels = data_read('media.json');
    unset($labels[$name]);
    data_write('media.json', $labels);
    return @unlink(dir_media() . "/$name");
}

/**
 * Sends one notification and adds it to the history. Returns Firebase's message name.
 * The history keeps what was sent (data) and how the form was filled (form), so it can show the
 * media and fill the form again; never the test device's token.
 */
function push_deliver(array $target, array $data, string $versions, array $form = []): string
{
    $name = fcm_send($target, $data);
    $log = data_read('push-log.json');
    array_unshift($log, ['at' => date('c'), 'to' => isset($target['token']) ? 'test device' : 'topic ' . $target['topic'],
        'title' => $data['title'] ?: ($data['notification_title'] ?? ''), 'body' => $data['body'] ?: ($data['notification_body'] ?? ''),
        'display' => $data['display'], 'versions' => $versions, 'id' => $name, 'data' => $data, 'form' => $form]);
    data_write('push-log.json', array_slice($log, 0, 60));
    return $name;
}

/** Notifications waiting for their time: [{id, at (unix), target, data, versions, made}], soonest first. */
function push_scheduled(): array
{
    $q = data_read('push-scheduled.json');
    usort($q, fn($a, $b) => (int) $a['at'] <=> (int) $b['at']);
    return $q;
}

function push_schedule_add(array $target, array $data, string $versions, int $at, array $form = []): void
{
    $q = data_read('push-scheduled.json');
    $q[] = ['id' => bin2hex(random_bytes(6)), 'at' => $at, 'target' => $target, 'data' => $data, 'versions' => $versions, 'made' => time(), 'form' => $form];
    data_write('push-scheduled.json', array_values($q));
}

/** Takes one scheduled notification off the list (to cancel it, or to send it now). Returns it or null. */
function push_schedule_take(string $id): ?array
{
    $fh = @fopen(dir_data() . '/push-scheduled.lock', 'c');
    if ($fh) flock($fh, LOCK_EX);
    $q = data_read('push-scheduled.json');
    $hit = null;
    foreach ($q as $i => $it) if (($it['id'] ?? '') === $id) { $hit = $it; unset($q[$i]); }
    if ($hit) data_write('push-scheduled.json', array_values($q));
    if ($fh) { flock($fh, LOCK_UN); fclose($fh); }
    return $hit;
}

/**
 * Sends every scheduled notification whose time has come. Run by cron.php (a cPanel cron job),
 * and on the way out of list.php and admin.php so they still go out without one. A lock keeps
 * two runs from sending the same one twice; a failed send is logged and dropped.
 */
function push_run_due(): int
{
    $q = data_read('push-scheduled.json');
    if (!$q || min(array_map(fn($it) => (int) $it['at'], $q)) > time()) return 0;
    $fh = @fopen(dir_data() . '/push-scheduled.lock', 'c');
    if (!$fh || !flock($fh, LOCK_EX | LOCK_NB)) { if ($fh) fclose($fh); return 0; }
    $q = data_read('push-scheduled.json');
    $due = array_values(array_filter($q, fn($it) => (int) $it['at'] <= time()));
    data_write('push-scheduled.json', array_values(array_filter($q, fn($it) => (int) $it['at'] > time())));
    flock($fh, LOCK_UN);
    fclose($fh);
    $sent = 0;
    foreach ($due as $it) {
        try { push_deliver((array) $it['target'], (array) $it['data'], (string) ($it['versions'] ?? 'all'), (array) ($it['form'] ?? [])); $sent++; }
        catch (Throwable $e) {
            $log = data_read('push-log.json');
            array_unshift($log, ['at' => date('c'), 'to' => 'scheduled · not sent: ' . mb_substr($e->getMessage(), 0, 120), 'title' => (string) ($it['data']['title'] ?? ''),
                'body' => (string) ($it['data']['body'] ?? ''), 'display' => (string) ($it['data']['display'] ?? ''), 'versions' => (string) ($it['versions'] ?? ''), 'id' => '',
                'data' => (array) $it['data'], 'form' => (array) ($it['form'] ?? [])]);
            data_write('push-log.json', array_slice($log, 0, 60));
        }
    }
    return $sent;
}

/** push_run_due() after the reply has gone, so nobody waits for Firebase. */
function push_run_due_later(): void
{
    register_shutdown_function(function () {
        $q = data_read('push-scheduled.json');
        if (!$q || min(array_map(fn($it) => (int) $it['at'], $q)) > time()) return;
        if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
        elseif (function_exists('litespeed_finish_request')) litespeed_finish_request();
        @set_time_limit(120);
        push_run_due();
    });
}

/** Save a photo / video an admin sent the bot into media/, so phones can load it. Returns its public URL or ''. */
function tg_download_media(string $fileId, string $ext): string
{
    $t = tg_settings();
    $f = tg_api('getFile', ['file_id' => $fileId]);
    $path = (string) ($f['result']['file_path'] ?? '');
    if ($path === '') { tg_log('getFile: ' . (string) ($f['description'] ?? 'no path') . ' (bots can fetch files up to 20 MB)'); return ''; }
    [$code, $bytes] = http_get("https://api.telegram.org/file/bot{$t['token']}/$path", 120);
    if ($code !== 200 || $bytes === '') { tg_log("Media download answered $code"); return ''; }
    $dir = __DIR__ . '/media';
    if (!is_dir($dir)) @mkdir($dir, 0755, true);
    $name = substr(sha1($bytes), 0, 16) . ".$ext";
    if (@file_put_contents("$dir/$name", $bytes) === false) { tg_log("Can't write media/$name"); return ''; }
    return api_base() . "media/$name";
}

const TG_COMMANDS = [
    ['command' => 'pending', 'description' => 'Setups waiting, with Approve / Reject'],
    ['command' => 'live', 'description' => 'Latest live setups, with Take down'],
    ['command' => 'stats', 'description' => 'Counts, theme, versions'],
    ['command' => 'theme', 'description' => 'Pick the site festive theme'],
    ['command' => 'push', 'description' => 'Compose a notification for Halcyon (all options)'],
    ['command' => 'banner', 'description' => 'Docs banner text (or: /banner off)'],
    ['command' => 'update', 'description' => 'Pull the latest from GitHub: /update api or /update site'],
    ['command' => 'id', 'description' => 'Your Telegram user id'],
    ['command' => 'help', 'description' => 'What the bot can do'],
];
