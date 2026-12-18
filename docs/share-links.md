# Share links

| Link | Android, Orion installed | Android, no Orion | PC, Mac, iPhone, iPad |
|---|---|---|---|
| `orionlauncher.space/get` | Opens Orion (App Link, Orion 2.5.6+; older versions get the Play page, which shows "Open") | Google Play page | Home page |
| `orionlauncher.space/setups/<slug>` (`?look=1` for the look only) | Opens the setup in Orion | Google Play page | The setup's web page |

- `/get?ref=reddit` puts `reddit` in the Play link's `utm_source` (letters, digits, `-`, `_`). Without it, the source is `orionlauncher.space`.
- `?web` shows the website on Android too.
- Link-preview bots (WhatsApp, X, Telegram…) get `/get/index.html` and its card.

## How it works

- `server/site.htaccess` sends `/get` to `get.php`, which reads the User-Agent: Android goes to Google Play with a 302, everything else goes to `/`.
- `get.php` and `open-setup.php` live in the API (`server/setups-api/`), because the site's updater never copies PHP into the site folder. After every update, the API writes small `get.php`, `open-setup.php` and `setup-card.php` files into the site folder that run its copies (`write_site_card` in `lib.php`). So after changing them, run **Update API** first, then **Update site**.
- `public/get/index.html` does the same in a few lines of script, for bots and hosts without PHP. It has no `intent://`.
- Setup links on Android go through `open-setup.php`. Its Play fallback now has `utm_source=orionlauncher.space`, `utm_medium=setup_link`, `utm_campaign=setup` and `utm_content=<slug>`.
- **The setup survives the install** (what Firebase Dynamic Links used to do; Google shut that service down on 25 Aug 2025). The Play link's install referrer also carries `orion_setup=<slug>` (and `orion_look=1`). On a fresh install, once onboarding is done, Orion reads it once through Google's Install Referrer library (`util/InstallSetup.kt`) and opens the setup as if the link had been tapped. It only does this within 7 days of installing, so an update never brings up an old setup.
- Play links put the utm values on the URL (for Play Console's acquisition report) and in `referrer=` (for the Install Referrer API).
- `.well-known/assetlinks.json` (site and API) lists the debug key, the upload key `AB:2E:05…` (added now) and three older fingerprints.

## Your steps

1. **Play App Signing key.** In Play Console, open Orion → Test and release → App integrity → App signing, and copy the *App signing key certificate* SHA-256. If it isn't among `05:B4…`, `55:DC…` or `0A:E7…` in both `assetlinks.json` files, add it. Without it, Play installs won't verify, and setup and `/get` links will open in the browser.
2. **Deploy.** Publish the hosting branch, then in admin.php run **Update API** and then **Update site**.
3. **Ship the app change.** It adds `/get` to `SetupLinkActivity`'s verified intent filter and the install-referrer reader. The install referrer can only be tested end to end with a build from Play (internal testing track is enough): uninstall Orion, open a setup link, install from Play, finish onboarding, and the setup should open. Until users update, `/get` still works for them through the Play page's "Open" button.
4. **Check after deploying:**
   `curl -sI -A "Mozilla/5.0 (Linux; Android 15) Chrome/131 Mobile" https://orionlauncher.space/get` should give a 302 to play.google.com.
   `curl -sI -A "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)" https://orionlauncher.space/get` should give a 302 to `/`.
