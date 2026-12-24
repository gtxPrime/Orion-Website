<?php
/*
 * tg.php → the Telegram bot's webhook (set from admin.php → Account → Telegram bot).
 * Only Telegram (secret header) can call it, and only the admin ids listed can use it.
 * Buttons: ap:/rj:/td:<setup id> approve, reject, take down · th:<theme> · ps:<draft> / px:<draft> push.
 */
declare(strict_types=1);
require __DIR__ . '/lib.php';

$t = tg_settings();
if ($t['token'] === '' || !hash_equals($t['secret'], (string) ($_SERVER['HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN'] ?? ''))) {
    http_response_code(403);
    exit;
}
$u = json_decode((string) file_get_contents('php://input'), true) ?: [];

// Answer Telegram at once (it retries slow webhooks); the work runs after.
ignore_user_abort(true);
@set_time_limit(600);
http_response_code(200);
header('Content-Type: application/json');
if (function_exists('fastcgi_finish_request')) { echo '{}'; fastcgi_finish_request(); }
elseif (function_exists('litespeed_finish_request')) { echo '{}'; litespeed_finish_request(); }
else {
    // No finish_request: close the connection by hand so Telegram isn't kept waiting.
    while (ob_get_level()) ob_end_clean();
    header('Connection: close');
    header('Content-Length: 2');
    echo '{}';
    flush();
}

// Telegram re-sends an update it thinks failed: do each one once.
$uid = (int) ($u['update_id'] ?? 0);
if ($uid) {
    $seen = data_read('tg-seen.json');
    if (in_array($uid, $seen, true)) exit;
    $seen[] = $uid;
    data_write('tg-seen.json', array_slice($seen, -200));
}

$isAdmin = fn(int $id) => in_array($id, $t['admins'], true);
$say = fn(int $chat, string $text, array $extra = []) => tg_api('sendMessage', ['chat_id' => $chat, 'text' => $text, 'parse_mode' => 'HTML', 'disable_web_page_preview' => true] + $extra);

