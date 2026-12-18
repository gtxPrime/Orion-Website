<?php
/*
 * GET cron.php → sends the scheduled notifications whose time has come; answers how many.
 * Point a cPanel cron job at it every 5 minutes, e.g.
 *   curl -s https://api.orionlauncher.space/cron.php >/dev/null
 * It only sends what an admin already scheduled, so it needs no key. Without a cron job they
 * still go out with the next site visit or admin page load.
 */
declare(strict_types=1);
require __DIR__ . '/lib.php';

header('Content-Type: text/plain; charset=utf-8');
header('Cache-Control: no-store');
@set_time_limit(120);
echo 'sent ' . push_run_due() . "\n";
