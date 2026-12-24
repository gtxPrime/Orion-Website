/**
 * Reading Halcyon setup files (.halcyon and .hdock) and turning a .halcyon into a .hdock.
 *
 * What is inside each file:
 *
 *   .halcyon  (the whole setup: "restore everything")
 *     backup.json              settings, per-app positions/labels, drawer tabs, home folders, widgets
 *     wallpaper_portrait.png   the home wallpaper. Newer app versions store WebP bytes under this
 *                              same name (older versions still restore it), so read the bytes, not the name
 *     wallpaper_landscape.jpg  optional, the landscape wallpaper (WebP bytes in newer files too)
 *     listing.json             optional, added by the Setups server: title, author, description, tags.
 *                              The app ignores it.
 *
 *   .hdock  (just the look: "wear this style, keep my apps")
 *     odock.json               { format: "odock", version: 1, timestamp, settings: { LOOK_KEYS only } }
 *     wallpaper_portrait.png   the wallpaper, as above
 *     listing.json             optional, as above
 *
 * Opening a .hdock in the app changes only the LOOK_KEYS settings and the wallpaper; apps,
 * home layout, folders and widgets stay as they are.
 */
import { openZip, readEntry, sniffImageMime, writeStoredZip, type OpenZip, type ZipSource } from './orionZip';
import { detectPrimeFeatures, type PrimeFeatureHit } from './orionPrimeFeatures';
import type { SetupExtras, SetupPreview, SetupSubject } from './setupScreen';

export type { PrimeFeatureHit };

/** Keep in step with BackupManager.LOOK_KEYS in the app. */
export const LOOK_KEYS = new Set([
  'homeBackgroundEffect', 'homeEffectIntensity', 'wallpaperEffectOnWorkspace', 'wallpaperBlurLayer',
  'drawerBackgroundEffect', 'drawerEffectIntensity', 'drawerBackgroundBlur', 'wallpaperDimLevel',
  'applyWallpaperToDrawer', 'applyWallpaperToLockScreen', 'textHomeWallpaperDim', 'textHomeWallpaperBlur',
  'wallpaperDepthClockEnabled', 'wallpaperDepthThreshold', 'wallpaperDepthCutoutAlpha', 'wallpaperDepthSoftness',
  'showClock', 'clockType', 'clockFont', 'clockColorTheme', 'clockCardStyle', 'clockScale', 'clockDigitMotion',
  'depthClockOnHome', 'depthClockFace', 'depthClockStyle', 'depthClockShowDate', 'depthClockFitSubject', 'depthClockFitGap',
  'depthClockX', 'depthClockY', 'depthClockW', 'depthClockH', 'depthClockFx', 'depthClockWallTone', 'depthClockWeight',
  'clockCustomArgb', 'clockColorBrightness', 'clockColorAlpha', 'clockFill', 'clockGradDir', 'clockGradEndArgb', 'clockGradBalance',
  'drawerDefaultLayoutMode', 'drawerGridColumns', 'drawerGridRows', 'drawerGridFillPage', 'drawerLongScroll',
  'drawerTabBarPosition', 'drawerTabBarStyle', 'drawerTabCardCurve', 'drawerCellHeightFactor', 'drawerLeftRightMarginFactor',
  'drawerPaddingTopFactor', 'drawerIconSizeFactor', 'drawerIconLabelSizeFactor', 'showIconLabelsInDrawer', 'twoLineAllApps',
  'drawerOpacity', 'pageTransition',
  'iconShape', 'iconScale', 'iconStyle', 'iconBgPalette', 'iconBadgeEffect', 'iconMonochromeThemed', 'iconMonochromeTint',
  'showLabels', 'labelFontSize', 'twoLineLabels', 'accentColorHex', 'amoledBlack',
  'searchBarStyle', 'searchBarGlass', 'searchBarFill', 'searchBarFillColor', 'pageIndicatorStyle', 'weatherPillStyle', 'hideStatusBar',
]);