/* ---------- Buttons ---------- */
if (isset($u['callback_query'])) {
    $q = $u['callback_query'];
    $from = (int) ($q['from']['id'] ?? 0);
    $who = tg_esc(trim(($q['from']['first_name'] ?? '') . ' ' . ($q['from']['last_name'] ?? '')) ?: 'an admin');
    $data = (string) ($q['data'] ?? '');
    $chat = (int) ($q['message']['chat']['id'] ?? 0);
    $mid = (int) ($q['message']['message_id'] ?? 0);
    if (!$isAdmin($from)) { tg_api('answerCallbackQuery', ['callback_query_id' => $q['id'], 'text' => 'Not an admin.']); exit; }
    [$kind, $arg] = array_pad(explode(':', $data, 2), 2, '');
    $result = '';
    if ($kind === 'pz') {
        tg_api('answerCallbackQuery', ['callback_query_id' => $q['id'], 'text' => push_click($chat, $arg, $who)]);
        exit;
    }
    if ($kind === 'pg') {
        [$text, $kb] = pending_page((int) $arg);
        tg_api('editMessageText', ['chat_id' => $chat, 'message_id' => $mid, 'text' => $text, 'parse_mode' => 'HTML', 'reply_markup' => $kb]);
        tg_api('answerCallbackQuery', ['callback_query_id' => $q['id']]);
        exit;
    }
    if ($kind === 'vw') {
        $found = preg_match('/^[a-f0-9]{12}$/', $arg) ? find_setup($arg) : null;
        tg_api('answerCallbackQuery', ['callback_query_id' => $q['id'], 'text' => $found && $found[0] === dir_pending() ? 'Opening…' : 'Already handled.']);
        if ($found && $found[0] === dir_pending()) notify_admin_chat($chat, $found[1]);
        exit;
    }
    if (in_array($kind, ['ap', 'rj', 'td'], true)) {
        $found = preg_match('/^[a-f0-9]{12}$/', $arg) ? find_setup($arg) : null;
        $result = $found ? setup_decide(['ap' => 'approve', 'rj' => 'reject', 'td' => 'remove'][$kind], $found[1]) : 'Already handled (it is no longer there).';
        $icon = ['ap' => '✅', 'rj' => '🗑', 'td' => '⬇️'][$kind];
        $orig = (string) ($q['message']['caption'] ?? $q['message']['text'] ?? '');
        $line = "\n\n$icon " . tg_esc($result) . " — $who";
        $field = isset($q['message']['caption']) ? 'editMessageCaption' : 'editMessageText';
        tg_api($field, ['chat_id' => $chat, 'message_id' => $mid, ($field === 'editMessageCaption' ? 'caption' : 'text') => tg_esc($orig) . $line, 'parse_mode' => 'HTML']);
    } elseif ($kind === 'th' && array_key_exists($arg, SITE_FESTIVALS)) {
        save_site_settings(['festival' => $arg] + site_settings());
        $result = 'Site theme: ' . SITE_FESTIVALS[$arg];
        tg_api('editMessageText', ['chat_id' => $chat, 'message_id' => $mid, 'text' => "🎨 $result (by $who). Visitors see it within a few minutes.", 'parse_mode' => 'HTML']);
    } elseif ($kind === 'ps' || $kind === 'px') {
        $drafts = data_read('tg-drafts.json');
        $d = $drafts[$arg] ?? null;
        unset($drafts[$arg]);
        data_write('tg-drafts.json', $drafts);
        if (!$d) { $result = 'That draft is gone (already sent or cancelled).'; }
        elseif ($kind === 'px') { $result = 'Cancelled.'; }
        else {
            try {
                fcm_send(['topic' => 'updates'], $d);
                $log = data_read('push-log.json');
                array_unshift($log, ['at' => date('c'), 'to' => 'topic updates (Telegram)', 'title' => $d['title'], 'body' => $d['body'], 'display' => $d['display'], 'versions' => 'all', 'id' => '']);
                data_write('push-log.json', array_slice($log, 0, 60));
                $result = 'Sent to everyone. Phones get it within a minute or two.';
            } catch (Throwable $e) { $result = 'Not sent: ' . $e->getMessage(); }
        }
        tg_api('editMessageText', ['chat_id' => $chat, 'message_id' => $mid, 'text' => tg_esc((string) ($q['message']['text'] ?? '')) . "\n\n📣 " . tg_esc($result) . " — $who", 'parse_mode' => 'HTML']);
    }
    tg_api('answerCallbackQuery', ['callback_query_id' => $q['id'], 'text' => mb_substr($result ?: 'Done', 0, 190)]);
    exit;
}

/* ---------- Commands ---------- */
$m = $u['message'] ?? null;
if (!$m) exit;
$chat = (int) ($m['chat']['id'] ?? 0);
$from = (int) ($m['from']['id'] ?? 0);
$text = trim((string) ($m['text'] ?? ''));
if ($isAdmin($from) && !str_starts_with($text, '/') && (push_state($chat)['await'] ?? '') !== '') {
    push_input($chat, $m);
    exit;
}
if (!preg_match('#^/([a-z]+)(?:@\w+)?\s*(.*)$#s', $text, $mm)) {
    if ($isAdmin($from)) $say($chat, 'Send /help to see what I can do.');
    exit;
}
[$cmd, $arg] = [$mm[1], trim($mm[2])];

if ($cmd === 'id' || $cmd === 'start') {
    $say($chat, "Your Telegram user id: <code>$from</code>" . ($isAdmin($from) ? "\nYou're an admin. Send /help." : "\nAsk a Halcyon admin to add it in admin.php → Account → Telegram bot."));
    exit;
}
if (!$isAdmin($from)) { $say($chat, 'This bot is for Halcyon admins only.'); exit; }

