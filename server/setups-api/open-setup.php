<?php
/*
 * Android: a setup's address (/setups/<id>-<name>, or the older /s/<title>-<hash>) opens it in
 * Halcyon, and Halcyon's Play Store page when it isn't installed. The site's .htaccess sends Android
 * browsers to the small open-setup.php the API writes into the site's folder (write_site_card),
 * which runs this one. An intent naming Halcyon's package does both in Chrome, Samsung Internet,
 * Firefox and the in-app browsers of Telegram and WhatsApp, which don't hand links to apps.
 */
declare(strict_types=1);

const PACKAGE = 'com.gxdevs.orion';
const PLAY = 'https://play.google.com/store/apps/details?id=' . PACKAGE;

$p = strtolower((string) ($_GET['p'] ?? ''));
header('Cache-Control: no-store');
if (!preg_match('#^(setups|s)/[a-z0-9-]{1,80}$#', $p)) {
    header('Location: https://orionlauncher.space/setups/', true, 302);
    exit;
}
// Every version of the app opens orionlauncher.space/setups/<ref>: it downloads
// /downloads/setups/<ref>/…, which the site sends on to the setup's file (older refs too).
$ref = substr($p, strpos($p, '/') + 1);
// ?look=1 asks the app for just the setup's look.
$look = !empty($_GET['look']) ? '?look=1' : '';
// Without Halcyon, Google Play. The install referrer carries the setup (orion_setup, orion_look):
// Halcyon reads it after that install and opens the setup, so it isn't lost on the way through Play.
// The utm tags let Play Console count the installs setup links bring.
$utm = ['utm_source' => 'orionlauncher.space', 'utm_medium' => 'setup_link', 'utm_campaign' => 'setup',
    'utm_content' => substr($ref, 0, 60)];
$referrer = $utm + ['orion_setup' => $ref] + ($look !== '' ? ['orion_look' => '1'] : []);
$play = PLAY . '&' . http_build_query($utm) . '&referrer=' . rawurlencode(http_build_query($referrer));
header('Location: intent://orionlauncher.space/setups/' . $ref . $look
    . '#Intent;scheme=https;package=' . PACKAGE
    . ';S.browser_fallback_url=' . rawurlencode($play) . ';end', true, 302);
