# Orion Setups API (for GoViral / any cPanel PHP host)

People share their Orion setup from the site. The host keeps the **files themselves**: no database and no JSON copy of what's inside them. The site lists the files, then reads each one in the browser.

```
site (GitHub Pages)                       GoViral (this folder)
───────────────────                       ─────────────────────
/setups/submit  ── POST upload.php ─────▶ pending/   (waits for review)
                                          admin.php  ── approve ──▶ files/
/setups          ─ GET list.php ───────▶ names + sizes of files/*
                  ─ GET files/<name> ───▶ the .orion/.odock itself, read in byte ranges
```

## The setup files

| File | What it is | What Orion does when you open it |
|---|---|---|
| **`.orion`** | The whole setup | Replaces everything: settings, home layout, folders, drawer tabs, widgets, wallpaper |
| **`.odock`** | Just the look | Changes only the style (wallpaper, clock, colours, icon shape/size, labels, drawer and search bar style). Apps and layout stay |

Both are ZIP files. Inside:

| Entry | In | What it holds |
|---|---|---|
| `backup.json` | .orion | Every setting, app positions and labels, drawer tabs, home folders, widgets |
| `odock.json` | .odock | `{ "format": "odock", "version": 1, "timestamp", "settings": { look keys only } }` |
| `wallpaper_portrait.png` | both | The home wallpaper. New app versions store **WebP** bytes under this same name (older Orion still restores it), so always check the bytes, not the name |
| `wallpaper_landscape.jpg` | .orion, optional | The landscape wallpaper (WebP bytes in new files too) |
| `listing.json` | both, optional | Added by `upload.php`: `title`, `author`, `description`, `tags`, `uploaded`. Orion ignores it |