switch ($cmd) {
    case 'help':
        $say($chat, "<b>Halcyon admin bot</b>\n"
            . "New setups arrive here by themselves, with Approve / Reject.\n\n"
            . "/pending — setups waiting\n/live — latest live setups (take down)\n/stats — counts, theme, versions\n"
            . "/theme — pick the festive theme\n/push — compose a notification for Halcyon: title, message, picture or video, button, what it opens, versions, Wi-Fi only, expiry; test on one phone, then send to everyone\n"
            . "/banner text — docs banner (<code>/banner off</code> removes it)\n/update api · /update site — pull the latest from GitHub\n/id — your user id");
        break;

    case 'pending':
        [$text, $kb] = pending_page(0);
        $say($chat, $text, $kb ? ['reply_markup' => $kb] : []);
        break;

    case 'live':
        $list = array_slice(array_keys(setup_files(dir_files())), 0, 10);
        if (!$list) { $say($chat, 'Nothing live yet.'); break; }
        foreach ($list as $n) {
            $l = listing_of(dir_files() . "/$n");
            $id = preg_match('/--([a-f0-9]{12})\./', $n, $x) ? $x[1] : '';
            $say($chat, '<b>' . tg_esc((string) ($l['title'] ?? $n)) . '</b> by @' . tg_esc((string) ($l['author'] ?? '?')),
                ['reply_markup' => ['inline_keyboard' => [[['text' => '⬇️ Take down', 'callback_data' => "td:$id"]]]]]);
        }
        break;

    case 'stats':
        $inst = installed_version();
        $log = data_read('push-log.json');
        $say($chat, "📊 <b>Halcyon</b>\nWaiting: " . count(setup_files(dir_pending())) . "\nLive: " . count(setup_files(dir_files()))
            . "\nTheme: " . tg_esc(SITE_FESTIVALS[site_settings()['festival']])
            . "\nPushes sent: " . count($log) . ($log ? ' (last: ' . tg_esc((string) $log[0]['title']) . ')' : '')
            . "\nFirebase: " . (fcm_key() ? 'connected' : 'no key yet')
            . "\nAPI: " . tg_esc(substr((string) ($inst['api']['commit'] ?? 'never'), 0, 7)) . ' · Site: ' . tg_esc(substr((string) ($inst['site']['commit'] ?? 'never'), 0, 7)));
        break;

    case 'theme':
        $rows = [];
        $cur = site_settings()['festival'];
        foreach (SITE_FESTIVALS as $id => $label) $rows[] = [['text' => ($id === $cur ? '● ' : '') . $label, 'callback_data' => "th:$id"]];
        $say($chat, 'Pick the site theme:', ['reply_markup' => ['inline_keyboard' => $rows]]);
        break;

    case 'push':
        $d = push_draft_new();
        if ($arg !== '') {
            $parts = array_map('trim', explode('|', $arg, 3));
            $d['title'] = mb_substr($parts[0], 0, 120);
            $d['body'] = mb_substr($parts[1] ?? '', 0, 600);
            $d['changelog'] = array_slice(array_values(array_filter(array_map('trim', explode(';', $parts[2] ?? '')))), 0, 12);
        }
        if (!fcm_key()) $say($chat, '⚠️ No Firebase key on the server yet: upload it in admin.php → Notifications before sending.');
        push_save($chat, ['d' => $d, 'await' => '', 'mid' => 0] + push_state($chat));
        push_show($chat, true);
        break;

    case 'banner':
        $docs = data_read('docs.json');
        $off = $arg === '' || strtolower($arg) === 'off';
        $docs['banner'] = ['text' => $off ? '' : mb_substr($arg, 0, 2000), 'tone' => $docs['banner']['tone'] ?? 'info'];
        $docs['updated'] = date('c');
        data_write('docs.json', $docs);
        $say($chat, $off ? 'Docs banner removed.' : 'Docs banner set. It shows on /docs within a couple of minutes.');
        break;

    case 'update':
        if (!in_array($arg, ['api', 'site'], true)) { $say($chat, 'Use <code>/update api</code> or <code>/update site</code>.'); break; }
        $say($chat, "Updating the $arg from GitHub…");
        $say($chat, tg_esc(run_update($arg)));
        break;

    default:
        $say($chat, 'Unknown command. Send /help.');
}

