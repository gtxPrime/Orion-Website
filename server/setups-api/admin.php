<?php
/*
 * admin.php → Halcyon's control room: review setups, send push notifications to the app, edit the
 * docs, pick the site theme, pull updates from GitHub, change the password.
 * Sign in with the password whose hash is in config.php (or the one changed here, data/auth.json).
 */
declare(strict_types=1);
require __DIR__ . '/lib.php';

session_set_cookie_params(['httponly' => true, 'secure' => !empty($_SERVER['HTTPS']), 'samesite' => 'Strict']);
session_start();
header('X-Frame-Options: DENY');
header('Cache-Control: no-store');
header("Content-Security-Policy: default-src 'self'; img-src 'self' data: blob: https:; style-src 'unsafe-inline'; script-src 'self' 'unsafe-inline'; font-src 'self'");

function h(string $s): string { return htmlspecialchars($s, ENT_QUOTES, 'UTF-8'); }

/** A sent or scheduled notification's picture and video, small, each opening full size. */
function push_media_cell(array $d): string
{
    $out = '';
    $img = (string) ($d['image_url'] ?? ''); $vid = (string) ($d['video_url'] ?? '');
    if (preg_match('#^https?://#', $img)) $out .= '<a href="' . h($img) . '" target="_blank" rel="noopener" title="Picture"><img class="pm" src="' . h($img) . '" alt="" loading="lazy" onerror="this.outerHTML=\'<span class=&quot;pm gone&quot;>FILE GONE</span>\'"></a>';
    if (preg_match('#^https?://#', $vid)) $out .= '<a href="' . h($vid) . '" target="_blank" rel="noopener" title="Video"><video class="pm" src="' . h($vid) . '#t=0.5" muted playsinline preload="metadata" onerror="this.outerHTML=\'<span class=&quot;pm gone&quot;>FILE GONE</span>\'"></video></a>';
    return $out !== '' ? '<span class="pms">' . $out . '</span>' : '<small style="color:var(--mute)">—</small>';
}

/** What Reuse puts back in the form: the fields sent and the form's own choices. */
function push_reuse_json(array $it): string
{
    $d = (array) ($it['data'] ?? []);
    if (!$d) $d = ['title' => (string) ($it['title'] ?? ''), 'body' => (string) ($it['body'] ?? ''), 'display' => (string) ($it['display'] ?? '')];
    return (string) json_encode(['data' => $d, 'form' => (array) ($it['form'] ?? [])], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
}

/** Halcyon's mark: the ring with a star on its orbit. */
function orion_mark(string $cls = 'mark'): string
{
    return '<svg class="' . $cls . '" viewBox="0 0 32 32" aria-hidden="true"><defs><radialGradient id="om" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#F56A36" stop-opacity=".45"/><stop offset="1" stop-color="#F56A36" stop-opacity="0"/></radialGradient></defs>'
        . '<circle cx="16" cy="16" r="15" fill="url(#om)"/><circle cx="16" cy="16" r="9.5" fill="none" stroke="#F56A36" stroke-width="3.2"/><circle cx="26" cy="7" r="2.4" fill="#F2EFE8"/></svg>';
}

/** Line icons for the sidebar and tiles (24px grid, stroke = currentColor). */
function icon(string $name): string
{
    $p = [
        'home' => '<path d="M4 11l8-6 8 6v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
        'setups' => '<rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M10 18.5h4"/><path d="M9 7h2M13 7h2M9 10.5h2M13 10.5h2"/>',
        'push' => '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
        'docs' => '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 15.5h6"/>',
        'site' => '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.8 3 2.8 15 0 18M12 3c-2.8 3-2.8 15 0 18"/>',
        'account' => '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1.4-3.6 4.2-5.4 7.5-5.4s6.1 1.8 7.5 5.4"/>',
        'live' => '<path d="M4 12l5 5L20 6"/>',
        'docsedit' => '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
        'out' => '<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10"/>',
        'ext' => '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
    ][$name] ?? '';
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' . $p . '</svg>';
}

/** The header art: Halcyon's ring with orbits, stars and a phone, glowing in the site's orange. */
function hero_art(): string
{
    $stars = '';
    foreach ([[40, 60, 1.6], [300, 40, 1.2], [270, 300, 1.8], [60, 280, 1.1], [200, 20, 1], [320, 190, 1.4], [20, 170, 1.2]] as [$x, $y, $r]) $stars .= "<circle cx=\"$x\" cy=\"$y\" r=\"$r\" fill=\"#F2EFE8\" opacity=\".7\"/>";
    return '<svg class="art" viewBox="0 0 340 340" aria-hidden="true"><defs>'
        . '<radialGradient id="hg" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#F56A36" stop-opacity=".55"/><stop offset=".6" stop-color="#F56A36" stop-opacity=".08"/><stop offset="1" stop-color="#F56A36" stop-opacity="0"/></radialGradient>'
        . '<linearGradient id="hp" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4a4c52"/><stop offset=".5" stop-color="#121214"/><stop offset="1" stop-color="#3a3c42"/></linearGradient>'
        . '<linearGradient id="hs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F56A36"/><stop offset="1" stop-color="#3b1a2a"/></linearGradient></defs>'
        . '<circle cx="170" cy="170" r="165" fill="url(#hg)"/>' . $stars
        . '<g class="spin" fill="none" stroke="#F2EFE8" stroke-opacity=".16"><ellipse cx="170" cy="170" rx="150" ry="62" transform="rotate(-22 170 170)"/><ellipse cx="170" cy="170" rx="118" ry="118" stroke-dasharray="2 7"/><circle cx="309" cy="114" r="5" fill="#F56A36" stroke="none"/></g>'
        . '<rect x="122" y="72" width="96" height="196" rx="20" fill="url(#hp)"/><rect x="128" y="78" width="84" height="184" rx="15" fill="url(#hs)"/>'
        . '<circle cx="170" cy="86" r="2.6" fill="#000"/><text x="170" y="138" text-anchor="middle" font-family="Bricolage Grotesque, sans-serif" font-weight="800" font-size="34" fill="#F2EFE8" opacity=".92">9:41</text>'
        . '<g fill="#F2EFE8" opacity=".85"><rect x="138" y="196" width="14" height="14" rx="4.5"/><rect x="163" y="196" width="14" height="14" rx="4.5"/><rect x="188" y="196" width="14" height="14" rx="4.5"/><rect x="138" y="222" width="14" height="14" rx="4.5"/><rect x="163" y="222" width="14" height="14" rx="4.5"/><rect x="188" y="222" width="14" height="14" rx="4.5"/></g>'
        . '<circle cx="170" cy="170" r="56" fill="none" stroke="#F56A36" stroke-width="7" opacity=".9"/></svg>';
}

/** A page head like the site's: an orange-dot kicker, a huge two-line headline (second line orange), a lead. */
function hero(string $kicker, string $line1, string $line2, string $sub): string
{
    return '<header class="hero"><span class="kick"><i></i>HALCYON ADMIN · ' . $kicker . '</span><h1>' . $line1 . '<br><em>' . $line2 . '</em></h1><p>' . $sub . '</p></header>';
}


if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16));
$csrf = $_SESSION['csrf'];
// The renderer's version: in its script address, so a browser never keeps an old one, and to
// redraw kept home and drawer pictures made by an older renderer.
$renderVer = (int) @filemtime(__DIR__ . '/render/admin-render.js');
$shotsFresh = function (string $dir, string $name) use ($renderVer): bool {
    $shots = shots_for($dir, $name);
    if (count($shots) < 2) return false;
    foreach ($shots as $f) if ((int) @filemtime("$dir/$f") < $renderVer) return false;
    return true;
};
$authed = !empty($_SESSION['admin']);
$msg = '';
$dryRun = '';
$madeHash = '';
$tabs = ['home' => 'Dashboard', 'setups' => 'Setups', 'push' => 'Notifications', 'docs' => 'Docs', 'site' => 'Site', 'account' => 'Account'];
$tab = isset($tabs[$_GET['tab'] ?? '']) ? (string) $_GET['tab'] : 'home';