export type SetupKind = 'orion' | 'odock';

export interface SetupListing {
  title?: string;
  author?: string;
  description?: string;
  tags?: string[];
}

/** Everything the site shows about a setup file, without the wallpaper bytes. */
export interface SetupSummary {
  kind: SetupKind;
  version: number;
  timestamp: number | null;
  listing: SetupListing;
  accentHex: string;
  darkMode: string | null;
  grid: string | null;
  drawerGrid: string;
  iconShape: string;
  iconScale: number;
  iconPack: string | null;
  iconPackPackage: string | null;
  clock: string;
  clockFont: string | null;
  drawerEffect: string | null;
  drawerTabs: string[];
  transition: string | null;
  appOpen: string | null;
  widgets: number;
  folders: number;
  hasWallpaper: boolean;
  wallpaperMime: string | null;
  hasLandscape: boolean;
  previewTones: string[];
  primeFeatures: PrimeFeatureHit[];
}

export interface ReadSetup {
  summary: SetupSummary;
  /** The raw settings object (look keys only for a .hdock). */
  settings: Record<string, unknown>;
  zip: OpenZip;
}

const WALL_RE = /^wallpaper_portrait\.(png|jpe?g|webp)$/i;
const LAND_RE = /^wallpaper_landscape\.(png|jpe?g|webp)$/i;

export function humanize(v: unknown): string {
  return String(v ?? '')
    .toLowerCase()
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');
}

export function iconPackLabel(pkg: string | null | undefined): string | null {
  if (!pkg) return null;
  const known: Record<string, string> = {
    'fluffy.oneui.icons': 'Fluffy OneUI Icons',
    'com.dv.reimagined.icons': 'Reimagined Icons',
  };
  if (known[pkg]) return known[pkg];
  return pkg.split('.').filter(Boolean).slice(-2).map((p) => p[0].toUpperCase() + p.slice(1)).join(' ');
}

const decodeJson = (b: Uint8Array) => JSON.parse(new TextDecoder().decode(b));

/** Parses depth_subject.json + depth_subject.webp bytes into a SetupSubject object URL. */
export function parseDepthSubjectBytes(metaBytes: Uint8Array, webpBytes: Uint8Array): SetupSubject | null {
  try {
    const m = decodeJson(metaBytes);
    const ok = ['left', 'top', 'width', 'height', 'fullW', 'fullH'].every((k) => Number.isFinite(m?.[k])) && m.fullW > 0 && m.fullH > 0;
    if (!ok) return null;
    const ab = webpBytes.buffer.slice(webpBytes.byteOffset, webpBytes.byteOffset + webpBytes.byteLength) as ArrayBuffer;
    return {
      url: URL.createObjectURL(new Blob([ab], { type: 'image/webp' })),
      left: m.left,
      top: m.top,
      width: m.width,
      height: m.height,
      fullW: m.fullW,
      fullH: m.fullH,
    };
  } catch {
    return null;
  }
}