/** The waiting setups as buttons, 8 a page, with ◀ ▶. Returns [text, keyboard or []]. */
function pending_page(int $page): array
{
    $list = array_keys(setup_files(dir_pending()));
    if (!$list) return ['Nothing waiting. 🎉', []];
    $pages = (int) ceil(count($list) / 8);
    $page = max(0, min($page, $pages - 1));
    $rows = [];
    foreach (array_slice($list, $page * 8, 8) as $i => $n) {
        $l = listing_of(dir_pending() . "/$n");
        $id = preg_match('/--([a-f0-9]{12})\.(orion|odock)$/', $n, $m) ? $m[1] : '';
        $kind = substr($n, -6) === '.odock' ? '🎨' : '📱';
        $label = $kind . ' ' . mb_substr((string) ($l['title'] ?? $n), 0, 34) . ' · @' . mb_substr((string) ($l['author'] ?? '?'), 0, 18);
        $rows[] = [['text' => $label, 'callback_data' => "vw:$id"]];
    }
    $nav = [];
    if ($page > 0) $nav[] = ['text' => '◀ Back', 'callback_data' => 'pg:' . ($page - 1)];
    if ($pages > 1) $nav[] = ['text' => ($page + 1) . " / $pages", 'callback_data' => "pg:$page"];
    if ($page < $pages - 1) $nav[] = ['text' => 'Next ▶', 'callback_data' => 'pg:' . ($page + 1)];
    if ($nav) $rows[] = $nav;
    $rows[] = [['text' => '↻ Refresh', 'callback_data' => "pg:$page"]];
    $text = '🕓 <b>' . count($list) . ' setup' . (count($list) === 1 ? '' : 's') . " waiting</b>
Tap one to see it with Approve / Reject.
📱 .halcyon whole setup · 🎨 .hdock look";
    return [$text, ['inline_keyboard' => $rows]];
}

/** One waiting setup to one chat (same as the automatic alert). */
function notify_admin_chat(int $chat, string $name): void
{
    tg_send_setup($chat, $name);
}

/* ---------- Push composer ----------
 * /push shows one card with the draft and a button per option. A field button asks for
 * the value; the admin's next message (text, or a photo / video for the picture and video)
 * fills it and the card comes back at the bottom of the chat. State per chat in data/tg-push.json.
 */

function push_state(int $chat): array
{
    $all = data_read('tg-push.json');
    return $all[(string) $chat] ?? [];
}

function push_save(int $chat, ?array $st): void
{
    $all = data_read('tg-push.json');
    if ($st === null) unset($all[(string) $chat]);
    else $all[(string) $chat] = $st + ['at' => time()];
    data_write('tg-push.json', $all);
}


function push_card(array $st): array
{
    $d = $st['d'];
    [, $ver] = push_data($d);
    $tap = PUSH_TAP_TARGETS[$d['tap']][0] ?? '?';
    $e = fn($v) => $v === '' ? '<i>—</i>' : tg_esc((string) $v);
    $text = "📣 <b>Notification draft</b>\n\n"
        . '<b>' . $e($d['title']) . "</b>\n" . $e($d['body'])
        . ($d['changelog'] ? "\n• " . implode("\n• ", array_map('tg_esc', $d['changelog'])) : '')
        . "\n\nShows as: " . PUSH_DISPLAY[$d['display']]
        . "\nPicture: " . ($d['image_url'] !== '' ? '<a href="' . tg_esc($d['image_url']) . '">set</a>' : '—')
        . ' · Video: ' . ($d['video_url'] !== '' ? '<a href="' . tg_esc($d['video_url']) . '">set</a>' : '—')
        . "\nButton: " . $e($d['button_text'] ?: 'Update') . ' → ' . tg_esc($tap) . ($d['tap_arg'] !== '' && in_array($d['tap'], ['url', 'prime_feature'], true) ? ' (' . tg_esc($d['tap_arg']) . ')' : '')
        . ($d['dismiss_text'] !== '' ? ' · Dismiss: ' . tg_esc($d['dismiss_text']) : '')
        . "\nVersions: $ver · Wi-Fi only: " . ($d['wifi_only'] ? 'on' : 'off') . ' · Expires: ' . ($d['expires'] ? "{$d['expires']} day(s)" : 'never')
        . "\nCampaign: <code>" . tg_esc($d['campaign']) . '</code>' . (!empty($st['test_token']) ? ' · test phone saved' : '');
    $b = fn($t, $a) => ['text' => $t, 'callback_data' => "pz:$a"];
    $kb = [
        [$b('✏️ Title', 'f:title'), $b('✏️ Message', 'f:body')],
        [$b("📝 What's new", 'f:changelog'), $b('🔁 ' . explode(' ', PUSH_DISPLAY[$d['display']], 2)[0] . ' Shows as', 'disp')],
        [$b('🖼 Picture', 'f:image_url'), $b('🎬 Video', 'f:video_url')],
        [$b('🔘 Button text', 'f:button_text'), $b('👆 Opens…', 'tap')],
        [$b('📱 Versions', 'ver'), $b('📶 Wi-Fi ' . ($d['wifi_only'] ? 'on' : 'off'), 'wifi'), $b('⏳ Expiry', 'exp')],
        [$b('✖️ Dismiss text', 'f:dismiss_text'), $b('🧹 Clear media', 'clr')],
        [$b('🧪 Test on my phone', 'test'), $b('🚀 Send to everyone', 'send')],
        [$b('🗑 Discard', 'x')],
    ];
    return [$text, ['inline_keyboard' => $kb]];
}

