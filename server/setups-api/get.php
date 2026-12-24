<?php
/*
 * orionlauncher.space/get: the one link to share for Halcyon.
 *   Android  → Halcyon's Play Store page (it shows "Open" when Halcyon is already installed;
 *              Halcyon 2.5.6+ opens the link itself through its verified App Link, so this
 *              only runs when Halcyon isn't installed or the link was opened inside a browser).
 *   Others   → the website's home page (PC, Mac, iPhone, iPad).
 * Kept in the API because the site's updater copies no PHP: the API writes a small get.php into
 * the site's folder that runs this one (write_site_card), and the site's .htaccess sends /get there.
 * Link-preview bots get /get/index.html, which has the same redirect in a few lines of script.
 *
 * ?ref=<word> names where the link was shared (reddit, x, yt…) and becomes the Play install's
 * utm_source, so Play Console's acquisition report and the Install Referrer can count it.
 * ?web shows the website on Android too.
 */
declare(strict_types=1);

const PACKAGE = 'com.gxdevs.orion';

$ref = strtolower((string) ($_GET['ref'] ?? ''));
if (!preg_match('/^[a-z0-9_-]{1,40}$/', $ref)) $ref = 'orionlauncher.space';
$ua = (string) ($_SERVER['HTTP_USER_AGENT'] ?? '');
$android = stripos($ua, 'Android') !== false
    && !preg_match('/bot|crawler|spider|preview|Lighthouse/i', $ua)
    && !isset($_GET['web']);

header('Cache-Control: no-store');
header('Vary: User-Agent');
header('X-Robots-Tag: noindex');
if ($android) {
    $utm = ['utm_source' => $ref, 'utm_medium' => 'link', 'utm_campaign' => 'get'];
    header('Location: https://play.google.com/store/apps/details?id=' . PACKAGE
        . '&' . http_build_query($utm)
        . '&referrer=' . rawurlencode(http_build_query($utm)), true, 302);
} else {
    header('Location: https://orionlauncher.space/', true, 302);
}