/** Parses preview.json bytes into SetupPreview hints (screen, clock colors, tones, themedIcons). */
export function parseSetupPreviewBytes(pvBytes: Uint8Array): SetupPreview | null {
  try {
    const p = decodeJson(pvBytes);
    const hex = (v: unknown) => (typeof v === 'string' && /^#[0-9a-f]{8}$/i.test(v) ? v : undefined);
    return {
      screen: Number.isFinite(p?.screen?.widthDp) && Number.isFinite(p?.screen?.heightDp) ? { widthDp: p.screen.widthDp, heightDp: p.screen.heightDp } : undefined,
      clock: p?.clock ? { depthMain: hex(p.clock.depthMain), depthPartner: hex(p.clock.depthPartner), classic: hex(p.clock.classic) } : undefined,
      tones: Array.isArray(p?.tones) ? (p.tones.map(hex).filter(Boolean) as string[]) : undefined,
      themedIcons: p?.themedIcons ? { bg: hex(p.themedIcons.bg), fg: hex(p.themedIcons.fg) } : undefined,
    };
  } catch {
    return null;
  }
}

/** Extracts depth_subject cutout and preview.json hints needed by renderSetupScreens(). */
export async function readSetupExtras(zip: OpenZip): Promise<SetupExtras> {
  const subjEntry = zip.entries.get('depth_subject.webp');
  const subjMeta = zip.entries.get('depth_subject.json');
  const pvEntry = zip.entries.get('preview.json');
  const [subjBytes, metaBytes, pvBytes] = await Promise.all([
    subjEntry ? readEntry(zip, subjEntry) : null,
    subjMeta ? readEntry(zip, subjMeta) : null,
    pvEntry ? readEntry(zip, pvEntry) : null,
  ]);
  return {
    subject: subjBytes && metaBytes ? parseDepthSubjectBytes(metaBytes, subjBytes) : null,
    preview: pvBytes ? parseSetupPreviewBytes(pvBytes) : null,
  };
}

/** Reads a setup file's settings and facts. Only the JSON entries are fetched, never the wallpaper. */
export async function readSetup(source: ZipSource): Promise<ReadSetup> {
  const zip = await openZip(source);
  const e = zip.entries;
  // The JSON entries sit at the front of the file: fetch all of them in one range read.
  const small = [...e.values()].filter((x) => x.name.endsWith('.json'));
  if (small.length > 1) {
    const from = Math.min(...small.map((x) => x.localOffset));
    const to = Math.max(...small.map((x) => x.localOffset + 30 + x.name.length * 3 + 64 + x.compSize));
    const images = [...e.values()].filter((x) => !x.name.endsWith('.json'));
    // Only worth it when no image sits in between (the read may run a little into one after).
    const lastStart = Math.max(...small.map((x) => x.localOffset));
    if (!images.some((x) => x.localOffset > from && x.localOffset < lastStart)) await source.read(from, Math.min(source.size, to));
  }
  let kind: SetupKind;
  let root: Record<string, any>;
  if (e.has('backup.json')) {
    kind = 'orion';
    root = decodeJson(await readEntry(zip, e.get('backup.json')!));
  } else if (e.has('odock.json')) {
    kind = 'odock';
    root = decodeJson(await readEntry(zip, e.get('odock.json')!));
    if (root.format !== 'odock') throw new Error('odock.json is not a Halcyon look');
  } else {
    throw new Error('Not a Halcyon setup: no backup.json or odock.json inside');
  }
  let listing: SetupListing = {};
  if (e.has('listing.json')) {
    try { listing = decodeJson(await readEntry(zip, e.get('listing.json')!)); } catch { /* optional */ }
  }
  let previewTones: string[] = [];
  if (e.has('preview.json')) {
    try {
      const pv = decodeJson(await readEntry(zip, e.get('preview.json')!));
      if (Array.isArray(pv?.tones)) {
        previewTones = pv.tones
          .filter((x: unknown) => typeof x === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(x))
          .map((x: string) => x.length === 9 ? `#${x.slice(3)}` : x)
          .slice(0, 5);
      }
    } catch { /* optional */ }
  }

  const s: Record<string, any> = root.settings || {};
  const wallName = [...e.keys()].find((n) => WALL_RE.test(n));
  const depth = Boolean(s.depthClockOnHome ?? s.wallpaperDepthClockEnabled);
  const drawerTabs = Array.isArray(root.drawerTabs) ? root.drawerTabs.map((t: any) => t?.label).filter(Boolean) : [];
  const scribeCount = Array.isArray(root.scribeGestures) ? root.scribeGestures.length : 0;
  const summary: SetupSummary = {
    kind,
    version: Number(root.version ?? 1),
    timestamp: Number(root.timestamp) || null,
    listing,
    // Material You: the wallpaper's main tone, as the app uses it.
    accentHex: s.useDynamicColor && previewTones[0] ? previewTones[0] : typeof s.accentColorHex === 'string' ? s.accentColorHex : '#F56A36',
    darkMode: s.darkMode ?? null,
    grid: kind === 'orion' ? `${s.gridColumns ?? 4} × ${s.gridRows ?? 6}` : null,
    drawerGrid: `${s.drawerGridColumns ?? 4} × ${s.drawerGridRows ?? 6}`,
    iconShape: String(s.iconShape ?? 'SQUIRCLE').toUpperCase(),
    iconScale: Number(Number(s.iconScale ?? 1).toFixed(2)),
    iconPack: kind === 'orion' ? iconPackLabel(s.selectedIconPackPackage) : null,
    iconPackPackage: kind === 'orion' && typeof s.selectedIconPackPackage === 'string' ? s.selectedIconPackPackage : null,
    // The depth clock (behind the subject) is its own thing: showClock is only the regular one.
    clock: depth ? `${humanize(s.depthClockStyle || s.depthClockFace || 'Depth')} depth clock` : s.showClock === false ? 'No clock' : `${humanize(s.clockType || '')} clock`.trim(),
    clockFont: s.clockFont ? humanize(s.clockFont) : null,
    drawerEffect: s.drawerBackgroundEffect ? humanize(s.drawerBackgroundEffect) : null,
    drawerTabs,
    transition: s.pageTransition ? humanize(s.pageTransition) : null,
    appOpen: s.appOpenAnimation ? humanize(s.appOpenAnimation) : null,
    widgets: Array.isArray(root.homeWidgets) ? root.homeWidgets.length : 0,
    folders: Array.isArray(root.homeFolders) ? root.homeFolders.length : 0,
    hasWallpaper: Boolean(wallName),
    wallpaperMime: null,
    hasLandscape: [...e.keys()].some((n) => LAND_RE.test(n)),
    previewTones,
    primeFeatures: detectPrimeFeatures(s, { drawerTabCount: drawerTabs.length, scribeCount }),
  };
  return { summary, settings: s, zip };
}

/** The portrait wallpaper's bytes and real type, or null. This is the one big read. */
export async function readWallpaper(zip: OpenZip): Promise<{ bytes: Uint8Array; mime: string } | null> {
  const entry = [...zip.entries.values()].find((x) => WALL_RE.test(x.name));
  if (!entry) return null;
  const bytes = await readEntry(zip, entry);
  return { bytes, mime: sniffImageMime(bytes) };
}

/**
 * A .hdock built from a .halcyon: the look settings plus the wallpaper, exactly what the app's
 * "Share just the look" writes. A .hdock passed in comes back as a fresh copy of itself.
 */
export async function buildOdock(read: ReadSetup): Promise<Blob> {
  const look: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(read.settings)) if (LOOK_KEYS.has(k)) look[k] = v;
  // A font file on someone else's phone means nothing here: use the default face.
  if (look.clockFont === 'CUSTOM') look.clockFont = 'SYSTEM_SANS';
  const json = JSON.stringify({ format: 'odock', version: 1, timestamp: read.summary.timestamp || Date.now(), settings: look }, null, 2);
  const files: { name: string; bytes: Uint8Array }[] = [{ name: 'odock.json', bytes: new TextEncoder().encode(json) }];
  const wall = await readWallpaper(read.zip);
  if (wall) files.push({ name: 'wallpaper_portrait.png', bytes: wall.bytes });
  // The depth clock's subject cut-out, when the app saved one (it rides along with the look).
  for (const name of ['depth_subject.webp', 'depth_subject.json', 'preview.json']) {
    const entry = read.zip.entries.get(name);
    if (entry) files.push({ name, bytes: await readEntry(read.zip, entry) });
  }
  return writeStoredZip(files);
}

/** A short line for a card: "5 × 6 · circle · Bold depth clock · Glass drawer". */
export function summaryLine(s: SetupSummary): string {
  return [s.grid, humanize(s.iconShape).toLowerCase(), s.clock, s.drawerEffect ? `${s.drawerEffect.toLowerCase()} drawer` : null]
    .filter(Boolean)
    .join(' · ');
}