/** Show the card: edit it in place, or (fresh) drop the old one and post it at the bottom. */
function push_show(int $chat, bool $fresh, ?array $kb = null, string $text = ''): void
{
    $st = push_state($chat);
    if (!$st) return;
    [$t, $k] = push_card($st);
    if ($text !== '') $t = $text;
    if ($kb !== null) $k = $kb;
    $p = ['chat_id' => $chat, 'text' => $t, 'parse_mode' => 'HTML', 'disable_web_page_preview' => true, 'reply_markup' => $k];
    if (!$fresh && !empty($st['mid'])) {
        $r = tg_api('editMessageText', $p + ['message_id' => $st['mid']]);
        if (!empty($r['ok']) || str_contains((string) ($r['description'] ?? ''), 'not modified')) return;
    }
    if (!empty($st['mid'])) tg_api('deleteMessage', ['chat_id' => $chat, 'message_id' => $st['mid']]);
    $r = tg_api('sendMessage', $p);
    $st['mid'] = (int) ($r['result']['message_id'] ?? 0);
    push_save($chat, $st);
}

function push_ask(int $chat, string $field, string $prompt): void
{
    $st = push_state($chat);
    $st['await'] = $field;
    push_save($chat, $st);
    tg_api('sendMessage', ['chat_id' => $chat, 'text' => $prompt . "\n<i>Send - to clear it, /push to see the card again.</i>", 'parse_mode' => 'HTML',
        'reply_markup' => ['force_reply' => true, 'input_field_placeholder' => PUSH_FIELDS[$field][0]]]);
}