**Look from a whole setup:** every `.orion` on the community page also offers "Just the look". The browser builds that `.odock` from the `.orion` (it keeps the look settings and the wallpaper, as the app's own "Share just the look" does). The server never stores a second copy.

## The files in this folder

| File | Served? | Job |
|---|---|---|
| `list.php` | yes | `GET` → `{ base, files: [{ n, s, t, shots }] }`, the live files newest first. Sends an `ETag` and answers `304` when nothing changed. Cached 60 s by browsers and CDNs |
| `upload.php` | yes | `POST` multipart: `setup` (file), `title`, `author`, `description`, `tags`, optional `shot_home` / `shot_drawer`. Checks the zip, keeps only known entries, strips private data, adds `listing.json`, saves to `pending/` |
| `admin.php` | yes (password) | Review page: approve, reject, take down. Approving makes the share poster |
| `share.php` | yes, as `/s/<file>` | The share link. Chat apps and social sites read its preview tags (title, description, poster); people are sent on to the setup on the site |
| `lib.php` | **no** | Shared helpers: CORS, rate limit, zip checks, privacy stripping, screenshot to WebP, posters |
| `fonts/` | **no** | The site's fonts as TTF, for drawing posters (SIL Open Font License, see `FONTS.txt`) |
| `config.sample.php` | **no** | Copy to `config.php` and fill in |
| `config.php` | **no** | Your settings (not in git) |
| `.htaccess` | – | No directory listings, hides `config.php` / `lib.php` / fonts, forces HTTPS, maps `/s/<file>` to `share.php` |
| `.user.ini` | – | Raises PHP's upload limits (cPanel reads it) |
| `files/` | yes | Live setups and screenshots. Cached for a year (`immutable`), readable from any site (CORS), byte ranges on. **PHP is switched off in here** |
| `pending/` | **no** | Uploads waiting for review |
| `data/` | **no** | Rate-limit counters (hashed IPs only) |

File names are `<title-slug>--<author>--<hash>.<orion|odock>`, with screenshots next to them as `<same>.home.webp` / `<same>.drawer.webp` and the share poster as `<same>.poster.jpg` (1200×630). The hash comes from the uploaded bytes, so a name never changes meaning. That's what makes the year-long cache and the browser's IndexedDB cache safe.

### What gets stripped

The app already leaves private things out when it writes a file. `upload.php` checks again, for files from older versions:

- hidden apps (removed everywhere) and the locked flag
- `greetingName`, `weatherCity`, `autoLocationEnabled`, `clockCustomFontPath`
- app lock and private space settings
- any entry in the zip that isn't one of the entries listed above

## Share links and posters

Every setup has a share link, `https://<api host>/s/<file>`; the site's Share button copies it or opens the phone's share sheet. Pasted into WhatsApp, Telegram, Discord, X and so on, it shows a card with the setup's **poster**: its wallpaper blurred behind, the wallpaper in a phone, the title, `@author` and what's in it, drawn in the site's own fonts. The poster is made once (on approval, or on the first share) and then served as a static, cached JPEG of about 100 KB. Opening the link goes straight to the setup on the site.

The site's own pages get posters the same way at build time (`scripts/og-pages.mjs`, `scripts/og-poster.mjs`), and every curated setup gets one from its screenshots.

## Security

| Risk | What stops it |
|---|---|
| Running code by uploading a `.php` (or anything) | Only `.orion`/`.odock` are taken. The file is **rebuilt**, not stored as sent; names are made by the server; `files/` has PHP and CGI switched off and serves only `.orion`, `.odock`, `.webp`, `.jpg` |
| Zip bombs, lying sizes | At most 32 entries and 60 MB unpacked; each entry read with a hard length cap and checked against its stated size; encrypted entries refused |
| Image bombs (a tiny file claiming a huge picture) | Sizes checked from the header before anything is decoded: wallpapers max 6000 px a side, screenshots max 4096×9000, posters skip anything past 24 MP |
| Private data in shared files | Stripped server-side (list above). Screenshots are re-encoded, which drops EXIF (camera, GPS); without GD they are not kept |
| Spam and floods | Per-visitor limits (4 an hour, 10 a day; IPv6 counted per /64), a hidden bot trap, and the review queue stops taking uploads at 200 |
| Uploads from other sites | `upload.php` refuses any `Origin` that isn't in `allowed_origins` |
| Admin break-in | Password hash only (`password_hash`), 8 tries per 15 min, CSRF token on every action, session id renewed on sign-in, ends after 2 h idle, `SameSite=Strict` HttpOnly cookie, CSP, no framing. The first-run hash maker is a POST (a password in a URL ends up in server logs) and works only while no password is set |
| Path tricks (`../`) | Every file name is matched against a strict pattern before use; zips are never unpacked to disk |
| Script injection | Titles and descriptions are cleaned on upload, escaped in every PHP page and set as text (never HTML) on the site; colours from files are checked to be `#RRGGBB` before they reach CSS; the site only accepts listing names and URLs in the server's own pattern |
| Reading secrets | `config.php`, `lib.php`, `.user.ini`, fonts, `pending/` and `data/` are denied over the web; `display_errors` is off |
| Faked IPs | `CF-Connecting-IP` is trusted only with `behind_cloudflare` on; raw IPs are never stored (salted hash) |

Keep PHP up to date in cPanel, and use a long `ip_salt` and admin password. Uploads refuse to run until `ip_salt` is set.

## Why it loads fast

1. **List:** one small request, and a `304` with no body on repeat visits. The last copy is shown at once while that check runs.
2. **Cards read only what they need:** the zip's directory (about 1 KB), then `backup.json` (a few KB) and the wallpaper, each as one HTTP `Range` request. Wallpapers are WebP and stored uncompressed in the zip, so a range read gives the image directly.
3. **Read once, ever:** the summary and a 420 px WebP thumbnail go into IndexedDB under the file name. Names are content-hashed, so a returning visitor reads no file twice.
4. **Lazy:** a card is read only when it scrolls near the screen, at most 3 at a time.
5. **Screenshots** are re-encoded to WebP, 720 px wide, on upload.

## Deploy on GoViral (cPanel)

The setups server lives at **`api.orionlauncher.space`**. The site, **`orionlauncher.space`**, can stay on GitHub Pages or be hosted on GoViral too (see "Update from GitHub" below).

1. In cPanel → **Domains**, add `api.orionlauncher.space` as a subdomain and turn SSL on (AutoSSL / Let's Encrypt).
2. Upload **`orion-setups-api.zip`** to that subdomain's folder and **Extract** it in File Manager. It holds this folder, ready to run, with `files/`, `pending/` and `data/` and their `.htaccess` files.
3. In cPanel → **Select PHP Version**, pick PHP 8.x and tick the **zip**, **gd** (with WebP and FreeType) and **curl** extensions.
4. Copy `config.sample.php` to `config.php`. The domains are already filled in; set `ip_salt` to any long random string.
5. Open `https://api.orionlauncher.space/admin.php`, pick a password (12+ characters) and paste the hash it shows into `admin_password_hash`. Reload and sign in.
6. Check: `https://api.orionlauncher.space/list.php` returns `{"base":…,"files":[]}`.
7. The site's build already points at `https://api.orionlauncher.space`. To use another address, set the GitHub repository variable `PUBLIC_SETUPS_API`.

### Update from GitHub (no more uploading by hand)

Every push to `main` builds the site and publishes a **`hosting`** branch:

```
hosting/
  api/            this folder (no config.php, setups, uploads or counters)
  site/           the built site, with an .htaccess tuned for phones (compression, long caching, https)
  VERSION.json    which commit it was built from
```

In `admin.php` → **Update from GitHub**:

- **Update API** pulls `api/` over this folder. `config.php`, `files/`, `pending/` and `data/` are never touched.
- **Update site** pulls `site/` into `site_root` (set it in `config.php`, e.g. `/home/USER/public_html`), only when the site is hosted here. Changed files are swapped in whole, old build assets are cleaned up, and nothing that could run as code is written into the site folder. The API's own folder is skipped if it sits inside `site_root`.

For a private repository, put a read-only fine-grained token in `github_token`. Whoever can push to `main` decides what this server runs, so keep that branch protected.

### App links

Orion opens `orionlauncher.space/setups/<slug>`, `orionlauncher.space/setups/community#<file>` and `api.orionlauncher.space/s/<file>` itself: it downloads the setup and offers to apply it. Android verifies this through `/.well-known/assetlinks.json` on both hosts (in `public/` for the site and in this folder for the API). That file must list the app's signing certificate: add the **SHA-256 from Play Console → Setup → App signing** next to the debug one already there. Until then, the site's "Open in Orion" button still opens the app directly on Android.

If uploads over 2 MB fail, `.user.ini` wasn't picked up. Set `upload_max_filesize = 16M` and `post_max_size = 24M` in cPanel → **MultiPHP INI Editor**.

If the host puts a CDN (Cloudflare) in front, leave its cache on for `files/`. The `immutable` header already allows it. Don't let the CDN cache `upload.php` or `admin.php`.