// A session ends after 2 hours without use.
if ($authed && (time() - (int) ($_SESSION['seen'] ?? 0)) > 7200) {
    $_SESSION['admin'] = false;
    $authed = false;
}
if ($authed) $_SESSION['seen'] = time();

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    if (!hash_equals($csrf, (string) ($_POST['csrf'] ?? ''))) { http_response_code(400); exit('Bad form'); }
    $act = (string) ($_POST['act'] ?? '');
    if ($act === 'makehash') {
        // First run only (no password set yet): the hash line for config.php. A POST, so the
        // password never lands in the server's access log the way a ?query would.
        if (admin_hash() === '') {
            $pw = (string) ($_POST['pw'] ?? '');
            if (strlen($pw) >= 12) $madeHash = password_hash($pw, PASSWORD_DEFAULT);
            else $msg = 'Use at least 12 characters.';
        }
    } elseif ($act === 'login') {
        if (!rate_ok('login', 8, 900)) { $msg = 'Too many tries. Wait 15 minutes.'; }
        elseif (admin_hash() !== '' && password_verify((string) ($_POST['pw'] ?? ''), admin_hash())) {
            session_regenerate_id(true);
            $_SESSION['admin'] = true;
            $_SESSION['seen'] = time();
            $authed = true;
        } else { $msg = 'Wrong password.'; }
    } elseif ($authed && ($act === 'update_api' || $act === 'update_site')) {
        $msg = run_update($act === 'update_api' ? 'api' : 'site');
        $tab = 'site';
    } elseif ($authed && $act === 'site_theme') {
        $tab = 'site';
        $fest = (string) ($_POST['festival'] ?? 'auto');
        if (!array_key_exists($fest, SITE_FESTIVALS)) { $msg = 'Unknown theme.'; }
        elseif (save_site_settings(['festival' => $fest] + site_settings())) { $msg = 'Site theme: ' . SITE_FESTIVALS[$fest] . '. Visitors see it within a few minutes.'; }
        else { $msg = 'Could not save data/site.json (is data/ writable?).'; }
    } elseif ($authed && $act === 'app_season') {
        $tab = 'site';
        $season = (string) ($_POST['app_season'] ?? 'off');
        if (!array_key_exists($season, APP_SEASONS)) { $msg = 'Unknown seasonal theme.'; }
        elseif (save_site_settings(['app_season' => $season] + site_settings())) {
            $msg = 'Halcyon app seasonal effects: ' . APP_SEASONS[$season] . '.';
            // A silent data push so phones switch at once (versions without seasonal effects ignore it).
            if (fcm_key()) {
                try { fcm_send(['topic' => 'updates'], ['type' => 'season', 'app_season' => $season]); $msg .= ' Sent to phones now.'; }
                catch (Throwable $e) { $msg .= ' The push failed (' . $e->getMessage() . '); phones still get it the next time Settings opens.'; }
            } else { $msg .= ' No Firebase key, so phones get it the next time Settings opens.'; }
        }
        else { $msg = 'Could not save data/site.json (is data/ writable?).'; }
    } elseif ($authed && $act === 'push_key') {
        $raw = is_uploaded_file($_FILES['key']['tmp_name'] ?? '') ? (string) file_get_contents($_FILES['key']['tmp_name']) : (string) ($_POST['key_text'] ?? '');
        $k = json_decode($raw, true);
        if (!is_array($k) || ($k['type'] ?? '') !== 'service_account' || empty($k['private_key']) || empty($k['client_email']) || empty($k['project_id'])) {
            $msg = 'That is not a Firebase service-account key (Project settings → Service accounts → Generate new private key).';
        } elseif (!openssl_pkey_get_private((string) $k['private_key'])) {
            $msg = 'The key inside that file could not be read.';
        } else {
            data_write('fcm-key.json', ['type' => 'service_account', 'project_id' => $k['project_id'], 'client_email' => $k['client_email'], 'private_key' => $k['private_key']]);
            @unlink(dir_data() . '/fcm-token.json');
            $msg = 'Firebase key saved for project ' . $k['project_id'] . '.';
        }
        $tab = 'push';
    } elseif ($authed && $act === 'push_key_remove') {
        @unlink(dir_data() . '/fcm-key.json');
        @unlink(dir_data() . '/fcm-token.json');
        $msg = 'Firebase key removed.';
        $tab = 'push';
    } elseif ($authed && $act === 'push_send') {
        $tab = 'push';
        $p = fn(string $k, int $max = 500) => trim(mb_substr((string) ($_POST[$k] ?? ''), 0, $max));
        $test = $p('send_to') === 'token';
        if (!rate_ok('push', $test ? 60 : 12, 3600)) { $msg = 'Too many sends this hour. Wait a bit.'; }
        else {
            $tapKey = $p('tap', 40);
            $tap = PUSH_TAP_TARGETS[$tapKey] ?? PUSH_TAP_TARGETS['play'];
            $buttonUrl = $tapKey === 'url' ? $p('tap_url', 400) : ($tapKey === 'prime_feature' ? $tap[1] . rawurlencode($p('prime_feature', 60)) : (string) $tap[1]);
            $min = $p('min_version', 6); $max = $p('max_version', 6);
            switch ($p('versions', 10)) {
                case 'older': $min = ''; $max = (string) ((int) $p('version_n', 6) - 1); break;
                case 'only': $min = $max = (string) (int) $p('version_n', 6); break;
                case 'newer': $min = (string) (int) $p('version_n', 6); $max = ''; break;
                default: $min = $max = '';
            }
            // A tap target older apps don't know: send it only to versions that do.
            if ($tap[2] && ($min === '' || (int) $min < $tap[2])) $min = (string) $tap[2];
            $changelog = array_values(array_filter(array_map('trim', preg_split('/\R/', $p('changelog', 2000)))));
            $data = [
                'type' => 'update', 'update_id' => preg_replace('/[^A-Za-z0-9_.-]/', '', $p('campaign', 40)) ?: 'u' . time(), 'display' => $p('display', 20) ?: 'both',
                'title' => $p('title', 120), 'body' => $p('body', 600),
                'notification_title' => $p('notification_title', 120), 'notification_body' => $p('notification_body', 300),
                'image_url' => $p('image_url', 400), 'video_url' => $p('video_url', 400),
                'button_text' => $p('button_text', 40), 'button_url' => $buttonUrl, 'dismiss_text' => $p('dismiss_text', 40),
                'min_version' => $min, 'max_version' => $max,
                'expires_at' => $p('expires', 30) ? (string) strtotime($p('expires', 30)) : '',
                'changelog' => $changelog ? json_encode($changelog, JSON_UNESCAPED_UNICODE) : '',
                'wifi_only' => !empty($_POST['wifi_only']) ? 'true' : '',
            ];
            if ($data['title'] === '' && $data['notification_title'] === '') { $msg = 'Give it a title.'; }
            elseif (!empty($_POST['dry'])) {
                $target = $test ? ['token' => '…'] : ['topic' => $p('topic', 60) ?: 'updates'];
                $dryRun = json_encode(['message' => $target + ['data' => array_filter($data, fn($v) => $v !== ''), 'android' => ['priority' => 'high', 'ttl' => '604800s']]], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
                $msg = 'Nothing sent: this is the exact request Firebase would get.';
            } else {
                try {
                    $target = $test ? ['token' => $p('token', 400)] : ['topic' => $p('topic', 60) ?: 'updates'];
                    if ($test && $target['token'] === '') throw new RuntimeException('Paste the test device token.');
                    $versionsLabel = trim(($min !== '' ? "$min+" : '') . ($max !== '' ? " ≤$max" : '')) ?: 'all';
                    // How the form was filled, for Reuse in the history (the token is never kept).
                    $form = ['tap' => $tapKey, 'tap_url' => $p('tap_url', 400), 'prime_feature' => $p('prime_feature', 60), 'versions' => $p('versions', 10),
                        'version_n' => $p('version_n', 6), 'topic' => $p('topic', 60), 'send_to' => $test ? 'token' : 'topic', 'expires' => $p('expires', 30)];
                    // Later: the browser sends the chosen local time as a unix time (send_at_ts).
                    $at = $p('when', 10) === 'later' ? ((int) $p('send_at_ts', 12) ?: (int) strtotime($p('send_at', 30))) : 0;
                    if ($p('when', 10) === 'later') {
                        if ($at < time() + 60) throw new RuntimeException('Pick a time at least a minute from now.');
                        if ($at > time() + 90 * 86400) throw new RuntimeException('Pick a time within 90 days.');
                        push_schedule_add($target, $data, $versionsLabel, $at, $form);
                        $msg = 'Scheduled. It goes out at the time you picked (see Scheduled below).';
                    } else {
                        push_deliver($target, $data, $versionsLabel, $form);
                        $msg = ($test ? 'Test sent to the device.' : 'Sent to everyone on the topic.') . ' Phones get it within a minute or two.';
                    }
                } catch (Throwable $e) { $msg = 'Not sent: ' . $e->getMessage(); }
            }
        }
    } elseif ($authed && in_array($act, ['push_sched_cancel', 'push_sched_now'], true)) {
        $tab = 'push';
        $it = push_schedule_take((string) ($_POST['id'] ?? ''));
        if (!$it) $msg = 'That one is no longer scheduled (it may have gone out already).';
        elseif ($act === 'push_sched_cancel') $msg = 'Cancelled “' . (string) ($it['data']['title'] ?? '') . '”.';
        else {
            try { push_deliver((array) $it['target'], (array) $it['data'], (string) ($it['versions'] ?? 'all'), (array) ($it['form'] ?? [])); $msg = 'Sent now. Phones get it within a minute or two.'; }
            catch (Throwable $e) { push_schedule_add((array) $it['target'], (array) $it['data'], (string) ($it['versions'] ?? 'all'), (int) $it['at'], (array) ($it['form'] ?? [])); $msg = 'Not sent (still scheduled): ' . $e->getMessage(); }
        }
    } elseif ($authed && $act === 'media_upload') {
        $tab = 'push';
        $up = $_FILES['media'] ?? null;
        $ok = 0; $errs = [];
        if ($up && is_array($up['name'])) {
            foreach ($up['name'] as $i => $n) {
                if (($up['error'][$i] ?? 1) !== UPLOAD_ERR_OK || !is_uploaded_file((string) $up['tmp_name'][$i])) { $errs[] = "$n didn't arrive" . (in_array($up['error'][$i] ?? 0, [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true) ? ' (too large for the server)' : ''); continue; }
                [$saved, $err] = media_save((string) $up['tmp_name'][$i], (string) $n);
                if ($saved) $ok++; else $errs[] = $err;
            }
        }
        $msg = ($ok ? "Added $ok file" . ($ok > 1 ? 's' : '') . ' to the library.' : 'Nothing added.') . ($errs ? ' ' . implode('; ', $errs) . '.' : '');
    } elseif ($authed && $act === 'media_delete') {
        $tab = 'push';
        $msg = media_delete((string) ($_POST['file'] ?? '')) ? 'Deleted.' : 'That file is gone already.';
    } elseif ($authed && $act === 'docs_save') {
        $tab = 'docs';
        $notes = [];
        foreach (DOC_CHAPTER_IDS as $id => $_) {
            $t = trim(mb_substr((string) ($_POST['note'][$id] ?? ''), 0, 4000));
            if ($t !== '') $notes[$id] = $t;
        }
        $fixes = [];
        foreach (preg_split('/\R/', (string) ($_POST['fixes'] ?? '')) as $line) {
            if (strpos($line, '=>') === false) continue;
            [$f, $r] = array_map('trim', explode('=>', $line, 2));
            if ($f !== '') $fixes[] = ['find' => mb_substr($f, 0, 300), 'replace' => mb_substr($r, 0, 600)];
        }
        $tone = in_array($_POST['banner_tone'] ?? '', ['info', 'new', 'warn'], true) ? $_POST['banner_tone'] : 'info';
        $edits = [];
        foreach ((array) json_decode((string) ($_POST['edits_json'] ?? '[]'), true) as $e) {
            if (!is_array($e) || !isset(DOC_CHAPTER_IDS[$e['c'] ?? '']) || trim((string) ($e['o'] ?? '')) === '') continue;
            $edits[] = ['c' => (string) $e['c'], 'o' => mb_substr((string) $e['o'], 0, 3000), 't' => mb_substr((string) ($e['t'] ?? ''), 0, 4000)];
        }
        $ok = data_write('docs.json', ['banner' => ['text' => trim(mb_substr((string) ($_POST['banner'] ?? ''), 0, 2000)), 'tone' => $tone],
            'notes' => $notes, 'fixes' => array_slice($fixes, 0, 200), 'edits' => array_slice($edits, 0, 600), 'updated' => date('c')]);
        $msg = $ok ? 'Docs saved. The docs page shows it within a couple of minutes.' : 'Could not save data/docs.json (is data/ writable?).';
    } elseif ($authed && $act === 'telegram') {
        $tab = 'account';
        $t = tg_settings();
        $token = trim((string) ($_POST['token'] ?? '')) ?: $t['token'];
        $admins = array_values(array_unique(array_filter(array_map('intval', preg_split('/[\s,;]+/', (string) ($_POST['admins'] ?? ''))))));
        if ($token !== '' && !preg_match('/^\d+:[A-Za-z0-9_-]{30,}$/', $token)) { $msg = 'That does not look like a bot token (from @BotFather).'; }
        else {
            $secret = $t['secret'] ?: bin2hex(random_bytes(16));
            data_write('telegram.json', ['token' => $token, 'admins' => array_slice($admins, 0, 20), 'secret' => $secret]);
            if ($token === '') { $msg = 'Telegram bot turned off.'; }
            else {
                $hook = 'https://' . ($_SERVER['HTTP_HOST'] ?? '') . rtrim(dirname((string) $_SERVER['SCRIPT_NAME']), '/') . '/tg.php';
                $r = tg_api('setWebhook', ['url' => $hook, 'secret_token' => $secret, 'allowed_updates' => ['message', 'callback_query'], 'drop_pending_updates' => true]);
                tg_api('setMyCommands', ['commands' => TG_COMMANDS]);
                $msg = !empty($r['ok']) ? 'Bot connected. ' . count($admins) . ' admin(s).' : 'Saved, but Telegram said: ' . ($r['description'] ?? 'no answer');
                if (!empty($r['ok']) && !empty($_POST['test'])) {
                    foreach ($admins as $c) tg_api('sendMessage', ['chat_id' => $c, 'text' => "👋 Halcyon admin bot is connected. You'll get new setups here. Send /help for commands."]);
                    $msg .= ' Test message sent.';
                }
            }
        }
    } elseif ($authed && $act === 'password') {
        $tab = 'account';
        $new = (string) ($_POST['new'] ?? '');
        if (!password_verify((string) ($_POST['current'] ?? ''), admin_hash())) $msg = 'The current password is wrong.';
        elseif (strlen($new) < 12) $msg = 'Use at least 12 characters.';
        elseif ($new !== (string) ($_POST['again'] ?? '')) $msg = 'The two new passwords differ.';
        elseif (data_write('auth.json', ['hash' => password_hash($new, PASSWORD_DEFAULT), 'at' => date('c')])) { session_regenerate_id(true); $msg = 'Password changed.'; }
        else $msg = 'Could not save the password (is data/ writable?).';
    } elseif ($act === 'logout') {
        $_SESSION = [];
        session_destroy();
        header('Location: admin.php');
        exit;
    } elseif ($authed && $act === 'save_shots') {
        // The home and drawer the panel drew from a setup's file, kept beside it for the share
        // poster and the Telegram message when the upload came without them.
        $name = (string) ($_POST['name'] ?? '');
        $dir = !empty($_POST['pending']) ? dir_pending() : dir_files();
        $saved = [];
        if (preg_match(NAME_RE, $name) && is_file("$dir/$name")) {
            $base = preg_replace('/\.(orion|odock)$/', '', $name);
            foreach (SHOT_KINDS as $k) {
                $data = (string) ($_POST[$k] ?? '');
                if (strlen($data) > 4 * 1024 * 1024 || !preg_match('#^data:image/(webp|png|jpeg);base64,#', $data)) continue;
                $tmp = tempnam(sys_get_temp_dir(), 'shot');
                file_put_contents($tmp, (string) base64_decode(substr($data, strpos($data, ',') + 1), true));
                if (save_shot($tmp, $dir, $base, $k)) $saved[] = $k;
                @unlink($tmp);
            }
            if ($saved) @unlink("$dir/" . poster_name($name));
        }
        header('Content-Type: application/json');
        echo json_encode(['saved' => $saved]);
        exit;
    } elseif ($authed && $act === 'replace_file') {
        $tab = 'setups';
        $msg = setup_replace((string) ($_POST['name'] ?? ''), !empty($_POST['pending']), $_FILES['setup'] ?? null);
    } elseif ($authed && $act === 'edit_setup') {
        $tab = 'setups';
        $msg = setup_edit((string) ($_POST['name'] ?? ''), !empty($_POST['pending']), $_POST);
    } elseif ($authed && $act === 'clear_shots') {
        // Forget the drawn home/drawer pictures and share posters, for one setup or all of them:
        // the panel draws them again from the files on the next visit.
        $tab = 'setups';
        $one = (string) ($_POST['name'] ?? '');
        $gone = 0;
        foreach ([dir_pending(), dir_files()] as $d) {
            foreach (setup_files($d) as $n => $_) {
                if ($one !== '' && $n !== $one) continue;
                $base = preg_replace('/\.(orion|odock)$/', '', $n);
                $kill = [poster_name($n)];
                foreach (SHOT_KINDS as $k) foreach (['webp', 'jpg'] as $ext) $kill[] = "$base.$k.$ext";
                foreach ($kill as $f) if (is_file("$d/$f") && @unlink("$d/$f")) $gone++;
            }
        }
        $msg = $one !== '' ? "Cleared the pictures for $one. They are drawn again now." : "Cleared $gone cached pictures. Every setup is drawn again as it comes into view.";
    } elseif ($authed && in_array($act, ['approve', 'reject', 'remove'], true)) {
        $tab = 'setups';
        $msg = setup_decide($act, (string) ($_POST['name'] ?? ''));
    }
}

// Scheduled notifications that are due go out after this page is sent.
if ($authed) push_run_due_later();

// Open admin tabs ask every minute how many setups wait, for the browser notification.
if ($authed && isset($_GET['poll'])) {
    header('Content-Type: application/json');
    $p = setup_files(dir_pending());
    echo json_encode(['pending' => count($p), 'newest' => $p ? max(array_column($p, 1)) : 0]);
    exit;
}

// A setup's share poster (the picture chat apps show for its link), made if it isn't yet:
// shown in its window, copied from there, or downloaded with &dl=1.
if ($authed && isset($_GET['poster'])) {
    $name = (string) $_GET['poster'];
    $dir = !empty($_GET['pending']) ? dir_pending() : dir_files();
    $poster = preg_match(NAME_RE, $name) && is_file("$dir/$name") ? make_poster($dir, $name) : null;
    if (!$poster || !is_file("$dir/$poster")) { http_response_code(404); exit; }
    header('Content-Type: image/jpeg');
    header('Cache-Control: private, no-cache');
    if (!empty($_GET['dl'])) header('Content-Disposition: attachment; filename="' . preg_replace('/\.poster\d*\.jpg$/', '', $poster) . '-preview.jpg"');
    readfile("$dir/$poster");
    exit;
}

// Lets the admin look at a waiting file (pending/ is not public).
if ($authed && isset($_GET['get'])) {
    $name = (string) $_GET['get'];
    $dir = dir_pending();
    $ok = preg_match(NAME_RE, $name) || preg_match('/^[a-z0-9_.-]+\.(home|drawer)\.(webp|jpg)$/', $name);
    if (!$ok || !is_file("$dir/$name")) { http_response_code(404); exit; }
    $isShot = (bool) preg_match('/\.(webp|jpg)$/', $name);
    header('Content-Type: ' . ($isShot ? (substr($name, -5) === '.webp' ? 'image/webp' : 'image/jpeg') : 'application/octet-stream'));
    if (!$isShot) header('Content-Disposition: attachment; filename="' . $name . '"');
    readfile("$dir/$name");
    exit;
}

?>
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Halcyon · admin</title>
<style>
  /* The site's own look (src/styles/tokens.css): obsidian, ink, bone, Halcyon orange; Bricolage, Geist, Geist Mono. */
  @font-face { font-family: 'Bricolage Grotesque'; src: url('fonts/bricolage-grotesque-latin.woff2') format('woff2'); font-weight: 200 800; font-stretch: 75% 100%; font-display: swap; }
  @font-face { font-family: 'Geist'; src: url('fonts/geist-latin.woff2') format('woff2'); font-weight: 100 900; font-display: swap; }
  @font-face { font-family: 'Geist Mono'; src: url('fonts/geist-mono-latin.woff2') format('woff2'); font-weight: 100 900; font-display: swap; }
  :root {
    --bg: #0B0B0C; --panel: #121214; --panel2: #1A1A1D; --ink3: #242428; --line: #2E2E33;
    --text: #F2EFE8; --dim: #B9B6AE; --mute: #7C7A75; --accent: #F56A36; --ok: #3FB68B; --warn: #E0A92E; --bad: #E5534B; --sky: #8FD3FF;
    --display: 'Bricolage Grotesque', system-ui, sans-serif; --sans: 'Geist', system-ui, -apple-system, sans-serif; --mono: 'Geist Mono', ui-monospace, Consolas, monospace;
  }
  * { box-sizing: border-box; }
  html { background: var(--bg); }
  body { font: 15px/1.55 var(--sans); margin: 0; color: var(--text); background: var(--bg); -webkit-font-smoothing: antialiased; }
  body::before { content: ''; position: fixed; inset: 0; pointer-events: none; opacity: .05; z-index: 100;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E"); }
  a { color: var(--accent); text-decoration-thickness: 1px; text-underline-offset: 3px; }
  code { font: 12.5px var(--mono); background: var(--panel2); border: 1px solid var(--line); padding: 1px 6px; border-radius: 6px; color: var(--dim); }
  .mono { font-family: var(--mono); font-size: 11.5px; letter-spacing: .08em; text-transform: uppercase; font-weight: 500; }
  .shell { display: grid; grid-template-columns: 248px 1fr; min-height: 100vh; }

  /* Sidebar */
  nav { border-right: 1px solid var(--line); padding: 22px 14px; position: sticky; top: 0; height: 100vh; display: flex; flex-direction: column; gap: 2px;
    background: linear-gradient(180deg, rgba(18,18,20,.92), rgba(11,11,12,.92)); backdrop-filter: blur(14px); }
  .brand { display: flex; align-items: center; gap: 11px; padding: 2px 10px 22px; }
  .brand .mark { width: 30px; height: 30px; flex: none; }
  .brand b { font: 800 19px/1 var(--display); font-stretch: 78%; letter-spacing: -.02em; }
  .brand span { display: block; color: var(--mute); margin-top: 3px; }
  nav a.tab { display: flex; align-items: center; gap: 11px; padding: 10px 12px; border-radius: 12px; color: var(--dim); text-decoration: none; font-weight: 500; transition: background .2s, color .2s; position: relative; }
  nav a.tab svg { width: 18px; height: 18px; flex: none; opacity: .8; }
  nav a.tab:hover { background: var(--panel2); color: var(--text); }
  nav a.tab.on { color: var(--text); background: linear-gradient(90deg, rgba(245,106,54,.18), rgba(245,106,54,.04)); }
  nav a.tab.on::before { content: ''; position: absolute; left: -14px; top: 9px; bottom: 9px; width: 3px; border-radius: 0 3px 3px 0; background: var(--accent); box-shadow: 0 0 14px var(--accent); }
  nav a.tab.on svg { color: var(--accent); opacity: 1; }
  .pill { margin-left: auto; font: 600 11px/1 var(--mono); padding: 4px 8px; border-radius: 99px; background: var(--accent); color: #111; box-shadow: 0 0 16px rgba(245,106,54,.55); }
  nav .foot { margin-top: auto; padding: 12px 6px 0; border-top: 1px solid var(--line); }
  nav .foot a { display: block; color: var(--mute); text-decoration: none; padding: 6px; } nav .foot a:hover { color: var(--text); }

  /* Header of each tab: kicker, big display title, line, glowing orbit art */
  main { padding: 30px 38px 70px; max-width: 1180px; width: 100%; }
  .hero { position: relative; overflow: hidden; border: 1px solid var(--line); border-radius: 26px; padding: 30px 32px; margin-bottom: 22px;
    background: radial-gradient(500px 260px at 92% 30%, rgba(245,106,54,.28), transparent 70%), linear-gradient(135deg, #17171a, #0f0f11); }
  .hero .mono { color: var(--accent); }
  .hero h1 { font: 800 clamp(32px, 4.4vw, 52px)/.95 var(--display); font-stretch: 78%; letter-spacing: -.035em; margin: 10px 0 10px; max-width: 62%; }
  .hero p { color: var(--dim); margin: 0; max-width: 60%; }
  .hero .art { position: absolute; right: -30px; top: 50%; transform: translateY(-50%); width: 340px; height: 340px; opacity: .95; pointer-events: none; }
  .hero .art .spin { transform-origin: 170px 170px; animation: orbit 40s linear infinite; }
  @keyframes orbit { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .hero .art .spin { animation: none; } }
  h2 { font: 700 20px/1.1 var(--display); font-stretch: 85%; letter-spacing: -.02em; margin: 0 0 12px; }
  h2 .mono { color: var(--mute); margin-left: 8px; font-size: 11px; }

  .card { background: linear-gradient(180deg, rgba(26,26,29,.85), rgba(18,18,20,.85)); border: 1px solid var(--line); border-radius: 22px; padding: 22px; margin-bottom: 18px; position: relative; }
  .card.glow { border-color: rgba(245,106,54,.35); box-shadow: 0 0 0 1px rgba(245,106,54,.08) inset, 0 20px 60px -30px rgba(245,106,54,.5); }
  .grid { display: grid; gap: 16px; } .g2 { grid-template-columns: 1fr 1fr; } .g3 { grid-template-columns: repeat(3, 1fr); } .g4 { grid-template-columns: repeat(4, 1fr); }

  /* Stat tiles */
  .stat { padding: 20px; overflow: hidden; transition: transform .25s, border-color .25s; }
  .stat:hover { transform: translateY(-3px); border-color: rgba(245,106,54,.45); }
  .stat a { text-decoration: none; color: inherit; display: block; }
  .stat .ic { width: 38px; height: 38px; border-radius: 12px; display: grid; place-items: center; margin-bottom: 18px; color: var(--c, var(--accent)); background: color-mix(in srgb, var(--c, var(--accent)) 16%, transparent); box-shadow: 0 0 24px -6px var(--c, var(--accent)); }
  .stat .ic svg { width: 19px; height: 19px; }
  .stat b { display: block; font: 800 46px/1 var(--display); font-stretch: 78%; letter-spacing: -.03em; }
  .stat span { color: var(--mute); }
  .stat::after { content: ''; position: absolute; right: -40px; bottom: -40px; width: 140px; height: 140px; border-radius: 50%; background: radial-gradient(circle, color-mix(in srgb, var(--c, var(--accent)) 22%, transparent), transparent 70%); }

  /* Forms */
  label { display: block; font: 500 11px/1.4 var(--mono); letter-spacing: .08em; text-transform: uppercase; color: var(--mute); margin: 16px 0 7px; }
  label.check { text-transform: none; letter-spacing: 0; font: 14px var(--sans); color: var(--dim); display: flex; gap: 8px; align-items: center; margin-top: 8px; }
  input[type=text], input[type=password], input[type=url], input[type=number], input[type=datetime-local], input[type=email], input[type=file], select, textarea {
    font: inherit; width: 100%; padding: 11px 14px; border-radius: 14px; border: 1px solid var(--line); background: rgba(11,11,12,.7); color: var(--text); transition: border-color .2s, box-shadow .2s; }
  select { appearance: none; background-image: linear-gradient(45deg, transparent 50%, var(--mute) 50%), linear-gradient(135deg, var(--mute) 50%, transparent 50%); background-position: calc(100% - 18px) 50%, calc(100% - 13px) 50%; background-size: 5px 5px; background-repeat: no-repeat; padding-right: 34px; }
  optgroup { color: var(--mute); background: var(--panel); } option { color: var(--text); background: var(--panel); }
  textarea { min-height: 96px; resize: vertical; }
  input:focus, select:focus, textarea:focus { outline: none; border-color: rgba(245,106,54,.7); box-shadow: 0 0 0 4px rgba(245,106,54,.15); }
  button, .btn { font: 600 14px/1 var(--sans); padding: 12px 20px; border-radius: 28px; border: 1px solid var(--line); background: var(--panel2); color: var(--text); cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; gap: 8px; transition: transform .15s, background .2s, box-shadow .2s, border-radius .25s; }
  button:hover, .btn:hover { background: var(--ink3); }
  button:active { transform: scale(.97); }
  button.ok { background: var(--accent); border-color: var(--accent); color: #111; box-shadow: 0 8px 26px -10px rgba(245,106,54,.9); }
  button.ok:hover { background: #ff7a48; border-radius: 14px; }
  button.green { background: var(--ok); border-color: var(--ok); color: #05140e; box-shadow: 0 8px 24px -12px rgba(63,182,139,.9); }
  button.danger { color: var(--bad); border-color: rgba(229,83,75,.35); background: rgba(229,83,75,.06); }
  button:disabled { opacity: .45; cursor: not-allowed; box-shadow: none; }
  .msg { padding: 14px 18px; border-radius: 16px; margin-bottom: 18px; border: 1px solid rgba(245,106,54,.4); background: linear-gradient(90deg, rgba(245,106,54,.16), rgba(245,106,54,.04)); }
  .hint { color: var(--mute); font-size: 13.5px; margin: 8px 0 0; }
  .row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
  .tag { font: 500 10.5px/1 var(--mono); letter-spacing: .06em; text-transform: uppercase; padding: 5px 9px; border-radius: 99px; background: var(--panel2); border: 1px solid var(--line); color: var(--dim); }
  .tag.kind-orion { color: #111; background: var(--accent); border-color: var(--accent); }
  .tag.kind-odock { color: var(--sky); border-color: rgba(143,211,255,.4); background: rgba(143,211,255,.08); }

  /* Setups */
  .setup { display: grid; grid-template-columns: auto 1fr auto; gap: 20px; padding: 20px 0; border-top: 1px solid var(--line); align-items: start; }
  .setup:first-of-type { border-top: 0; }
  .shots { display: flex; gap: 8px; }
  .shots a { display: block; padding: 4px; border-radius: 20px; background: linear-gradient(145deg, #4a4c52, #121214 40%, #2c2d31); box-shadow: 0 14px 30px -16px rgba(245,106,54,.5); transition: transform .2s; }
  .shots a:hover { transform: translateY(-3px) rotate(-1deg); }
  .shots img { width: 86px; height: 186px; object-fit: cover; border-radius: 16px; display: block; background: var(--panel2); }
  .shots .none { width: 94px; height: 194px; border-radius: 20px; border: 1px dashed var(--line); display: grid; place-items: center; color: var(--mute); font: 500 10px/1.4 var(--mono); text-transform: uppercase; text-align: center; }
  .setup .meta b { font: 700 22px/1.1 var(--display); font-stretch: 82%; letter-spacing: -.02em; }
  .setup .meta small { color: var(--mute); font-family: var(--mono); }
  .acts { display: flex; flex-direction: column; gap: 8px; min-width: 140px; }

  /* Push */
  .log { width: 100%; border-collapse: collapse; font-size: 14px; } .log td, .log th { text-align: left; padding: 11px 8px; border-bottom: 1px solid var(--line); vertical-align: top; } .log th { font: 500 10.5px var(--mono); letter-spacing: .08em; text-transform: uppercase; color: var(--mute); }
  .seg { display: inline-flex; background: rgba(11,11,12,.7); border: 1px solid var(--line); border-radius: 99px; padding: 4px; gap: 2px; flex-wrap: wrap; }
  .seg input { display: none; } .seg label { margin: 0; padding: 8px 14px; border-radius: 99px; cursor: pointer; color: var(--dim); font: 500 13.5px var(--sans); text-transform: none; letter-spacing: 0; transition: background .2s, color .2s; }
  .seg input:checked + label { background: var(--accent); color: #111; font-weight: 600; box-shadow: 0 4px 16px -6px rgba(245,106,54,.9); }
  .phone { width: 300px; border-radius: 44px; padding: 9px; position: sticky; top: 24px;
    background: linear-gradient(145deg, #4a4c52, #1d1e22 35%, #0c0c0e 60%, #3a3c42); box-shadow: 0 0 0 1px rgba(255,255,255,.08) inset, 0 40px 80px -30px rgba(245,106,54,.55), 0 10px 30px rgba(0,0,0,.6); }
  .phone .scr { position: relative; border-radius: 36px; min-height: 560px; padding: 34px 11px 14px; overflow: hidden;
    background: radial-gradient(120% 70% at 80% 10%, rgba(245,106,54,.55), transparent 60%), radial-gradient(90% 60% at 0% 100%, rgba(143,211,255,.25), transparent 60%), #120d14; }
  .phone .scr::before { content: ''; position: absolute; top: 12px; left: 50%; width: 10px; height: 10px; margin-left: -5px; border-radius: 50%; background: #000; }
  .phone .clock { text-align: center; font: 800 64px/1 var(--display); font-stretch: 75%; letter-spacing: -.04em; color: rgba(255,255,255,.92); margin: 8px 0 16px; }
  .noti { background: rgba(28,28,32,.88); backdrop-filter: blur(14px); border-radius: 22px; padding: 13px 15px; font-size: 13px; border: 1px solid rgba(255,255,255,.06); }
  .noti .app { color: var(--mute); font: 500 10.5px var(--mono); text-transform: uppercase; letter-spacing: .06em; margin-bottom: 5px; display: flex; gap: 7px; align-items: center; }
  .noti .app i { width: 13px; height: 13px; border-radius: 50%; border: 2.5px solid var(--accent); display: inline-block; }
  .noti b { display: block; font-size: 14px; } .noti img { width: 100%; border-radius: 12px; margin-top: 9px; max-height: 140px; object-fit: cover; }
  .dlg { margin-top: 14px; background: rgba(26,26,29,.96); border-radius: 26px; padding: 14px; font-size: 13px; border: 1px solid rgba(255,255,255,.06); }
  .dlg video { width: 100%; border-radius: 16px; margin-bottom: 10px; display: block; }
  .dlg b { font: 700 19px/1.1 var(--display); font-stretch: 82%; display: block; margin-bottom: 6px; }
  .dlg ul { padding-left: 18px; margin: 8px 0; color: var(--dim); } .dlg .bt { margin-top: 12px; display: flex; justify-content: flex-end; gap: 8px; }
  .dlg .bt span { padding: 8px 14px; border-radius: 99px; background: var(--accent); color: #111; font-weight: 600; } .dlg .bt span.ghost { background: none; color: var(--dim); }
  pre.dry { background: #050506; border: 1px solid var(--line); border-radius: 16px; padding: 16px; font: 12.5px/1.5 var(--mono); color: var(--dim); overflow: auto; max-height: 420px; }
  details { background: rgba(11,11,12,.55); border: 1px solid var(--line); border-radius: 16px; padding: 12px 16px; margin-bottom: 8px; }
  details summary { cursor: pointer; font-weight: 600; } details[open] summary { margin-bottom: 4px; }
  details summary .tag { margin-left: 8px; background: rgba(245,106,54,.15); border-color: rgba(245,106,54,.4); color: var(--accent); }

  /* Sign in */
  .login { max-width: 420px; margin: 12vh auto; padding: 0 16px; }
  .login .brand { justify-content: center; padding-bottom: 26px; } .login .brand .mark { width: 44px; height: 44px; } .login .brand b { font-size: 30px; }
  .login .card { padding: 30px; }

  /* Busy dialog */
  .busy { position: fixed; inset: 0; background: rgba(8,9,11,.72); backdrop-filter: blur(8px); display: grid; place-items: center; z-index: 50; }
  .busy[hidden] { display: none; }
  .busy .box { background: linear-gradient(180deg, #1a1a1d, #121214); border: 1px solid rgba(245,106,54,.35); border-radius: 26px; padding: 30px 32px; width: min(400px, 90vw); text-align: center; box-shadow: 0 30px 80px -30px rgba(245,106,54,.6); }
  .busy .spin { width: 52px; height: 52px; margin: 0 auto 18px; border-radius: 50%; border: 4px solid var(--panel2); border-top-color: var(--accent); animation: spin .8s linear infinite; box-shadow: 0 0 30px -6px rgba(245,106,54,.8); }
  .busy b { display: block; font: 700 22px/1.1 var(--display); font-stretch: 82%; margin-bottom: 8px; } .busy p { margin: 0; color: var(--dim); font-size: 14px; min-height: 2.6em; }
  .busy .bar { height: 4px; background: var(--panel2); border-radius: 99px; overflow: hidden; margin-top: 18px; } .busy .bar i { display: block; height: 100%; width: 30%; background: var(--accent); border-radius: 99px; animation: slide 1.4s ease-in-out infinite; }
  @keyframes spin { to { transform: rotate(360deg); } } @keyframes slide { 0% { transform: translateX(-100%); } 100% { transform: translateX(340%); } }

  @media (max-width: 900px) {
    .shell { grid-template-columns: 1fr; } nav { position: static; height: auto; flex-direction: row; flex-wrap: wrap; gap: 4px; padding: 12px; } nav .foot { margin: 0; border: 0; padding: 0; display: flex; }
    .brand { width: 100%; padding-bottom: 8px; } nav a.tab.on::before { display: none; }
    main { padding: 18px 14px 60px; } .g2, .g3, .g4 { grid-template-columns: 1fr 1fr; } .setup { grid-template-columns: 1fr; } .acts { flex-direction: row; }
    .phone { position: static; width: 100%; max-width: 320px; margin: 0 auto; } .hero h1, .hero p { max-width: 100%; } .hero .art { opacity: .25; right: -120px; }
    form.grid[data-push-form] { grid-template-columns: 1fr !important; }
  }
  /* ---- Like orionlauncher.space: top bar, kicker + huge headline, plain obsidian, real phones ---- */
  body { background: var(--bg); }
  body::before { opacity: .035; }
  .shell { display: block; }
  nav.top { position: sticky; top: 0; z-index: 20; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 16px; padding: 14px 28px;
    height: auto; flex-direction: row; border: 0; border-bottom: 1px solid transparent; background: rgba(11,11,12,.82); backdrop-filter: blur(14px); }
  nav.top .brand { display: flex; align-items: center; gap: 10px; padding: 0; text-decoration: none; color: var(--text); }
  nav.top .brand .mark { width: 26px; height: 26px; }
  .brand b { font: 800 18px/1 var(--display); font-stretch: 78%; letter-spacing: -.02em; }
  .brand .mono { color: var(--mute); margin: 0 0 0 4px; display: inline; font-size: 10.5px; }
  nav.top .tabs { display: flex; gap: 2px; padding: 4px; border: 1px solid var(--line); border-radius: 99px; background: rgba(18,18,20,.8); }
  nav.top a.tab { padding: 8px 15px; border-radius: 99px; font-size: 13.5px; color: var(--dim); gap: 7px; }
  nav.top a.tab:hover { background: var(--panel2); color: var(--text); }
  nav.top a.tab.on { background: var(--ink3); color: var(--text); }
  nav.top a.tab.on::before { display: none; }
  .pill { margin-left: 0; padding: 3px 7px; font-size: 10.5px; }
  nav.top .right { display: flex; gap: 8px; justify-content: flex-end; align-items: center; }
  button.ghost, .btn.ghost { background: transparent; border-color: var(--line); color: var(--text); }
  button.ghost:hover, .btn.ghost:hover { background: var(--panel2); border-color: #45454c; }
  button.ghost.danger { color: var(--bad); border-color: rgba(229,83,75,.4); }
  button svg, .btn svg { width: 16px; height: 16px; flex: none; }
  main { max-width: 1240px; margin: 0 auto; padding: 56px 40px 90px; }

  /* Page head */
  .hero { border: 0; background: none; padding: 0; margin: 0 0 48px; overflow: visible; border-radius: 0; }
  .kick { display: inline-flex; align-items: center; gap: 9px; font: 500 11.5px/1 var(--mono); letter-spacing: .1em; text-transform: uppercase; color: var(--accent); }
  .kick i { width: 7px; height: 7px; border-radius: 50%; background: var(--accent); box-shadow: 0 0 10px var(--accent); }
  .hero h1 { font: 800 clamp(46px, 7vw, 96px)/.9 var(--display); font-stretch: 75%; letter-spacing: -.045em; margin: 18px 0 18px; max-width: none; }
  .hero h1 em { font-style: normal; color: var(--accent); }
  .hero p { color: var(--dim); font-size: 17px; max-width: 640px; margin: 0; }

  .card { background: var(--panel); border-radius: 24px; padding: 26px; }
  .card.glow { border-color: var(--line); box-shadow: none; }
  h2 { font: 800 28px/1 var(--display); font-stretch: 78%; letter-spacing: -.03em; margin: 0 0 16px; }
  h2 .mono { color: var(--accent); font-size: 12px; vertical-align: middle; margin-left: 6px; }
  .stat { padding: 22px; } .stat:hover { transform: none; border-color: #45454c; }
  .stat b { font-size: 56px; } .stat::after { display: none; } .stat .ic { box-shadow: none; }

  /* A setup, like the featured setup on the site: big phone left, story right */
  .feat { display: grid; grid-template-columns: 340px 1fr; gap: 56px; align-items: center; padding: 34px 0; border-top: 1px solid var(--line); }
  .card .feat:first-of-type { border-top: 0; padding-top: 10px; }
  .feat-media { display: flex; flex-direction: column; align-items: center; gap: 16px; }
  .dev { position: relative; width: 300px; aspect-ratio: 9 / 19.5; border-radius: 46px; padding: 9px; touch-action: pan-x; user-select: none;
    background: linear-gradient(145deg, #4a4c52, #1d1e22 35%, #0c0c0e 60%, #3a3c42); box-shadow: 0 0 0 1px rgba(255,255,255,.08) inset, 0 40px 90px -40px color-mix(in srgb, var(--glow, #F56A36) 55%, transparent), 0 14px 40px rgba(0,0,0,.6); }
  .dev .scr { position: relative; width: 100%; height: 100%; border-radius: 38px; overflow: hidden; background: #000; box-shadow: 0 0 0 3px #050506; }
  .dev .scr img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .dev .home { transition: transform .55s cubic-bezier(.2,.8,.2,1), filter .55s ease; transform-origin: 50% 40%; }
  .dev .drawer { transform: translateY(102%); transition: transform .55s cubic-bezier(.2,.8,.2,1); box-shadow: 0 -14px 34px rgba(0,0,0,.4); }
  .dev.show-drawer .drawer { transform: none; }
  .dev.show-drawer .home { transform: scale(.92); filter: brightness(.5) blur(2px); }
  .dev .cam { position: absolute; top: 12px; left: 50%; width: 11px; height: 11px; margin-left: -5.5px; border-radius: 50%; background: #000; z-index: 2; }
  .dev .key { position: absolute; right: -3px; width: 3px; border-radius: 0 2px 2px 0; background: linear-gradient(#55575d, #2a2b30); } .dev .k1 { top: 22%; height: 8%; } .dev .k2 { top: 33%; height: 14%; }
  .dev .noshot { position: absolute; inset: 0; display: grid; place-items: center; color: var(--mute); text-align: center; }
  .sw { display: flex; gap: 2px; padding: 4px; border: 1px solid var(--line); border-radius: 99px; background: var(--panel2); }
  .sw button { all: unset; cursor: pointer; padding: 7px 16px; border-radius: 99px; color: var(--dim); font: 500 11px/1 var(--mono); letter-spacing: .1em; text-transform: uppercase; }
  .sw button.on { background: var(--accent); color: #111; }
  .feat-info h3 { font: 800 clamp(40px, 5vw, 64px)/.92 var(--display); font-stretch: 75%; letter-spacing: -.04em; margin: 16px 0 12px; }
  .feat-info .by { color: var(--mute); font-size: 12px; letter-spacing: .04em; text-transform: none; margin: 0 0 18px; }
  .feat-info .desc { color: var(--dim); font-size: 17px; max-width: 620px; margin: 0 0 20px; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 26px; }
  .chip { padding: 6px 10px; border-radius: 99px; border: 1px solid var(--line); color: var(--dim); font: 500 10.5px/1 var(--mono); letter-spacing: .08em; text-transform: uppercase; }
  .chip.hot { background: var(--accent); border-color: var(--accent); color: #111; } .chip.sky { color: var(--sky); border-color: rgba(143,211,255,.4); }
  .feat .acts { flex-direction: row; min-width: 0; justify-content: flex-start; gap: 10px; }
  .pms { display: inline-flex; gap: 6px; }
  .pm { width: 72px; height: 44px; object-fit: cover; border-radius: 8px; border: 1px solid var(--line); background: #000; display: block; }
  .mlib { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 14px; }
  input[type=file]::file-selector-button { font: 600 13px/1 var(--sans); padding: 9px 16px; margin-right: 12px; border-radius: 99px; border: 1px solid var(--line); background: var(--panel2); color: var(--text); cursor: pointer; transition: background .2s; }
  input[type=file]::file-selector-button:hover { background: var(--ink3); }
  input[type=file] { color: var(--dim); }
  .mup { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; margin: 14px 0 18px; padding: 14px; border: 1px dashed #3a3a40; border-radius: 16px; background: rgba(255,255,255,.015); }
  .mup input[type=file] { flex: 1; min-width: 220px; border: 0; background: none; padding: 0; }
  .mi { position: relative; border: 1px solid var(--line, rgba(255,255,255,.1)); border-radius: 16px; padding: 10px; display: flex; flex-direction: column; gap: 8px; min-width: 0; background: var(--panel2); transition: border-color .2s, box-shadow .2s; }
  .mi:hover { border-color: #45454c; }
  .mi.sel { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent), 0 10px 30px -14px rgba(245,106,54,.8); }
  .mi.sel::after { content: 'IN THE FORM'; position: absolute; top: 18px; left: 18px; font: 600 10px/1 var(--mono); letter-spacing: .08em; padding: 5px 8px; border-radius: 99px; background: var(--accent); color: #111; }
  .mi img, .mi video { width: 100%; aspect-ratio: 16 / 10; object-fit: cover; border-radius: 10px; background: #111; }
  .mi b { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .mi small { color: var(--mute); font-size: 11.5px; }
  .mi .acts { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 2px; }
  .mi .acts form { display: contents; }
  .mi .acts button { justify-content: center; padding: 8px 10px; font-size: 12px; border-radius: 10px; box-shadow: none; }
  .mi .acts button.ok { grid-column: 1 / -1; }
  .pm.gone { display: inline-flex; align-items: center; justify-content: center; font: 600 10px/1.2 var(--mono); color: var(--bad); border-color: rgba(229,83,75,.4); background: rgba(229,83,75,.06); text-align: center; padding: 2px; }
  .feat .edit .poster { width: 100%; height: auto; border-radius: 10px; display: block; background: #111; aspect-ratio: 1200 / 630; }
  .feat .edit { margin-top: 14px; border-top: 1px solid rgba(255,255,255,.08); padding-top: 12px; }
  .feat .edit summary { cursor: pointer; font-size: 11px; letter-spacing: .12em; opacity: .75; }
  .feat .edit-f { display: grid; gap: 10px; margin-top: 12px; }
  .feat .edit-f label { display: grid; gap: 6px; font-size: 12.5px; }
  .feat .edit-f textarea { min-height: 72px; }

  /* Push preview phone matches */
  .phone { width: 320px; border-radius: 48px; }

  @media (max-width: 1000px) {
    nav.top { grid-template-columns: 1fr auto; padding: 12px 16px; } nav.top .tabs { grid-column: 1 / -1; order: 3; overflow-x: auto; justify-content: flex-start; }
    main { padding: 34px 16px 70px; }
    .feat { grid-template-columns: 1fr; gap: 26px; } .dev { width: min(300px, 78vw); }
  }
  /* Docs editor */
  .savebar { position: sticky; top: 12px; z-index: 5; display: flex; gap: 10px; align-items: center; justify-content: flex-end; padding: 10px 12px; margin-bottom: 16px; border: 1px solid var(--line); border-radius: 99px; background: rgba(18,18,20,.9); backdrop-filter: blur(10px); }
  .savebar .hint { margin: 0 auto 0 8px; }
  .docs-ed { display: grid; grid-template-columns: 220px 1fr; gap: 20px; align-items: start; }
  .docs-toc { position: sticky; top: 84px; display: flex; flex-direction: column; gap: 2px; max-height: calc(100vh - 100px); overflow: auto; }
  .docs-toc .mono { color: var(--mute); padding: 0 10px 8px; }
  .docs-toc a { color: var(--dim); text-decoration: none; padding: 7px 10px; border-radius: 10px; font-size: 13.5px; display: flex; align-items: center; gap: 8px; }
  .docs-toc a:hover { background: var(--panel2); color: var(--text); }
  .docs-toc .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--accent); margin-left: auto; }
  .doc-ch { scroll-margin-top: 80px; }
  .blk { display: grid; grid-template-columns: 86px 1fr 36px; gap: 10px; align-items: start; padding: 6px 0; }
  .blk .tagname { color: var(--mute); padding-top: 12px; font-size: 10px; }
  .blk textarea { min-height: 0; resize: none; overflow: hidden; padding: 9px 12px; line-height: 1.5; background: transparent; border-color: transparent; }
  .blk textarea:hover { border-color: var(--line); }
  .blk.is-edited textarea { border-color: rgba(245,106,54,.55); background: rgba(245,106,54,.06); }
  .blk .reset { padding: 8px; width: 36px; height: 36px; justify-content: center; visibility: hidden; }
  .blk.is-edited .reset { visibility: visible; }
  @media (max-width: 1000px) { .docs-ed { grid-template-columns: 1fr; } .docs-toc { display: none; } .blk { grid-template-columns: 1fr 36px; } .blk .tagname { grid-column: 1 / -1; padding: 0; } }

  /* ---- Left sidebar (site style), compact heads, setups grid + detail dialog ---- */
  .shell { display: grid; grid-template-columns: 232px 1fr; }
  nav.side { position: sticky; top: 0; height: 100vh; display: flex; flex-direction: column; gap: 4px; padding: 22px 14px; border-right: 1px solid var(--line); background: #0d0d0f; }
  nav.side .brand { display: flex; align-items: center; gap: 10px; padding: 0 8px 22px; text-decoration: none; color: var(--text); }
  nav.side .brand .mark { width: 26px; height: 26px; }
  nav.side .tabs { display: flex; flex-direction: column; gap: 2px; }
  nav.side a.tab { display: flex; align-items: center; gap: 11px; padding: 10px 12px; border-radius: 12px; color: var(--dim); font-size: 14px; text-decoration: none; position: relative; }
  nav.side a.tab svg { width: 17px; height: 17px; opacity: .75; }
  nav.side a.tab:hover { background: var(--panel2); color: var(--text); }
  nav.side a.tab.on { background: var(--ink3); color: var(--text); }
  nav.side a.tab.on svg { color: var(--accent); opacity: 1; }
  nav.side a.tab.on::before { content: ''; position: absolute; left: -14px; top: 10px; bottom: 10px; width: 3px; border-radius: 0 3px 3px 0; background: var(--accent); }
  nav.side .pill { margin-left: auto; }
  nav.side .right { margin-top: auto; display: flex; flex-direction: column; gap: 8px; }
  nav.side .right .btn, nav.side .right button { justify-content: center; width: 100%; }
  main { max-width: 1200px; margin: 0; padding: 30px 40px 80px; }
  .hero { margin: 0 0 26px; }
  .hero h1 { font-size: clamp(34px, 3.6vw, 50px); margin: 12px 0 10px; }
  .hero h1 br { display: none; } .hero h1 em { margin-left: .22em; }
  .hero p { font-size: 15px; }
  .savebar { top: 10px; }
  .docs-toc { top: 76px; }

  .sgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(176px, 1fr)); gap: 22px 18px; }
  .sc { all: unset; cursor: pointer; display: flex; flex-direction: column; gap: 8px; }
  .sc[hidden] { display: none; }
  .sc:hover, .sc:focus, .sc:active { background: none; transform: none; }
  .sc-ph { position: relative; display: block; aspect-ratio: 9 / 19.5; border-radius: 30px; padding: 6px; background: linear-gradient(145deg, #4a4c52, #1d1e22 35%, #0c0c0e 60%, #3a3c42); box-shadow: 0 20px 40px -24px rgba(245,106,54,.6); transition: transform .25s ease, box-shadow .25s ease; }
  .sc-ph img { width: 100%; height: 100%; object-fit: cover; border-radius: 25px; display: block; background: #000; }
  .sc-ph .noshot { position: absolute; inset: 6px; border-radius: 25px; background: var(--panel2); display: grid; place-items: center; color: var(--mute); font-size: 10px; }
  .sc-ph .cam { position: absolute; top: 13px; left: 50%; width: 7px; height: 7px; margin-left: -3.5px; border-radius: 50%; background: #000; }
  .sc:hover .sc-ph, .sc:focus-visible .sc-ph { transform: translateY(-5px); box-shadow: 0 28px 50px -22px rgba(245,106,54,.8); }
  .sc:focus-visible .sc-ph { outline: 2px solid var(--accent); outline-offset: 3px; }
  .sc-badge { position: absolute; top: 24px; left: 14px; padding: 4px 8px; border-radius: 99px; font-size: 9.5px; background: rgba(0,0,0,.6); color: #fff; backdrop-filter: blur(6px); }
  .sc-badge.hot { background: var(--accent); color: #111; } .sc-badge.sky { color: var(--sky); border: 1px solid rgba(143,211,255,.4); }
  .sc-t { font: 800 19px/1.05 var(--display); font-stretch: 80%; letter-spacing: -.02em; margin-top: 4px; }
  .sc-a { color: var(--mute); font-size: 10.5px; text-transform: none; letter-spacing: .02em; }

  dialog.sd { width: min(1040px, 94vw); max-height: 92vh; border: 1px solid var(--line); border-radius: 28px; padding: 26px 34px; background: #111113; color: var(--text); overflow: auto; }
  dialog.sd::backdrop { background: rgba(5,5,6,.75); backdrop-filter: blur(6px); }
  dialog.sd .feat { border: 0; padding: 0; }
  .sd-x { position: sticky; float: right; top: 0; width: 40px; height: 40px; padding: 0; justify-content: center; z-index: 2; }
  @media (max-width: 1000px) {
    .shell { grid-template-columns: 1fr; }
    nav.side { position: sticky; height: auto; flex-direction: row; align-items: center; padding: 10px 12px; overflow-x: auto; border-right: 0; border-bottom: 1px solid var(--line); z-index: 20; }
    nav.side .brand { padding: 0 8px 0 0; } nav.side .brand .mono { display: none; } nav.side .tabs { flex-direction: row; } nav.side a.tab.on::before { display: none; }
    nav.side .right { margin: 0 0 0 auto; flex-direction: row; } nav.side .right .btn { display: none; }
    main { padding: 22px 14px 60px; } .sgrid { grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); } dialog.sd { padding: 18px; }
  }
</style>
</head>
<body>
<?php if (!$authed): ?>
<div class="login">
  <div class="brand"><?= orion_mark() ?><b>Halcyon</b><span class="mono">Admin</span></div>
  <?php if ($msg): ?><p class="msg"><?= h($msg) ?></p><?php endif; ?>
  <div class="card">
  <?php if (admin_hash() === ''): ?>
    <?php if ($madeHash): ?>
      <h2>Almost there</h2>
      <p class="hint">Paste this into <code>admin_password_hash</code> in <code>config.php</code>, then reload this page:</p>
      <p><code style="user-select:all;word-break:break-all;display:block;padding:10px"><?= h($madeHash) ?></code></p>
    <?php else: ?>
      <h2>Set the admin password</h2>
      <p class="hint">Pick one (12+ characters) to get the line for <code>config.php</code>. Every admin signs in with it.</p>
      <form method="post">
        <input type="hidden" name="csrf" value="<?= h($csrf) ?>"><input type="hidden" name="act" value="makehash">
        <label>Password</label><input type="password" name="pw" minlength="12" required autocomplete="new-password">
        <p><button class="ok">Make hash</button></p>
      </form>
    <?php endif; ?>
  <?php else: ?>
    <h2>Sign in</h2>
    <form method="post">
      <input type="hidden" name="csrf" value="<?= h($csrf) ?>"><input type="hidden" name="act" value="login">
      <input type="password" name="pw" placeholder="Admin password" autofocus required autocomplete="current-password">
      <p><button class="ok" style="width:100%">Sign in</button></p>
    </form>
    <p class="hint">Forgot it? In cPanel, empty <code>admin_password_hash</code> in <code>config.php</code> and delete <code>data/auth.json</code>, then open this page to set a new one.</p>
  <?php endif; ?>
  </div>
</div>
<?php else:
  $pendingList = setup_files(dir_pending());
  $liveList = setup_files(dir_files());
  $pushLog = data_read('push-log.json');
  $fcm = fcm_key();
  $inst = installed_version();
  $docs = docs_settings();
  $tg = tg_settings();
  $site = site_settings();
  $fmt = fn($v) => $v ? substr((string) ($v['commit'] ?? ''), 0, 7) . ' · installed ' . h(substr((string) ($v['at'] ?? ''), 0, 16)) : 'never';
?>
<div class="shell">
  <nav class="side">
    <a class="brand" href="admin.php"><?= orion_mark() ?><b>Halcyon</b><span class="mono">Admin</span></a>
    <div class="tabs">
    <?php foreach ($tabs as $id => $label): ?>
      <a class="tab <?= $tab === $id ? 'on' : '' ?>" href="admin.php?tab=<?= $id ?>"><?= icon($id) ?><?= h($label) ?><?php if ($id === 'setups' && $pendingList): ?><span class="pill"><?= count($pendingList) ?></span><?php endif; ?></a>
    <?php endforeach; ?>
    </div>
    <div class="right">
      <a class="btn ghost" href="https://orionlauncher.space" target="_blank" rel="noopener">View site ↗</a>
      <form method="post"><input type="hidden" name="csrf" value="<?= h($csrf) ?>"><button class="ghost" name="act" value="logout" style="width:100%">Sign out</button></form>
    </div>
  </nav>
  <main>
  <?php if ($msg): ?><p class="msg"><?= h($msg) ?></p><?php endif; ?>

  <?php if ($tab === 'home'): ?>
    <?= hero('OVERVIEW', 'Everything Halcyon.', 'One room.', 'Everything about the website and the app\'s pushes, in one place.') ?>
    <div class="grid g4">
      <div class="card stat" style="--c:#F56A36"><a href="admin.php?tab=setups"><span class="ic"><?= icon('setups') ?></span><b style="color:<?= $pendingList ? 'var(--accent)' : 'inherit' ?>"><?= count($pendingList) ?></b><span>setups waiting</span></a></div>
      <div class="card stat" style="--c:#3FB68B"><a href="admin.php?tab=setups#live"><span class="ic"><?= icon('live') ?></span><b><?= count($liveList) ?></b><span>setups live</span></a></div>
      <div class="card stat" style="--c:#8FD3FF"><a href="admin.php?tab=push"><span class="ic"><?= icon('push') ?></span><b><?= count($pushLog) ?></b><span>pushes sent<?= $fcm ? '' : ' · key missing' ?></span></a></div>
      <div class="card stat" style="--c:#E0A92E"><a href="admin.php?tab=docs"><span class="ic"><?= icon('docsedit') ?></span><b><?= count($docs['notes']) + count($docs['fixes']) + ($docs['banner']['text'] !== '' ? 1 : 0) ?></b><span>docs edits live</span></a></div>
    </div>
    <div class="grid g2">
      <div class="card">
        <h2>Alerts on this device</h2>
        <p class="hint">Get a notification here when a new setup waits for review (while an admin page is open). For alerts anywhere, connect the Telegram bot under <a href="admin.php?tab=account">Account</a>.</p>
        <p><button type="button" class="ok" data-notify-on>Turn on notifications</button> <span class="hint" data-notify-state></span></p>
      </div>
      <div class="card">
        <h2>Site</h2>
        <p class="hint">Theme: <b><?= h(SITE_FESTIVALS[$site['festival']]) ?></b><br>App season: <b><?= h(APP_SEASONS[$site['app_season']]) ?></b><br>API: <?= $fmt($inst['api'] ?? null) ?><br>Site: <?= $fmt($inst['site'] ?? null) ?></p>
        <p><a class="btn" href="admin.php?tab=site">Theme & updates</a></p>
      </div>
    </div>
    <?php if ($pushLog): ?><div class="card"><h2>Last pushes</h2><table class="log"><tr><th>When</th><th>Title</th><th>To</th></tr>
      <?php foreach (array_slice($pushLog, 0, 5) as $l): ?><tr><td><?= h(substr((string) $l['at'], 0, 16)) ?></td><td><?= h((string) $l['title']) ?></td><td><?= h((string) $l['to']) ?> · <?= h((string) $l['versions']) ?></td></tr><?php endforeach; ?>
    </table></div><?php endif; ?>

  <?php elseif ($tab === 'setups'): ?>
    <?= hero('COMMUNITY', 'Review what', 'people share.', 'Approve to publish on the gallery. Reject deletes the upload for good. Nothing with nudity, hate or someone else\'s private data.') ?>
    <form method="post" class="row" style="justify-content:flex-end;margin-bottom:12px"><input type="hidden" name="csrf" value="<?= h($csrf) ?>">
      <button class="ghost" name="act" value="clear_shots" onclick="return confirm('Clear every cached home/drawer picture and share poster? They are drawn again from the files.')">Clear all setup cache</button>
    </form>
    <?php $liveIndex = setup_index(); ?>
    <?php foreach (['Waiting for review' => [dir_pending(), true, $pendingList, 'pending'], 'Live' => [dir_files(), false, $liveList, 'live']] as $label => [$dir, $pending, $files, $anchor]): ?>
      <div class="card <?= $pending && $files ? 'glow' : '' ?>" id="<?= $anchor ?>">
        <div class="row" style="justify-content:space-between"><h2><?= h($label) ?> <span class="mono"><?= count($files) ?></span></h2>
          <?php if (!$pending && $files): ?><input type="text" placeholder="Filter…" style="max-width:220px" data-filter></div><?php else: ?></div><?php endif; ?>
        <?php if (!$files): ?><p class="hint"><?= $pending ? 'Nothing waiting. 🎉' : 'Nothing live yet.' ?></p><?php endif; ?>
        <div class="sgrid">
        <?php foreach ($files as $name => [$size, $mtime]):
          $l = listing_of("$dir/$name");
          $url = $pending ? 'admin.php?get=' . rawurlencode($name) : rtrim((string) cfg('public_base'), '/') . '/' . rawurlencode($name);
        ?>
        <?php
          $src = fn($f) => $pending ? 'admin.php?get=' . rawurlencode($f) : 'files/' . rawurlencode($f);
          $isLook = substr($name, -6) === '.odock';
        ?>
        <?php $did = 'sd-' . substr(sha1($name), 0, 10); $sm = setup_meta("$dir/$name"); ?>
        <button type="button" class="sc" data-open="<?= $did ?>" data-render="<?= h($src($name)) ?>" data-name="<?= h($name) ?>" data-pending="<?= $pending ? '1' : '' ?>" data-shots="<?= $shotsFresh($dir, $name) ? '1' : '' ?>" data-item="<?= h(strtolower(($l['title'] ?? '') . ' ' . ($l['author'] ?? '') . ' ' . $name)) ?>">
          <span class="sc-ph"><img data-r="home" alt=""><span class="noshot mono" data-r-wait>Drawing…</span><span class="cam"></span>
            <span class="sc-badge mono <?= $isLook ? 'sky' : 'hot' ?>"><?= $isLook ? '.hdock' : '.halcyon' ?></span></span>
          <span class="sc-t"><?= h((string) ($l['title'] ?? $name)) ?></span>
          <span class="sc-a mono">@<?= h((string) ($l['author'] ?? '')) ?> · <?= date('M j', $mtime) ?></span>
        </button>
        <dialog class="sd" id="<?= $did ?>"><button type="button" class="ghost sd-x" data-close aria-label="Close">✕</button>
        <article class="feat">
          <div class="feat-media">
            <div class="dev has-drawer" data-dev style="--glow: <?= h((string) ($sm['accent'] ?? '#F56A36')) ?>">
              <span class="key k1"></span><span class="key k2"></span>
              <div class="scr">
                <img class="home" data-r="home" alt="Home screen"><img class="drawer" data-r="drawer" alt="App drawer">
                <div class="noshot mono" data-r-wait>Drawing from the file…</div>
                <span class="cam"></span>
              </div>
            </div>
            <div class="sw mono"><button type="button" class="on" data-v="home">Home</button><button type="button" data-v="drawer">Drawer</button></div>
          </div>
          <div class="feat-info">
            <span class="kick"><i></i><?= $pending ? 'WAITING' : 'LIVE' ?> · <?= $isLook ? '.HDOCK · LOOK ONLY' : '.HALCYON · WHOLE SETUP' ?></span>
            <h3><?= h((string) ($l['title'] ?? $name)) ?></h3>
            <p class="by mono">@<?= h((string) ($l['author'] ?? '')) ?> · <?= date('M j, H:i', $mtime) ?> · <?= number_format($size / 1048576, 2) ?> MB</p>
            <p class="desc"><?= h((string) ($l['description'] ?? '')) ?: '<span class="hint">No description.</span>' ?></p>
            <div class="chips mono">
              <?php if ($isLook): ?><span class="chip sky">.hdock · look</span>
              <?php else: ?><span class="chip hot">.halcyon · setup</span><?php if (!$pending && is_file("$dir/" . look_name($name))): ?><span class="chip sky">+ .hdock made</span><?php elseif ($pending): ?><span class="chip">.odock made on approve</span><?php endif; ?><?php endif; ?>
              <?php foreach ((array) ($l['tags'] ?? []) as $tg): if (is_string($tg)): ?><span class="chip"><?= h($tg) ?></span><?php endif; endforeach; ?>
            </div>
            <?php if (!$pending): ?><p class="by mono"><a href="<?= h(setup_link($name)) ?>" target="_blank" rel="noopener"><?= h(preg_replace('#^https?://#', '', setup_link($name))) ?> ↗</a></p><?php endif; ?>
            <form method="post" class="row acts"><input type="hidden" name="csrf" value="<?= h($csrf) ?>"><input type="hidden" name="name" value="<?= h($name) ?>">
              <?php if ($pending): ?>
                <button class="ok" name="act" value="approve">Approve &amp; publish</button>
                <button class="ghost danger" name="act" value="reject" onclick="return confirm('Reject and delete this upload?')">Reject</button>
              <?php else: ?>
                <button class="ghost danger" name="act" value="remove" onclick="return confirm('Take this setup down and delete it?')">Take down</button>
              <?php endif; ?>
              <button class="ghost" name="act" value="clear_shots">Clear cache &amp; redraw</button>
              <a class="btn ghost" href="<?= h($url) ?>">Download file</a>
            </form>
            <?php $posterUrl = 'admin.php?poster=' . rawurlencode($name) . ($pending ? '&pending=1' : ''); ?>
            <details class="edit" data-poster>
              <summary class="mono">SHARE PREVIEW</summary>
              <div class="edit-f">
                <img class="poster" data-src="<?= h($posterUrl) ?>" alt="Share preview of <?= h((string) ($l['title'] ?? $name)) ?>" width="1200" height="630">
                <div class="row"><button type="button" class="ok" data-copy-poster>Copy image</button><a class="btn ghost" href="<?= h($posterUrl) ?>&amp;dl=1">Download</a><span class="hint" data-poster-note>The picture chat apps show for its link.</span></div>
              </div>
            </details>
            <details class="edit" data-xpost="<?= h(json_encode(['title' => (string) ($l['title'] ?? ''), 'author' => (string) ($l['author'] ?? ''), 'facts' => $sm['facts'] ?? [], 'tags' => array_values(array_filter((array) ($l['tags'] ?? []), 'is_string')), 'look' => $isLook, 'link' => $pending ? '' : setup_link($name)], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)) ?>">
              <summary class="mono">POST ON X</summary>
              <div class="edit-f">
                <textarea rows="6" data-x-text style="width:100%"></textarea>
                <div class="row"><button type="button" class="ok" data-x-post>Post on X ↗</button><button type="button" class="ghost" data-x-copy>Copy text</button><button type="button" class="ghost" data-x-shuffle>Shuffle</button><span class="hint" data-x-note></span></div>
                <p class="hint"><?= $pending ? 'The link is added once the setup is live.' : 'X shows the share picture from the link. Post on X opens X with this text; you press Post there.' ?></p>
              </div>
            </details>
            <details class="edit">
              <summary class="mono">REPLACE FILE</summary>
              <form method="post" enctype="multipart/form-data" class="edit-f"><input type="hidden" name="csrf" value="<?= h($csrf) ?>"><input type="hidden" name="name" value="<?= h($name) ?>"><?php if ($pending): ?><input type="hidden" name="pending" value="1"><?php endif; ?>
                <label>New <?= $isLook ? '.hdock' : '.halcyon' ?> file<input type="file" name="setup" accept="<?= $isLook ? '.hdock,.odock' : '.halcyon,.orion' ?>" required></label>
                <div class="row"><button class="ok" name="act" value="replace_file" onclick="return confirm('Replace this setup\'s file? Its title, info and link stay the same.')">Replace file</button><span class="hint">Same link, ID and info; the pictures and poster are drawn again.</span></div>
              </form>
            </details>
            <details class="edit">
              <summary class="mono">EDIT INFO</summary>
              <form method="post" class="edit-f"><input type="hidden" name="csrf" value="<?= h($csrf) ?>"><input type="hidden" name="name" value="<?= h($name) ?>"><?php if ($pending): ?><input type="hidden" name="pending" value="1"><?php endif; ?>
                <label>Title<input type="text" name="title" maxlength="60" required value="<?= h((string) ($l['title'] ?? '')) ?>"></label>
                <label>Name in its address <span class="hint">orionlauncher.space/setups/<?= h($pending ? '…' : (string) ($liveIndex[$name]['id'] ?? '…')) ?>-…</span><input type="text" name="slug" maxlength="60" pattern="[a-z0-9-]+" placeholder="from the title" value="<?= h($pending ? (string) ($l['slug'] ?? '') : (string) ($liveIndex[$name]['name'] ?? '')) ?>"></label>
                <label>Author<input type="text" name="author" maxlength="40" required value="<?= h((string) ($l['author'] ?? '')) ?>"></label>
                <label>Description<textarea name="description" maxlength="400" rows="3"><?= h((string) ($l['description'] ?? '')) ?></textarea></label>
                <label>Tags <span class="hint">comma separated, up to 6</span><input type="text" name="tags" value="<?= h(implode(', ', array_filter((array) ($l['tags'] ?? []), 'is_string'))) ?>"></label>
                <div class="row"><button class="ok" name="act" value="edit_setup">Save info</button><span class="hint">The file keeps its address, so shared links still work.</span></div>
              </form>
            </details>
          </div>
        </article></dialog>
        <?php endforeach; ?>
        </div>
      </div>
    <?php endforeach; ?>

  <?php elseif ($tab === 'push'): ?>
    <?= hero('FIREBASE PUSH', 'Talk to every', 'Halcyon phone.', 'Send an update notification and/or the in-app update dialog to Halcyon users through Firebase.') ?>
    <?php if (!$fcm): ?>
      <div class="card"><h2>1 · Connect Firebase</h2>
        <p class="hint">Firebase console → <b>orion-launcher-app</b> → Project settings → Service accounts → <b>Generate new private key</b>. Upload that JSON here once; it's stored in the private <code>data/</code> folder and every admin can send.</p>
        <form method="post" enctype="multipart/form-data" class="row" style="margin-top:12px"><input type="hidden" name="csrf" value="<?= h($csrf) ?>"><input type="hidden" name="act" value="push_key">
          <input type="file" name="key" accept=".json,application/json" required> <button class="ok">Save key</button></form>
      </div>
    <?php endif; ?>
    <form method="post" class="grid" style="grid-template-columns: 1fr 320px; align-items:start" data-push-form>
      <div class="card">
        <input type="hidden" name="csrf" value="<?= h($csrf) ?>"><input type="hidden" name="act" value="push_send">
        <p class="hint" data-reuse-note hidden style="margin:0 0 12px;padding:10px 12px;border-radius:10px;background:rgba(224,169,46,.12);border:1px solid rgba(224,169,46,.4)"></p>
        <label>Show as</label>
        <div class="seg"><?php foreach (['both' => 'Notification + dialog', 'notification' => 'Notification only', 'dialog' => 'In-app dialog only'] as $v => $t): ?><input type="radio" name="display" id="d-<?= $v ?>" value="<?= $v ?>" <?= $v === 'both' ? 'checked' : '' ?>><label for="d-<?= $v ?>"><?= $t ?></label><?php endforeach; ?></div>
        <div class="grid g2"><div><label>Title</label><input type="text" name="title" maxlength="120" placeholder="Halcyon 2.6 is here" required data-pv="title"></div>
          <div><label>Button text</label><input type="text" name="button_text" maxlength="40" placeholder="Update" data-pv="button"></div></div>
        <label>Message</label><textarea name="body" maxlength="600" placeholder="Faster drawer, new clocks and lyrics under the clock." data-pv="body"></textarea>
        <label>What's new (one per line, shown in the dialog)</label><textarea name="changelog" placeholder="Song lyrics under the clock&#10;Smaller backups&#10;Bug fixes" data-pv="changelog"></textarea>
        <div class="grid g2"><div><label>Picture URL (optional)</label><input type="url" name="image_url" placeholder="https://…/banner.jpg" data-pv="image"></div>
          <div><label>Video URL for the dialog (optional)</label><input type="url" name="video_url" placeholder="https://…/whatsnew.mp4" data-pv="video"></div></div>
        <p class="hint">Or upload one to the <a href="#media">media library</a> below and press <b>Use as picture</b> / <b>Use as video</b>.</p>
        <div class="grid g2"><div><label>Tapping opens</label><select name="tap" data-tap><?php $groups = ['Store & Prime' => ['play', 'prime', 'prime_feature', 'url'], 'Features (lands on the row)' => [], 'Settings pages' => ['settings']];
            foreach (PUSH_TAP_TARGETS as $k => $_) { if (strpos($k, 'f:') === 0) $groups['Features (lands on the row)'][] = $k; elseif (strpos($k, 'p:') === 0) $groups['Settings pages'][] = $k; }
            foreach ($groups as $g => $keys): ?><optgroup label="<?= h($g) ?>"><?php foreach ($keys as $k): [$t, , $since] = PUSH_TAP_TARGETS[$k]; ?><option value="<?= h($k) ?>" data-url="<?= h((string) PUSH_TAP_TARGETS[$k][1]) ?>"><?= h($t) ?><?= $since ? " · v$since+" : '' ?></option><?php endforeach; ?></optgroup><?php endforeach; ?></select>
            <p class="hint">Older app versions that don't know the target are left out automatically.</p></div>
          <div data-tap-url hidden><label>Link</label><input type="url" name="tap_url" placeholder="https://…  or  orion://…"></div>
          <div data-tap-feature hidden><label>Feature name on the sheet</label><input type="text" name="prime_feature" maxlength="60" placeholder="Daily wallpaper"></div></div>
        <label>Who gets it (app version code; the latest release is <?= h((string) (cfg('app_version_code') ?: 25)) ?>)</label>
        <div class="row"><div class="seg"><?php foreach (['all' => 'Everyone', 'older' => 'Older than', 'only' => 'Only', 'newer' => 'This and newer'] as $v => $t): ?><input type="radio" name="versions" id="v-<?= $v ?>" value="<?= $v ?>" <?= $v === 'all' ? 'checked' : '' ?>><label for="v-<?= $v ?>"><?= $t ?></label><?php endforeach; ?></div>
          <input type="number" name="version_n" min="1" max="9999" placeholder="25" style="width:90px"></div>
        <details style="margin-top:14px"><summary>More options</summary>
          <div class="grid g2"><div><label>Notification title (if different)</label><input type="text" name="notification_title" maxlength="120"></div><div><label>Notification text (if different)</label><input type="text" name="notification_body" maxlength="300"></div></div>
          <div class="grid g2"><div><label>Dismiss button</label><input type="text" name="dismiss_text" maxlength="40" placeholder="Later"></div><div><label>Stop showing after</label><input type="datetime-local" name="expires"></div></div>
          <div class="grid g2"><div><label>Campaign id</label><input type="text" name="campaign" maxlength="40" placeholder="New each send"><p class="hint">Same id = a phone that already saw it won't show it again.</p></div>
          <div><label>&nbsp;</label><label class="check"><input type="checkbox" name="wifi_only" value="1"> Download the video on Wi-Fi only</label></div></div>
          <label>Topic</label><input type="text" name="topic" value="updates" pattern="[A-Za-z0-9_.~%-]+"><p class="hint"><code>updates</code> reaches every install; <code>updates_v25</code> only version 25.</p>
        </details>
        <label>Send to</label>
        <div class="row"><div class="seg"><input type="radio" name="send_to" id="s-all" value="topic" checked><label for="s-all">Everyone on the topic</label><input type="radio" name="send_to" id="s-token" value="token"><label for="s-token">One device (FCM token)</label></div></div>
        <div data-token><label>Test device FCM token</label><input type="text" name="token" placeholder="The device's FCM registration token" data-token-input></div>
        <label>When</label>
        <div class="row"><div class="seg"><input type="radio" name="when" id="w-now" value="now" checked><label for="w-now">Send now</label><input type="radio" name="when" id="w-later" value="later"><label for="w-later">Schedule</label></div>
          <input type="datetime-local" name="send_at" data-send-at hidden><input type="hidden" name="send_at_ts" data-send-at-ts></div>
        <p class="row" style="margin-top:16px"><button class="ok" <?= $fcm ? '' : 'disabled' ?> data-send data-busy="Sending the notification">Send to everyone</button><button name="dry" value="1" formnovalidate>Show the request</button></p>
        <?php if ($dryRun): ?><pre class="dry"><?= h($dryRun) ?></pre><?php endif; ?>
      </div>
      <div><div class="phone"><div class="scr"><div class="clock">9:41</div>
        <div class="noti" data-pv-noti><div class="app"><i></i> Halcyon · now</div><b data-o="title">Halcyon 2.6 is here</b><span data-o="body">Faster drawer, new clocks…</span><img data-o="image" hidden alt=""></div>
        <div class="dlg" data-pv-dlg><video data-o="video" muted loop playsinline autoplay hidden></video><b data-o="title">Halcyon 2.6 is here</b><span data-o="body"></span><ul data-o="changelog"></ul><div class="bt"><span class="ghost">Later</span><span data-o="button">Update</span></div></div>
      </div></div><p class="hint" style="text-align:center">Preview</p></div>
    </form>
    <?php if ($fcm): ?>
      <div class="card"><h2>Firebase</h2><p class="hint">Connected to <b><?= h((string) $fcm['project_id']) ?></b> as <?= h((string) $fcm['client_email']) ?>.</p>
        <form method="post"><input type="hidden" name="csrf" value="<?= h($csrf) ?>"><button class="danger" name="act" value="push_key_remove" onclick="return confirm('Remove the Firebase key? Nobody can send until it is uploaded again.')">Remove key</button></form></div>
    <?php endif; ?>
    <?php $sched = push_scheduled(); ?>
    <div class="card"><h2>Scheduled</h2>
      <?php if (!$sched): ?><p class="hint">Nothing scheduled. Pick <b>Schedule</b> under <b>When</b> to send one later.</p><?php else: ?>
      <table class="log"><tr><th>Goes out</th><th>Media</th><th>Title</th><th>To</th><th></th></tr>
        <?php foreach ($sched as $it): $d = (array) $it['data']; ?><tr><td><span data-local-ts="<?= (int) $it['at'] ?>"><?= h(gmdate('Y-m-d H:i', (int) $it['at'])) ?> UTC</span></td>
          <td><?= push_media_cell($d) ?></td>
          <td><b><?= h((string) (($d['title'] ?? '') ?: ($d['notification_title'] ?? ''))) ?></b><br><small style="color:var(--mute)"><?= h(mb_substr((string) ($d['body'] ?? ''), 0, 90)) ?></small></td>
          <td><?= isset($it['target']['token']) ? 'test device' : 'topic ' . h((string) $it['target']['topic']) ?><br><small style="color:var(--mute)">versions <?= h((string) ($it['versions'] ?? 'all')) ?></small></td>
          <td><form method="post" class="row" style="flex-wrap:nowrap"><input type="hidden" name="csrf" value="<?= h($csrf) ?>"><input type="hidden" name="id" value="<?= h((string) $it['id']) ?>">
            <button type="button" class="ghost" data-reuse="<?= h(push_reuse_json($it)) ?>">Reuse</button><button class="ghost" name="act" value="push_sched_now" onclick="return confirm('Send this now?')">Send now</button><button class="ghost danger" name="act" value="push_sched_cancel" onclick="return confirm('Cancel this notification?')">Cancel</button></form></td></tr><?php endforeach; ?>
      </table><?php endif; ?>
      <p class="hint">They go out on time when a cPanel cron job runs every 5 minutes: <code>curl -s <?= h(api_base()) ?>cron.php &gt;/dev/null</code>. Without one they go out with the next site visit or admin page load.</p>
    </div>
    <?php $media = media_list();
      // How many sent or scheduled notifications used each file.
      $mediaUse = [];
      foreach (array_merge($pushLog, push_scheduled()) as $it) foreach (['image_url', 'video_url'] as $k) {
        $u = (string) (($it['data'] ?? [])[$k] ?? '');
        if (preg_match('#/media/([a-z0-9_-]+\.[a-z0-9]+)$#', $u, $mm)) $mediaUse[$mm[1]] = ($mediaUse[$mm[1]] ?? 0) + 1;
      } ?>
    <div class="card" id="media"><h2>Media library</h2>
      <p class="hint">Pictures (JPEG, PNG, WebP, up to 8 MB) and MP4 videos (up to 40 MB) for notifications. They are public at <code><?= h(api_base()) ?>media/</code> so phones can load them.</p>
      <form method="post" enctype="multipart/form-data" class="mup"><input type="hidden" name="csrf" value="<?= h($csrf) ?>"><input type="hidden" name="act" value="media_upload">
        <input type="file" name="media[]" accept="image/jpeg,image/png,image/webp,video/mp4" multiple required> <button class="ok" data-busy="Uploading">Upload</button></form>
      <?php if (!$media): ?><p class="hint">No files yet.</p><?php else: ?>
      <div class="mlib">
        <?php foreach ($media as $mn => [$msize, $mtime, $mlabel, $mkind]): $murl = api_base() . 'media/' . rawurlencode($mn); ?>
        <div class="mi" data-url="<?= h($murl) ?>">
          <?php if ($mkind === 'video'): ?><video src="<?= h('media/' . rawurlencode($mn)) ?>" muted playsinline preload="metadata"></video><?php else: ?><img src="<?= h('media/' . rawurlencode($mn)) ?>" alt="" loading="lazy"><?php endif; ?>
          <b title="<?= h($mlabel) ?>"><?= h($mlabel) ?></b><small><?= $mkind === 'video' ? 'Video' : 'Picture' ?> · <?= $msize >= 1048576 ? number_format($msize / 1048576, 1) . ' MB' : max(1, (int) round($msize / 1024)) . ' KB' ?> · <?= date('M j', $mtime) ?><?= !empty($mediaUse[$mn]) ? ' · <b style="color:var(--ok)">used in ' . $mediaUse[$mn] . '</b>' : '' ?></small>
          <div class="acts">
            <button type="button" class="ok" data-use="<?= $mkind === 'video' ? 'video_url' : 'image_url' ?>"><?= $mkind === 'video' ? 'Use as video' : 'Use as picture' ?></button>
            <button type="button" class="ghost" data-copy-url>Copy link</button>
            <form method="post"><input type="hidden" name="csrf" value="<?= h($csrf) ?>"><input type="hidden" name="file" value="<?= h($mn) ?>"><button class="ghost danger" name="act" value="media_delete" onclick="return confirm('Delete this file? Notifications already sent with it lose their picture.')">Delete</button></form>
          </div>
        </div>
        <?php endforeach; ?>
      </div><?php endif; ?>
    </div>
    <div class="card"><h2>History</h2>
      <?php if (!$pushLog): ?><p class="hint">Nothing sent yet.</p><?php else: ?>
      <table class="log"><tr><th>When</th><th>Media</th><th>Title</th><th>Shown as</th><th>To</th><th></th></tr>
        <?php foreach ($pushLog as $l): $lt = (int) strtotime((string) $l['at']); ?><tr><td style="white-space:nowrap"><span data-local-ts="<?= $lt ?>"><?= h(substr((string) $l['at'], 0, 16)) ?></span></td><td><?= push_media_cell((array) ($l['data'] ?? [])) ?></td><td><b><?= h((string) $l['title']) ?></b><br><small style="color:var(--mute)"><?= h(mb_substr((string) $l['body'], 0, 90)) ?></small></td><td><?= h((string) $l['display']) ?></td><td><?= h((string) $l['to']) ?><br><small style="color:var(--mute)">versions <?= h((string) $l['versions']) ?></small></td>
          <td><button type="button" class="ghost" data-reuse="<?= h(push_reuse_json($l)) ?>">Reuse</button></td></tr><?php endforeach; ?>
      </table>
      <p class="hint"><b>Reuse</b> fills the form above with that notification (a new campaign id, so phones show it again). Ones sent before this update kept only their title and text.</p><?php endif; ?>
    </div>

  <?php elseif ($tab === 'docs'): ?>
    <?= hero('LIVE EDITS', 'Fix the guide.', 'Live.', 'Edit what <a href="https://orionlauncher.space/docs" target="_blank">orionlauncher.space/docs</a> shows, live within a couple of minutes, no rebuild. Text: blank line = new paragraph, <code>- </code> = bullet, <code>**bold**</code>, <code>[text](https://link)</code>.') ?>
    <?php $blocks = docs_blocks(); $editMap = [];
      foreach ($docs['edits'] as $e) $editMap[$e['c'] . "\0" . $e['o']] = $e['t']; ?>
    <form method="post" data-docs-form><input type="hidden" name="csrf" value="<?= h($csrf) ?>"><input type="hidden" name="act" value="docs_save"><input type="hidden" name="edits_json" data-edits-json>
      <div class="savebar"><span class="hint" data-docs-count><?= count($docs['edits']) ?> text edit(s) live<?= $docs['updated'] ? ' · saved ' . h(substr($docs['updated'], 0, 16)) : '' ?></span>
        <a class="btn ghost" href="https://orionlauncher.space/docs" target="_blank" rel="noopener">Open the guide ↗</a><button class="ok" data-busy="Saving the docs">Save docs</button></div>
      <div class="card"><h2>Banner on top of the guide</h2>
        <div class="seg" style="margin-bottom:10px"><?php foreach (['info' => 'Info', 'new' => 'New', 'warn' => 'Heads-up'] as $v => $t): ?><input type="radio" name="banner_tone" id="t-<?= $v ?>" value="<?= $v ?>" <?= $docs['banner']['tone'] === $v ? 'checked' : '' ?>><label for="t-<?= $v ?>"><?= $t ?></label><?php endforeach; ?></div>
        <textarea name="banner" placeholder="Empty = no banner. e.g. **2.6 is out:** lyrics under the clock. [See what's new](#clock-studio)"><?= h($docs['banner']['text']) ?></textarea></div>
      <?php if (!$blocks): ?><div class="card"><p class="hint">Couldn't read the guide. Press <b>Update site</b> under Site (or set <code>site_root</code>), then come back.</p></div><?php endif; ?>
      <div class="docs-ed">
        <aside class="docs-toc"><span class="mono">Chapters</span>
          <?php foreach ($blocks as $cid => $ch): $n = 0; foreach ($ch['blocks'] as [, $t]) if (isset($editMap[$cid . "\0" . $t])) $n++; ?>
            <a href="#ch-<?= h($cid) ?>"><?= h($ch['title']) ?><?php if ($n || trim((string) ($docs['notes'][$cid] ?? '')) !== ''): ?><span class="dot"></span><?php endif; ?></a>
          <?php endforeach; ?></aside>
        <div>
        <?php foreach ($blocks as $cid => $ch): ?>
          <section class="card doc-ch" id="ch-<?= h($cid) ?>"><span class="kick"><i></i><?= h(strtoupper($cid)) ?></span><h2 style="margin-top:10px"><?= h($ch['title']) ?></h2>
            <label>Note on top of this chapter (optional)</label>
            <textarea name="note[<?= h($cid) ?>]" placeholder="New in this chapter, a changed step, a heads-up…" rows="2"><?= h((string) ($docs['notes'][$cid] ?? '')) ?></textarea>
            <?php foreach ($ch['blocks'] as [$tag, $text]): $cur = $editMap[$cid . "\0" . $text] ?? null; ?>
              <div class="blk <?= $cur !== null ? 'is-edited' : '' ?>"><span class="mono tagname"><?= h(['h2' => 'Title', 'h3' => 'Heading', 'h4' => 'Heading', 'p' => 'Text', 'li' => 'List item', 'dt' => 'Term', 'dd' => 'Detail', 'td' => 'Cell', 'th' => 'Header'][$tag] ?? $tag) ?></span>
                <textarea data-c="<?= h($cid) ?>" data-o="<?= h($text) ?>" rows="1"><?= h($cur ?? $text) ?></textarea>
                <button type="button" class="ghost reset" title="Back to the original" data-reset>↺</button></div>
            <?php endforeach; ?>
          </section>
        <?php endforeach; ?>
          <details class="card"><summary>Advanced: find &amp; replace anywhere on the page</summary><p class="hint">One per line: <code>old text =&gt; new text</code>.</p>
            <textarea name="fixes" style="min-height:120px;font-family:var(--mono)" placeholder="60+ styles => 70+ styles"><?php foreach ($docs['fixes'] as $f) echo h($f['find'] . ' => ' . $f['replace']) . "\n"; ?></textarea></details>
        </div>
      </div>
    </form>
    <script>
    (function () {
      var f = document.querySelector('[data-docs-form]'); if (!f) return;
      var fit = function (t) { t.style.height = 'auto'; t.style.height = (t.scrollHeight + 2) + 'px'; };
      var mark = function (t) { t.closest('.blk').classList.toggle('is-edited', t.value.trim() !== t.dataset.o); };
      f.querySelectorAll('textarea[data-o]').forEach(function (t) { fit(t); t.addEventListener('input', function () { fit(t); mark(t); }); });
      f.querySelectorAll('[data-reset]').forEach(function (b) { b.addEventListener('click', function () { var t = b.parentNode.querySelector('textarea'); t.value = t.dataset.o; fit(t); mark(t); }); });
      f.addEventListener('submit', function () {
        var out = [];
        f.querySelectorAll('textarea[data-o]').forEach(function (t) { if (t.value.trim() !== t.dataset.o) out.push({ c: t.dataset.c, o: t.dataset.o, t: t.value.trim() }); });
        f.querySelector('[data-edits-json]').value = JSON.stringify(out);
      });
    })();
    </script>

  <?php elseif ($tab === 'site'): ?>
    <?= hero('WEBSITE', 'Theme it.', 'Ship it.', 'The look of the website and pulling new versions from GitHub.') ?>
    <div class="card"><h2>Festive theme</h2><p class="hint">Visitors only get an on/off button; the theme is chosen here.</p>
      <form method="post" class="row" style="margin-top:10px"><input type="hidden" name="csrf" value="<?= h($csrf) ?>"><input type="hidden" name="act" value="site_theme">
        <select name="festival" style="max-width:320px"><?php foreach (SITE_FESTIVALS as $id => $label): ?><option value="<?= h($id) ?>" <?= $site['festival'] === $id ? 'selected' : '' ?>><?= h($label) ?></option><?php endforeach; ?></select>
        <button class="ok">Save</button></form></div>
    <div class="card"><h2>Halcyon app seasonal effects</h2><p class="hint">Snowfall and snow on the cards and the Halcyon logo in Halcyon Settings (Christmas adds Santa and a tree, New Year confetti and fireworks), plus a snow cap on the Settings icon. Saving sends a silent push, so phones switch at once. People can turn the effects off with the switch next to the search button in Settings.</p>
      <form method="post" class="row" style="margin-top:10px"><input type="hidden" name="csrf" value="<?= h($csrf) ?>"><input type="hidden" name="act" value="app_season">
        <select name="app_season" style="max-width:320px"><?php foreach (APP_SEASONS as $id => $label): ?><option value="<?= h($id) ?>" <?= $site['app_season'] === $id ? 'selected' : '' ?>><?= h($label) ?></option><?php endforeach; ?></select>
        <button class="ok">Save</button></form></div>
    <div class="card"><h2>Update from GitHub</h2>
      <p class="hint">Every push to <code>main</code> builds the site and publishes the <code>hosting</code> branch; these pull it here. Settings, setups, uploads and the docs edits are never touched.</p>
      <form method="post" style="margin-top:12px"><input type="hidden" name="csrf" value="<?= h($csrf) ?>">
        <div class="row" style="margin-bottom:10px"><button class="ok" name="act" value="update_api" data-busy="Updating the API">Update API</button><span class="hint">API: <?= $fmt($inst['api'] ?? null) ?></span></div>
        <div class="row"><button class="ok" name="act" value="update_site" data-busy="Updating the site" <?= cfg('site_root') ? '' : 'disabled' ?>>Update site</button><span class="hint">Site: <?= cfg('site_root') ? $fmt($inst['site'] ?? null) . ' → ' . h((string) cfg('site_root')) : 'set site_root in config.php' ?></span></div>
      </form></div>

  <?php elseif ($tab === 'account'): ?>
    <?= hero('ADMINS', 'The team', 'and the bot.', 'All admins share one password. Telegram alerts go to every admin id listed.') ?>
    <div class="grid g2" style="align-items:start">
      <form method="post" class="card"><h2>Telegram bot</h2><input type="hidden" name="csrf" value="<?= h($csrf) ?>"><input type="hidden" name="act" value="telegram">
        <p class="hint">New setups arrive in Telegram with their screenshots, the file and <b>Approve / Reject</b> buttons. The bot also takes commands: /pending, /theme, /push, /banner, /update, /stats.</p>
        <ol class="hint" style="padding-left:18px"><li>In Telegram, message <b>@BotFather</b> → <code>/newbot</code> → copy the token.</li><li>Each admin opens the new bot and sends <code>/id</code>; it replies with their user id.</li><li>Paste the token and the ids here, then Save.</li></ol>
        <label>Bot token <?= $tg['token'] ? '(saved · leave empty to keep)' : '' ?></label><input type="password" name="token" placeholder="<?= $tg['token'] ? '••••••••' : '123456789:AA…' ?>" autocomplete="off">
        <label>Admin user ids (one per line)</label><textarea name="admins" placeholder="123456789"><?= h(implode("\n", $tg['admins'])) ?></textarea>
        <p class="row" style="margin-top:14px"><button class="ok" data-busy="Connecting the bot">Save & connect</button><button name="test" value="1" data-busy="Connecting and sending a test">Save & send test</button></p>
        <p class="hint">Status: <?= $tg['token'] ? 'connected · ' . count($tg['admins']) . ' admin(s)' : 'off' ?></p>
        <?php if ($tg['token']):
          $wh = tg_api('getWebhookInfo')['result'] ?? [];
          $tgLog = array_slice(data_read('tg-log.json'), 0, 8); ?>
          <div class="hint" style="margin-top:10px;border-top:1px solid var(--line,#2E2E33);padding-top:10px">
            <b>Live from Telegram</b><br>
            Waiting updates: <?= (int) ($wh['pending_update_count'] ?? 0) ?><?= ($wh['url'] ?? '') === '' ? ' · <b style="color:#F56A36">webhook not set — press Save & connect</b>' : '' ?><br>
            <?php if (!empty($wh['last_error_message'])): ?>Last error: <span style="color:#F56A36"><?= h((string) $wh['last_error_message']) ?></span> (<?= h(date('M j, H:i', (int) ($wh['last_error_date'] ?? 0))) ?>)<br><?php endif; ?>
            <?php if ($tgLog): ?><b>Recent bot problems</b><br><?php foreach ($tgLog as $e): ?><span class="mono"><?= h(substr((string) $e['at'], 5, 11)) ?></span> <?= h((string) $e['msg']) ?><br><?php endforeach; ?>
            <?php else: ?>No bot problems logged.<?php endif; ?>
          </div>
        <?php endif; ?></form>
      <form method="post" class="card"><h2>Change password</h2><input type="hidden" name="csrf" value="<?= h($csrf) ?>"><input type="hidden" name="act" value="password">
        <label>Current password</label><input type="password" name="current" required autocomplete="current-password">
        <label>New password (12+ characters)</label><input type="password" name="new" minlength="12" required autocomplete="new-password">
        <label>New password again</label><input type="password" name="again" minlength="12" required autocomplete="new-password">
        <p style="margin-top:14px"><button class="ok">Change</button></p>
        <p class="hint">Tell the other admins the new one. Sessions end after 2 hours idle.</p></form>
    </div>
  <?php endif; ?>
  </main>
</div>
<script src="render/admin-render.js?v=<?= $renderVer ?>"></script>
<script>
(function () {
  // Live preview of the push
  var f = document.querySelector('[data-push-form]');
  if (f) {
    var q = function (s) { return f.querySelectorAll(s); };
    var val = function (n) { var e = f.querySelector('[data-pv="' + n + '"]'); return e ? e.value.trim() : ''; };
    var upd = function () {
      var d = (f.querySelector('input[name=display]:checked') || {}).value;
      f.querySelector('[data-pv-noti]').hidden = d === 'dialog';
      f.querySelector('[data-pv-dlg]').hidden = d === 'notification';
      q('[data-o=title]').forEach(function (e) { e.textContent = val('title') || 'Title'; });
      q('[data-o=body]').forEach(function (e) { e.textContent = val('body'); });
      q('[data-o=button]').forEach(function (e) { e.textContent = val('button') || 'Update'; });
      var ul = f.querySelector('[data-o=changelog]'); ul.innerHTML = '';
      val('changelog').split('\n').filter(Boolean).forEach(function (l) { var li = document.createElement('li'); li.textContent = l; ul.appendChild(li); });
      var img = f.querySelector('[data-o=image]'); var u = val('image'); img.hidden = !/^https:\/\//.test(u); if (!img.hidden) img.src = u;
      var test = f.querySelector('#s-token').checked;
      f.querySelector('[data-token]').hidden = !test;
      f.querySelector('[data-token-input]').required = test;
      var later = f.querySelector('#w-later').checked, at = f.querySelector('[data-send-at]');
      at.hidden = !later; at.required = later;
      var ts = later && at.value ? Math.round(new Date(at.value).getTime() / 1000) : '';
      f.querySelector('[data-send-at-ts]').value = ts;
      var b = f.querySelector('[data-send]');
      b.textContent = later ? (test ? 'Schedule for that device' : 'Schedule for everyone') : (test ? 'Send to that device' : 'Send to everyone');
      f.querySelector('[data-tap-url]').hidden = f.querySelector('[data-tap]').value !== 'url';
      f.querySelector('[data-tap-feature]').hidden = f.querySelector('[data-tap]').value !== 'prime_feature';
      var vid = f.querySelector('[data-o=video]'); var vu = val('video'); vid.hidden = !/^https:\/\//.test(vu); if (!vid.hidden && vid.getAttribute('src') !== vu) vid.src = vu;
      // The library files the form is using (picked there, or brought back by Reuse).
      var used = [val('image'), vu];
      document.querySelectorAll('.mi').forEach(function (m) { m.classList.toggle('sel', used.indexOf(m.dataset.url) >= 0); });
    };
    f.addEventListener('input', upd); f.addEventListener('change', upd); upd();
    f.addEventListener('submit', function (e) {
      if (e.submitter && e.submitter.name === 'dry') return;
      var later = f.querySelector('#w-later').checked;
      if (!f.querySelector('#s-token').checked && !confirm(later ? 'Schedule this for everyone who has Halcyon?' : 'Send this to everyone who has Halcyon?')) e.preventDefault();
    });
    var tok = f.querySelector('[data-token-input]');
    tok.value = localStorage.getItem('orion-admin-token') || '';
    tok.addEventListener('change', function () { localStorage.setItem('orion-admin-token', tok.value.trim()); });
  }
  // Reuse: a sent or scheduled notification back in the form, to send again or change. The
  // campaign id is left empty so phones that showed the first one show this one too.
  document.querySelectorAll('[data-reuse]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!f) return;
      var r = JSON.parse(b.dataset.reuse), d = r.data || {}, fm = r.form || {};
      // Pushes from before the history kept everything have only their title and text.
      var note = f.querySelector('[data-reuse-note]');
      note.hidden = false;
      note.innerHTML = d.type ? 'Filled from “' + (d.title || d.notification_title || 'that notification').replace(/</g, '&lt;') + '”. Change anything, then send or schedule it.'
        : '<b>Only the title and text came back.</b> This one was sent before the history kept every field, so add the button, picture, what\'s new and tap target again. Notifications sent from now on come back whole.';
      var set = function (n, v) { var e = f.querySelector('[name="' + n + '"]'); if (e && v != null) e.value = v; };
      var radio = function (n, v) { var e = v && f.querySelector('input[name="' + n + '"][value="' + v + '"]'); if (e) e.checked = true; };
      ['title', 'body', 'button_text', 'image_url', 'video_url', 'notification_title', 'notification_body', 'dismiss_text'].forEach(function (k) { set(k, d[k] || ''); });
      var cl = []; try { cl = d.changelog ? JSON.parse(d.changelog) : []; } catch (e) {}
      set('changelog', cl.join('\n'));
      set('campaign', '');
      radio('display', d.display || 'both');
      var wifi = f.querySelector('[name="wifi_only"]'); if (wifi) wifi.checked = d.wifi_only === 'true';
      // Where a tap goes: the form's own choice, else worked out from the link that was sent.
      var tap = fm.tap, sel = f.querySelector('[data-tap]');
      if (!tap && d.button_url) {
        var hit = [].slice.call(sel.options).find(function (o) { return o.dataset.url && o.dataset.url === d.button_url; });
        tap = hit ? hit.value : (/^orion:\/\/prime\?feature=/.test(d.button_url) ? 'prime_feature' : 'url');
        if (tap === 'prime_feature') fm.prime_feature = decodeURIComponent(d.button_url.split('feature=')[1] || '');
        if (tap === 'url') fm.tap_url = d.button_url;
      }
      if (tap && sel.querySelector('option[value="' + tap + '"]')) sel.value = tap; else sel.value = 'play';
      set('tap_url', fm.tap_url || ''); set('prime_feature', fm.prime_feature || '');
      radio('versions', fm.versions || 'all'); set('version_n', fm.version_n || '');
      if (fm.topic) set('topic', fm.topic);
      set('expires', '');
      radio('when', 'now');
      f.dispatchEvent(new Event('change', { bubbles: true })); f.dispatchEvent(new Event('input', { bubbles: true }));
      f.scrollIntoView({ behavior: 'smooth', block: 'start' });
      var t = f.querySelector('[name="title"]'); if (t) setTimeout(function () { t.focus({ preventScroll: true }); }, 400);
    });
  });
  // Media library: fill the composer's picture / video field, or copy a file's link.
  document.querySelectorAll('.mi').forEach(function (m) {
    var use = m.querySelector('[data-use]');
    use.addEventListener('click', function () {
      var inp = f && f.querySelector('input[name="' + use.dataset.use + '"]');
      if (!inp) return;
      inp.value = m.dataset.url; inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.scrollIntoView({ block: 'center' }); inp.focus();
    });
    m.querySelector('[data-copy-url]').addEventListener('click', function (e) {
      var b = e.currentTarget;
      navigator.clipboard.writeText(m.dataset.url).then(function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy link'; }, 1500); }, function () { prompt('Link', m.dataset.url); });
    });
  });
  // Scheduled times in this browser's time zone.
  document.querySelectorAll('[data-local-ts]').forEach(function (e) {
    var d = new Date(Number(e.dataset.localTs) * 1000);
    e.textContent = d.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  });
  // Setup cards open their detail
  // Share preview: the poster loads when its section is opened; Copy puts it on the clipboard as a
  // PNG (the only picture type browsers copy).
  document.querySelectorAll('[data-poster]').forEach(function (d) {
    var img = d.querySelector('img.poster'), note = d.querySelector('[data-poster-note]');
    d.addEventListener('toggle', function () { if (d.open && !img.getAttribute('src')) img.src = img.dataset.src; });
    d.querySelector('[data-copy-poster]').addEventListener('click', function () {
      if (!img.getAttribute('src')) img.src = img.dataset.src;
      // The write starts right in the click, with the picture still to come: browsers only let a
      // click copy, and not once it has waited for something.
      var fail = function () { note.textContent = 'Couldn\'t copy here: use Download.'; };
      var png = img.decode().then(function () {
        var c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
        c.getContext('2d').drawImage(img, 0, 0);
        return new Promise(function (r) { c.toBlob(r, 'image/png'); });
      });
      try {
        navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
          .then(function () { note.textContent = 'Copied. Paste it into a post or chat.'; }, fail);
      } catch (e) { fail(); }
    });
  });
  // Post on X: a fresh wording each time, the setup's features and hashtags, and its link (X
  // counts any link as 23 characters).
  document.querySelectorAll('[data-xpost]').forEach(function (d) {
    var m = JSON.parse(d.dataset.xpost), ta = d.querySelector('[data-x-text]'), note = d.querySelector('[data-x-note]');
    var pick = function (a) { return a[Math.floor(Math.random() * a.length)]; };
    var shuffled = function (a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
    var tagOf = function (t) { return '#' + String(t).replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join(''); };
    function make() {
      var t = m.title || 'a new setup', by = m.author ? ' by ' + m.author : '';
      var facts = shuffled(m.facts || []).slice(0, 3).map(function (f) { return f.toLowerCase(); });
      var bullet = pick(['→ ', '• ', '✦ ', '▸ ']);
      var list = facts.map(function (f) { return bullet + f; }).join('\n');
      var what = m.look ? 'look' : 'setup';
      var lines = pick([
        ['New in Halcyon Setups: “' + t + '”' + by + ' ✨', list, 'One tap and your phone looks like this.'],
        ['Your home screen, but better. “' + t + '”' + by + '.', list, 'Free to apply in Halcyon Launcher.'],
        ['Fresh ' + what + ' just dropped: ' + t + by + ' 📱', list],
        ['Steal this ' + what + ' 👀 “' + t + '”' + by, list, 'Opens straight in Halcyon Launcher.'],
        ['Home screen inspo of the day: ' + t + by, list],
        ['Bored of your home screen? Try “' + t + '”' + by + '.', list, 'Whole ' + what + ' in one file, free on Halcyon Launcher.'],
        ['“' + t + '”' + by + ' is live on Halcyon Setups 🚀', list],
        ['This one is clean. ' + t + by + ' ✨', list, 'Grab it free and make it yours.'],
      ]).filter(Boolean);
      var base = ['#OrionLauncher'];
      var own = (m.tags || []).slice(0, 2).map(tagOf).filter(function (h) { return h.length > 2; });
      var pool = shuffled(['#AndroidSetup', '#HomeScreen', '#AndroidCustomization', '#Android', '#HomescreenSetup', '#AndroidTheme', '#Minimalist', '#Homescreen']);
      var tags = base.concat(own, pool).filter(function (h, i, a) { return a.indexOf(h) === i; }).slice(0, 5);
      var text = lines.join('\n\n');
      var tail = '\n\n' + (m.link ? m.link + '\n\n' : '') + tags.join(' ');
      // Keep it inside 280 (a link counts as 23): drop hashtags, then features, if it runs over.
      var count = function (s) { return [...s.replace(m.link || '\u0000', 'x'.repeat(23))].length; };
      while (count(text + tail) > 280 && tags.length > 2) { tags.pop(); tail = '\n\n' + (m.link ? m.link + '\n\n' : '') + tags.join(' '); }
      if (count(text + tail) > 280) text = lines[0];
      ta.value = text + tail;
      note.textContent = count(ta.value) + ' / 280';
    }
    d.addEventListener('toggle', function () { if (d.open && !ta.value) make(); });
    ta.addEventListener('input', function () { note.textContent = [...ta.value.replace(m.link || '\u0000', 'x'.repeat(23))].length + ' / 280'; });
    d.querySelector('[data-x-shuffle]').addEventListener('click', make);
    d.querySelector('[data-x-copy]').addEventListener('click', function () {
      navigator.clipboard.writeText(ta.value).then(function () { note.textContent = 'Copied.'; }, function () { ta.select(); note.textContent = 'Press Ctrl+C to copy.'; });
    });
    d.querySelector('[data-x-post]').addEventListener('click', function () {
      window.open('https://x.com/intent/post?text=' + encodeURIComponent(ta.value), '_blank', 'noopener');
    });
  });
  document.querySelectorAll('[data-open]').forEach(function (c) { c.addEventListener('click', function () { var d = document.getElementById(c.dataset.open); if (d) d.showModal(); }); });
  document.querySelectorAll('dialog.sd').forEach(function (d) {
    d.querySelector('[data-close]').addEventListener('click', function () { d.close(); });
    d.addEventListener('click', function (e) { if (e.target === d) d.close(); });
  });
  // Home / drawer in each setup's phone
  document.querySelectorAll('.feat-media').forEach(function (m) {
    var dev = m.querySelector('[data-dev]');
    m.querySelectorAll('.sw button').forEach(function (b) { b.addEventListener('click', function () {
      dev.classList.toggle('show-drawer', b.dataset.v === 'drawer');
      m.querySelectorAll('.sw button').forEach(function (x) { x.classList.toggle('on', x === b); });
    }); });
    var y0 = 0;
    dev.addEventListener('pointerdown', function (e) { y0 = e.clientY; });
    dev.addEventListener('pointerup', function (e) { var dy = e.clientY - y0; if (Math.abs(dy) > 30 && dev.classList.contains('has-drawer')) { var v = dy < 0 ? 'drawer' : 'home'; var b = m.querySelector('.sw [data-v=' + v + ']'); if (b) b.click(); } });
  });
  var CSRF = <?= json_encode($csrf) ?>;
  // Each setup drawn from its own file (render/admin-render.js, the site's renderer): home and
  // drawer with sample apps, as the setups page shows them. Drawn when the card comes into view.
  var fill = function (card) {
    if (card.dataset.drawn || !window.OrionRender) return;
    card.dataset.drawn = '1';
    var dlg = document.getElementById(card.dataset.open);
    var all = [card, dlg].filter(Boolean);
    window.OrionRender(card.dataset.render).then(function (s) {
      if (!card.dataset.shots) {
        // No drawn pictures kept for this one yet: keep these, for its share poster and the bot.
        var fd = new FormData();
        fd.append('csrf', CSRF); fd.append('act', 'save_shots'); fd.append('name', card.dataset.name);
        if (card.dataset.pending) fd.append('pending', '1');
        fd.append('home', s.home); fd.append('drawer', s.drawer);
        fetch('admin.php', { method: 'POST', body: fd, credentials: 'same-origin' }).catch(function () {});
        card.dataset.shots = '1';
      }
      all.forEach(function (root) {
        root.querySelectorAll('[data-r]').forEach(function (img) { img.src = s[img.dataset.r]; });
        root.querySelectorAll('[data-r-wait]').forEach(function (w) { w.remove(); });
      });
    }).catch(function () {
      all.forEach(function (root) { root.querySelectorAll('[data-r-wait]').forEach(function (w) { w.textContent = 'Could not draw this file'; }); });
    });
  };
  var cards = document.querySelectorAll('.sc[data-render]');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); fill(e.target); } }); }, { rootMargin: '300px' });
    cards.forEach(function (c) { io.observe(c); c.addEventListener('click', function () { fill(c); }); });
  } else cards.forEach(fill);
  // Filter live setups
  var flt = document.querySelector('[data-filter]');
  if (flt) flt.addEventListener('input', function () {
    var t = flt.value.toLowerCase();
    document.querySelectorAll('#live .sc[data-item]').forEach(function (el) { el.hidden = t && el.dataset.item.indexOf(t) < 0; });
  });
  // Browser notifications for new setups, while any admin page is open
  var btn = document.querySelector('[data-notify-on]'), st = document.querySelector('[data-notify-state]');
  var can = 'Notification' in window;
  var show = function () { if (st) st.textContent = !can ? 'Not supported in this browser.' : Notification.permission === 'granted' ? 'On for this browser.' : Notification.permission === 'denied' ? 'Blocked: allow notifications for this site in the browser settings.' : ''; if (btn) btn.hidden = can && Notification.permission === 'granted'; };
  if (btn) btn.addEventListener('click', function () { if (can) Notification.requestPermission().then(show); });
  show();
  if (can && Notification.permission === 'granted') {
    var seen = +(localStorage.getItem('orion-admin-newest') || 0);
    var poll = function () {
      fetch('admin.php?poll=1', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (d) {
        if (d.newest > seen) {
          if (seen) { var n = new Notification('New Halcyon setup waiting', { body: d.pending + ' setup(s) waiting for review. Tap to review.', tag: 'orion-setups' }); n.onclick = function () { window.focus(); location.href = 'admin.php?tab=setups'; }; }
          seen = d.newest; localStorage.setItem('orion-admin-newest', String(seen));
        }
      }).catch(function () {});
    };
    poll(); setInterval(poll, 60000);
  }
})();
</script>
<div class="busy" hidden data-busy-box role="alertdialog" aria-live="assertive"><div class="box"><div class="spin"></div><b data-busy-title>Working…</b><p data-busy-step>Please keep this page open.</p><div class="bar"><i></i></div></div></div>
<script>
(function () {
  // A loading dialog for slow actions (updates, sends), shown on submit with what is happening.
  var box = document.querySelector('[data-busy-box]');
  if (!box) return;
  var steps = {
    update: ['Asking GitHub for the latest build…', 'Comparing every file with what is here…', 'Downloading only the changed files…', 'Putting the new files in place…', 'Almost done…'],
    other: ['Working…', 'Still working…']
  };
  var clicked = null;
  document.addEventListener('click', function (e) { var b = e.target.closest('button[data-busy]'); clicked = b || clicked; }, true);
  document.addEventListener('submit', function (e) {
    var b = e.submitter || clicked;
    clicked = null;
    if (!b || !b.dataset.busy) return;
    // Runs after other submit handlers (the "send to everyone?" confirm), only if the submit goes ahead.
    setTimeout(function () {
      if (e.defaultPrevented) return;
      var list = /update/i.test(b.value || '') ? steps.update : steps.other;
      box.querySelector('[data-busy-title]').textContent = b.dataset.busy + '…';
      var i = 0, step = box.querySelector('[data-busy-step]');
      step.textContent = list[0] + ' Please keep this page open.';
      box.hidden = false;
      var t = setInterval(function () { i = Math.min(i + 1, list.length - 1); step.textContent = list[i]; if (i === list.length - 1) clearInterval(t); }, 2600);
    }, 0);
  });
  window.addEventListener('pageshow', function () { box.hidden = true; });
})();
</script>
<?php endif; ?>
</body>
</html>