/** A composer button. Returns the little toast text. */
function push_click(int $chat, string $arg, string $who): string
{
    $st = push_state($chat);
    if (!$st) return 'That draft is gone. Send /push to start one.';
    $d = &$st['d'];
    [$a, $v] = array_pad(explode(':', $arg, 2), 2, '');
    $back = [['text' => '◀ Back to the draft', 'callback_data' => 'pz:back']];
    switch ($a) {
        case 'f':
            if (!isset(PUSH_FIELDS[$v])) return '?';
            push_ask($chat, $v, PUSH_FIELDS[$v][1]);
            return PUSH_FIELDS[$v][0];
        case 'disp':
            $keys = array_keys(PUSH_DISPLAY);
            $d['display'] = $keys[(array_search($d['display'], $keys, true) + 1) % count($keys)];
            break;
        case 'wifi':
            $d['wifi_only'] = !$d['wifi_only'];
            break;
        case 'exp':
            $d['expires'] = PUSH_EXPIRY[(array_search((int) $d['expires'], PUSH_EXPIRY, true) + 1) % count(PUSH_EXPIRY)];
            break;
        case 'clr':
            $d['image_url'] = $d['video_url'] = '';
            break;
        case 'tap':
            $rows = []; $row = [];
            foreach (PUSH_TAP_TARGETS as $k => $t) {
                $row[] = ['text' => ($d['tap'] === $k ? '● ' : '') . preg_replace('/\s*\(.*\)$/', '', $t[0]), 'callback_data' => "pz:t:$k"];
                if (count($row) === 2) { $rows[] = $row; $row = []; }
            }
            if ($row) $rows[] = $row;
            $rows[] = $back;
            push_show($chat, false, ['inline_keyboard' => $rows], '👆 <b>What should tapping open?</b>');
            return 'Pick one';
        case 't':
            if (!isset(PUSH_TAP_TARGETS[$v])) return '?';
            $d['tap'] = $v;
            push_save($chat, $st);
            if ($v === 'url') { push_ask($chat, 'tap_arg', 'Send the https:// link it should open.'); return 'Link'; }
            if ($v === 'prime_feature') { push_ask($chat, 'tap_arg', 'Send the Prime feature name, e.g. bedtime or smart_line.'); return 'Feature'; }
            push_show($chat, false);
            return 'Opens: ' . PUSH_TAP_TARGETS[$v][0];
        case 'ver':
            $n = (int) cfg('app_version_code');
            push_show($chat, false, ['inline_keyboard' => [
                [['text' => ($d['versions'] === 'all' ? '● ' : '') . 'Everyone', 'callback_data' => 'pz:v:all']],
                [['text' => ($d['versions'] === 'older' ? '● ' : '') . "Older than $n (nudge to update)", 'callback_data' => 'pz:v:older']],
                [['text' => ($d['versions'] === 'newer' ? '● ' : '') . "$n and newer", 'callback_data' => 'pz:v:newer']],
                [['text' => ($d['versions'] === 'only' ? '● ' : '') . "Only $n", 'callback_data' => 'pz:v:only']],
                [['text' => '⌨️ Another version…', 'callback_data' => 'pz:v:type']],
                $back]], "📱 <b>Which app versions?</b>\nThe app on the Play Store is versionCode $n.");
            return 'Versions';
        case 'v':
            if ($v === 'type') {
                $st['pending_versions'] = $d['versions'] === 'all' ? 'older' : $d['versions'];
                push_save($chat, $st);
                push_show($chat, false, ['inline_keyboard' => [
                    [['text' => 'Older than N', 'callback_data' => 'pz:vt:older'], ['text' => 'N and newer', 'callback_data' => 'pz:vt:newer'], ['text' => 'Only N', 'callback_data' => 'pz:vt:only']], $back]], '📱 Then you send N.');
                return 'Pick the rule';
            }
            if (!in_array($v, ['all', 'older', 'newer', 'only'], true)) return '?';
            $d['versions'] = $v;
            $d['version_n'] = $v === 'all' ? '' : (string) (int) cfg('app_version_code');
            break;
        case 'vt':
            if (!in_array($v, ['older', 'newer', 'only'], true)) return '?';
            $d['versions'] = $v;
            push_save($chat, $st);
            push_ask($chat, 'version_n', 'Send the versionCode N (a number, e.g. ' . (int) cfg('app_version_code') . ').');
            return 'N';
        case 'back':
            break;
        case 'test':
            if (empty($st['test_token'])) { push_ask($chat, 'test_token', PUSH_FIELDS['test_token'][1]); return 'Token needed once'; }
            $r = push_fire($chat, $st, true);
            tg_api('sendMessage', ['chat_id' => $chat, 'text' => $r, 'reply_markup' => ['inline_keyboard' => [[['text' => '🔑 Use another test phone', 'callback_data' => 'pz:f:test_token']]]]]);
            push_show($chat, true);
            return mb_substr($r, 0, 190);
        case 'send':
            if ($d['title'] === '') return 'Give it a title first.';
            [, $ver] = push_data($d);
            push_show($chat, false, ['inline_keyboard' => [[['text' => '✅ Yes, send to everyone', 'callback_data' => 'pz:go']], $back]],
                '🚀 <b>Send "' . tg_esc($d['title']) . "\" to every Halcyon phone?</b>\nVersions: $ver. It can't be taken back.");
            return 'Confirm';
        case 'go':
            if ($d['title'] === '') return 'Give it a title first.';
            $r = push_fire($chat, $st, false, $who);
            if (str_starts_with($r, '✅')) {
                [$t] = push_card($st);
                tg_api('editMessageText', ['chat_id' => $chat, 'message_id' => $st['mid'], 'text' => $t . "\n\n$r", 'parse_mode' => 'HTML', 'disable_web_page_preview' => true]);
                push_save($chat, null);
            } else {
                tg_api('sendMessage', ['chat_id' => $chat, 'text' => $r]);
                push_show($chat, true);
            }
            return mb_substr(strip_tags($r), 0, 190);
        case 'x':
            if (!empty($st['mid'])) tg_api('editMessageText', ['chat_id' => $chat, 'message_id' => $st['mid'], 'text' => '🗑 Draft discarded.']);
            $tok = $st['test_token'] ?? '';
            push_save($chat, null);
            if ($tok !== '') push_save($chat, ['test_token' => $tok, 'd' => push_draft_new(), 'await' => '', 'mid' => 0]);
            return 'Discarded';
        default:
            return '?';
    }
    unset($d);
    push_save($chat, $st);
    push_show($chat, false);
    return 'Updated';
}

