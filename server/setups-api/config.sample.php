<?php
/*
 * Copy this file to config.php (same folder) and fill it in. config.php is never served
 * (see .htaccess) and is not in git.
 */
return [
    // Sites allowed to upload from the browser (the Astro site, plus local dev).
    'allowed_origins' => [
        'https://orionlauncher.space',
        'https://www.orionlauncher.space',
        'http://localhost:4321',
    ],

    // Public URL of the files/ folder, no trailing slash. The site downloads setups from here.
    'public_base' => 'https://api.orionlauncher.space/files',

    // The unified setups storefront. Share links (/s/<file>) show a preview card, then go here.
    'site_url' => 'https://orionlauncher.space/setups',

    // true only if this host sits behind Cloudflare (then the visitor's IP comes from CF-Connecting-IP).
    'behind_cloudflare' => false,

    // Admin password for admin.php, stored as a hash. Make one with:
    //   php -r "echo password_hash('your-password', PASSWORD_DEFAULT), PHP_EOL;"
    // (or open admin.php?hash=your-password once before setting it: it prints the hash).
    'admin_password_hash' => '',

    // Latest Halcyon versionCode, shown as a hint when targeting pushes by version (admin.php → Notifications).
    'app_version_code' => 25,

    // A random string, used to hash visitor IPs for the rate limit (no raw IPs are stored).
    'ip_salt' => 'change-me-to-something-random',

    // Limits.
    'max_setup_bytes' => 10 * 1024 * 1024,  // a whole .halcyon with a WebP wallpaper is ~1-3 MB
    'max_unzipped_bytes' => 60 * 1024 * 1024,
    'max_shot_bytes' => 3 * 1024 * 1024,
    // No cap on honest uploads; these only stop bots.
    'upload_rejects_per_hour' => 15,  // refused uploads (junk, too big, duplicates) before a connection is shut out for an hour
    'upload_burst' => 10,             // uploads allowed from one connection within two minutes
    'max_pending' => 200,   // the review queue stops taking uploads when this full

    // Update from GitHub (admin.php). The "hosting" branch is built on every push to main.
    'update_repo' => 'gtxPrime/Orion-Website',
    'update_branch' => 'hosting',
    'github_token' => '',      // only for a private repo: a read-only fine-grained token
    // The folder that serves orionlauncher.space, to update the site from GitHub too
    // (e.g. '/home/USER/public_html'). Leave '' if the site is on GitHub Pages.
    'site_root' => '',

    // true: uploads go live at once. false: they wait in pending/ until approved in admin.php.
    'auto_approve' => false,
];
