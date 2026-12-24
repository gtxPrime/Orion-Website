/** Where the site and the setups server live. */
export const SITE_URL = 'https://orionlauncher.space';
export const SITE_HOST = 'orionlauncher.space';
/** Default setups server (server/setups-api); PUBLIC_SETUPS_API overrides it. */
export const DEFAULT_SETUPS_API = 'https://api.orionlauncher.space';
export const APP_PACKAGE = 'com.gxdevs.orion';
export const PLAY_URL = `https://play.google.com/store/apps/details?id=${APP_PACKAGE}`;

/**
 * A link that opens [httpsUrl] in the Halcyon app on Android (Chrome and most browsers), and
 * the Play Store page when Halcyon isn't installed. The app handles orionlauncher.space setup
 * links and api.orionlauncher.space/s/ share links: it downloads the file and offers to apply it.
 */
export function openInAppUrl(httpsUrl: string): string {
  const u = new URL(httpsUrl);
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;package=${APP_PACKAGE};S.browser_fallback_url=${encodeURIComponent(PLAY_URL)};end`;
}