/** The admin's answer to a push_ask(). */
function push_input(int $chat, array $m): void
{
    $st = push_state($chat);
    $f = (string) ($st['await'] ?? '');
    $d = &$st['d'];
    $txt = trim((string) ($m['text'] ?? $m['caption'] ?? ''));
    $clear = $txt === '-';
    $err = '';
    $max = PUSH_FIELDS[$f][2] ?? 400;
    if ($f === 'image_url' && !$clear && !empty($m['photo'])) {
        $txt = tg_download_media((string) end($m['photo'])['file_id'], 'jpg') ?: '';
        if ($txt === '') $err = "Couldn't save that picture on the server.";
    } elseif ($f === 'video_url' && !$clear && (!empty($m['video']) || !empty($m['document']))) {
        $v = $m['video'] ?? $m['document'];
        if (($v['mime_type'] ?? 'video/mp4') !== 'video/mp4') $err = 'Send an .mp4 video.';
        elseif (($v['file_size'] ?? 0) > 20 * 1048576) $err = 'Bots can only fetch files up to 20 MB. Upload it somewhere and send the link instead.';
        else { $txt = tg_download_media((string) $v['file_id'], 'mp4'); if ($txt === '') $err = "Couldn't save that video on the server."; }
    }
    if ($err === '') {
        if ($clear) $txt = '';
        $txt = mb_substr($txt, 0, $max);
        switch ($f) {
            case 'changelog':
                $d['changelog'] = $clear ? [] : array_slice(array_values(array_filter(array_map('trim', preg_split('/\R/', $txt)))), 0, 12);
                break;
            case 'image_url': case 'video_url': case 'tap_arg':
                if ($txt !== '' && $f !== 'tap_arg' || ($f === 'tap_arg' && $d['tap'] === 'url' && $txt !== '')) {
                    if (!preg_match('#^https://\S+$#', $txt)) { $err = 'That needs to be a https:// link.'; break; }
                }
                $d[$f] = $f === 'tap_arg' && $d['tap'] === 'prime_feature' ? preg_replace('/[^a-z0-9_]/', '', strtolower($txt)) : $txt;
                break;
            case 'version_n':
                if (!ctype_digit($txt) || (int) $txt < 1) { $err = 'Send a number, like ' . (int) cfg('app_version_code') . '.'; break; }
                $d['version_n'] = $txt;
                break;
            case 'test_token':
                $st['test_token'] = $txt;
                break;
            default:
                if (isset(PUSH_FIELDS[$f])) $d[$f] = $txt;
        }
    }
    if ($err !== '') {
        tg_api('sendMessage', ['chat_id' => $chat, 'text' => "⚠️ $err Try again, or send - to clear.", 'reply_markup' => ['force_reply' => true]]);
        return;
    }
    $st['await'] = '';
    unset($d);
    push_save($chat, $st);
    push_show($chat, true);
}

/** Send the draft: to the saved test phone, or to everyone (topic "updates"). */
function push_fire(int $chat, array $st, bool $test, string $who = ''): string
{
    if (!fcm_key()) return 'Not sent: upload the Firebase key first (admin.php → Notifications).';
    if (!rate_ok('push', $test ? 60 : 12, 3600)) return 'Too many sends this hour. Wait a bit.';
    [$data, $ver] = push_data($st['d']);
    if ($test) $data['update_id'] .= '-t' . time();   // a test must not use up the real campaign id on that phone
    try {
        $name = fcm_send($test ? ['token' => (string) $st['test_token']] : ['topic' => 'updates'], $data);
        $log = data_read('push-log.json');
        array_unshift($log, ['at' => date('c'), 'to' => ($test ? 'test device' : 'topic updates') . ' (Telegram' . ($who !== '' ? ', ' . strip_tags($who) : '') . ')',
            'title' => $data['title'], 'body' => $data['body'], 'display' => $data['display'], 'versions' => $ver, 'id' => $name]);
        data_write('push-log.json', array_slice($log, 0, 60));
        return $test ? '🧪 Sent to your test phone. It should show within a minute.' : "✅ Sent to everyone (versions $ver). Phones get it within a minute or two.";
    } catch (Throwable $e) {
        return 'Not sent: ' . $e->getMessage();
    }
}
