<?php
/*
 * GET /s/<file> or /s/<title>-<hash>  (share.php?f=…) → a share link for one setup.
 * The site's short address (orionlauncher.space/s/<title>-<hash>) sends link-preview bots here.
 *
 * Chat apps and social sites read this page's preview tags (title, description and a poster
 * made from the setup's wallpaper), so a shared link shows a proper card. People who open it
 * go straight on to the setup on the site.
 */
declare(strict_types=1);
require __DIR__ . '/lib.php';

function h(string $s): string { return htmlspecialchars($s, ENT_QUOTES, 'UTF-8'); }

$name = (string) ($_GET['f'] ?? '');
if (!preg_match(NAME_RE, $name)) $name = setup_by_ref($name) ?? '';
$site = (string) cfg('site_url');
$path = dir_files() . "/$name";

// /d/<title>-<hash>.orion|.odock: the file behind a setup's site address, for the Halcyon app, which
// downloads every orionlauncher.space/setups/<slug> from /downloads/setups/<slug>/<slug>.orion
// (or .hdock for ?look=1); the site sends those here. The app reads which kind it got from inside.
$dl = (string) ($_GET['dl'] ?? '');
if ($dl !== '') {
    $file = null;
    if (preg_match(NAME_RE, $name) && is_file($path)) {
        $file = $name;
        if ($dl === 'odock' && substr($name, -6) === '.orion') $file = is_file(dir_files() . '/' . look_name($name)) ? look_name($name) : null;
    }
    if ($file === null) { http_response_code(404); exit; }
    header('Cache-Control: public, max-age=300');
    header('Location: ' . rtrim((string) cfg('public_base'), '/') . '/' . rawurlencode($file), true, 302);
    exit;
}
if (!preg_match(NAME_RE, $name) || !is_file($path)) {
    header('Location: ' . $site, true, 302);
    exit;
}

$meta = setup_meta($path) + ['title' => '', 'author' => '', 'description' => '', 'facts' => [], 'kind' => 'orion'];
$base = rtrim((string) cfg('public_base'), '/');
$poster = make_poster(dir_files(), $name);
// The poster's time in its address: a redrawn poster is a new picture to chat apps, which keep
// the one they fetched for an address for good.
$image = $poster ? "$base/" . rawurlencode($poster) . '?v=' . (int) @filemtime(dir_files() . "/$poster") : null;
$isLook = ($meta['kind'] ?? 'orion') === 'odock';
$plain = $meta['title'] !== '' ? $meta['title'] : ucwords(str_replace('-', ' ', explode('--', $name)[0]));
$title = $plain
    . ($meta['author'] !== '' ? ' by @' . $meta['author'] : '')
    . ($isLook ? ' · Halcyon look' : ' · Halcyon setup');
// The preview's text sells Halcyon: one line, picked by the setup so each keeps its own.
$pitches = $isLook ? [
    'Give your phone the look of %s in one tap with Halcyon Launcher, made for beautiful Android home screens.',
    'Like %s? Get this look on your phone in seconds with Halcyon Launcher for Android.',
    'Make your home screen look like %s. One tap in Halcyon Launcher and it’s yours.',
    'The %s look, ready for your phone. Apply it in Halcyon Launcher and keep your own apps.',
    'Your apps, the %s style. Halcyon Launcher puts this look on your Android phone in one tap.',
    'Bored of your home screen? Try %s, one tap in Halcyon Launcher.',
    'Wallpaper, icons, clock and colours of %s, on your phone in one tap with Halcyon Launcher.',
    'Restyle your phone with %s. Halcyon Launcher applies the whole look in seconds.',
] : [
    'Get %s on your phone in one tap with Halcyon Launcher, made for beautiful Android home screens.',
    'Want your phone to look like this? Open %s in Halcyon Launcher and it’s yours in seconds, wallpaper, icons and all.',
    'Love %s? Halcyon Launcher sets up this home screen on your Android phone in one tap.',
    'This is %s, a home screen made with Halcyon Launcher. Make it yours in one tap.',
    'Your phone could look like %s by tonight. One tap in Halcyon Launcher sets it all up.',
    'Skip hours of tweaking: Halcyon Launcher sets up %s on your phone in one tap.',
    'Clock, icons, drawer and wallpaper of %s, on your Android phone in seconds with Halcyon Launcher.',
    'Tired of the same old home screen? Get %s with Halcyon Launcher, the launcher for setups like this.',
    'Built with Halcyon Launcher: %s. Tap to put this exact setup on your phone.',
    'From this screenshot to your phone in one tap: get %s with Halcyon Launcher.',
];
$desc = sprintf($pitches[crc32($name) % count($pitches)], $plain);
// People go on to the setup's short address on the site; previews name that address too.
$target = setup_link($name);
$self = $target;
// Served by the site's setup-card.php, this page is already at that address: sending the bot on
// to it would loop (Telegram follows the refresh and then shows no preview at all).
$atTarget = strcasecmp((string) ($_SERVER['HTTP_HOST'] ?? ''), (string) parse_url($target, PHP_URL_HOST)) === 0;

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: public, max-age=3600');
header('X-Content-Type-Options: nosniff');
header("Content-Security-Policy: default-src 'none'; img-src https:; style-src 'unsafe-inline'");
header('Referrer-Policy: no-referrer');
?>
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title><?= h($title) ?></title>
<meta name="description" content="<?= h($desc) ?>">
<meta name="robots" content="noindex, follow">
<link rel="canonical" href="<?= h($target) ?>">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Halcyon Launcher">
<meta property="og:title" content="<?= h($title) ?>">
<meta property="og:description" content="<?= h($desc) ?>">
<meta property="og:url" content="<?= h($self) ?>">
<?php if ($image): ?>
<meta property="og:image" content="<?= h($image) ?>">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="<?= h($title) ?>">
<meta name="twitter:image" content="<?= h($image) ?>">
<?php endif; ?>
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="<?= h($title) ?>">
<meta name="twitter:description" content="<?= h($desc) ?>">
<?php if (!$atTarget): ?>
<meta http-equiv="refresh" content="0; url=<?= h($target) ?>">
<?php endif; ?>
<style>body{font:16px system-ui,sans-serif;background:#0b0b0c;color:#f2efe8;display:grid;place-items:center;min-height:100vh;margin:0}a{color:#f56a36}</style>
</head>
<body>
<p><a href="<?= h($target) ?>">Open <?= h($title) ?> →</a></p>
</body>
</html>
