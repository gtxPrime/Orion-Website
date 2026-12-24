import { sniffImageMime } from './orionZip';
import { parseDepthSubjectBytes, parseSetupPreviewBytes } from './orionSetupFile';
import { detectPrimeFeatures, type PrimeFeatureHit } from './orionPrimeFeatures';

export interface ClientParsedSpecs {
  accentHex: string;
  darkMode: string;
  grid: string;
  drawerGrid: string;
  iconShape: string;
  iconScale: number;
  iconPackPackage: string | null;
  iconPackName: string;
  iconPackPlayUrl: string | null;
  depthClockEnabled: boolean;
  depthClockFace: string | null;
  clockFont: string | null;
  drawerTabBar: string | null;
  drawerBlur: string | null;
  drawerTabNames: string[];
  transition: string;
  appOpenAnimation: string;
  scribeEnabled: boolean;
  backupVersion: number;
  primeFeatures: PrimeFeatureHit[];
}

export interface ClientParsedOrion {
  fileName: string;
  fileSizeBytes: number;
  rawBytes: Uint8Array;
  suggestedTitle: string;
  suggestedSlug: string;
  description: string;
  tags: string[];
  wallpaperBytes: Uint8Array | null;
  wallpaperExt: string;
  wallpaperBlobUrl: string | null;
  specs: ClientParsedSpecs;
  /** backup.json → settings as saved by the app (read in the browser only, for the screen preview). */
  rawSettings: Record<string, unknown>;
  /** Drawer tabs (name + icon) and home widgets (kind + place) for the screen preview. No app lists. */
  drawerTabsRaw: { label: string; iconName: string }[];
  homeWidgetsRaw: { provider: string; page: number; cell: number; spanCols: number; spanRows: number }[];
  /** The depth clock's subject as the phone cut it (newer Halcyon saves it), with its place. */
  depthSubject: { url: string; left: number; top: number; width: number; height: number; fullW: number; fullH: number } | null;
  /** preview.json (newer Halcyon): the screen size and clock colours the phone worked out. */
  preview: {
    screen?: { widthDp: number; heightDp: number };
    clock?: { depthMain?: string; depthPartner?: string; classic?: string };
    tones?: string[];
    /** Material You themed icons: plate and glyph, as the phone draws them. */
    themedIcons?: { bg?: string; fg?: string };
  } | null;
  sanitizedPreviewJson: Record<string, unknown>;
  privacyAudit: {
    strippedPackages: number;
    strippedHiddenCount: number;
    sanitizedKeys: string[];
  };
}

function humanizeToken(raw: string): string {
  return raw
    .split(/[-_]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

export function slugifySetupName(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'custom-setup'
  );
}

function labelFromPackage(pkg: string | null): string {
  if (!pkg) return 'System Icons';
  const known: Record<string, string> = {
    'fluffy.oneui.icons': 'Fluffy OneUI Icons',
    'com.dv.reimagined.icons': 'Reimagined Icons',
  };
  if (known[pkg]) return known[pkg];
  const parts = pkg.split('.').filter(Boolean);
  return parts.length >= 2
    ? parts
        .slice(-2)
        .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
        .join(' ')
    : pkg;
}

async function inflateRawBrowser(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Browser DecompressionStream is required to inspect .halcyon archives');
  }
  const ab = compressed.buffer.slice(compressed.byteOffset, compressed.byteOffset + compressed.byteLength) as ArrayBuffer;
  const ds = new DecompressionStream('deflate-raw');
  const stream = new Blob([ab]).stream().pipeThrough(ds);
  const out = await new Response(stream).arrayBuffer();
  return new Uint8Array(out);
}

function readZipDirectory(bytes: Uint8Array): Map<string, { method: number; slice: Uint8Array }> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  const minOff = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minOff; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd === -1) throw new Error('Invalid .halcyon archive (ZIP directory missing)');

  const count = view.getUint16(eocd + 10, true);
  let ptr = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder('utf-8');
  const map = new Map<string, { method: number; slice: Uint8Array }>();

  for (let i = 0; i < count; i++) {
    if (ptr + 46 > bytes.length || view.getUint32(ptr, true) !== 0x02014b50) break;
    const method = view.getUint16(ptr + 10, true);
    const compSize = view.getUint32(ptr + 20, true);
    const fnameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localOff = view.getUint32(ptr + 42, true);
    const name = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + fnameLen));

    ptr += 46 + fnameLen + extraLen + commentLen;
    if (name.endsWith('/')) continue;
    if (localOff + 30 > bytes.length || view.getUint32(localOff, true) !== 0x04034b50) continue;

    const lfName = view.getUint16(localOff + 26, true);
    const lfExtra = view.getUint16(localOff + 28, true);
    const start = localOff + 30 + lfName + lfExtra;
    map.set(name, { method, slice: bytes.subarray(start, start + compSize) });
  }
  return map;
}

async function readZipEntry(entry: { method: number; slice: Uint8Array }): Promise<Uint8Array> {
  if (entry.method === 0) return entry.slice;
  if (entry.method === 8) return inflateRawBrowser(entry.slice);
  throw new Error(`Unsupported ZIP method ${entry.method}`);
}

export async function parseOrionFile(file: File): Promise<ClientParsedOrion> {
  const buf = new Uint8Array(await file.arrayBuffer());
  const isZip = buf.length >= 4 && new DataView(buf.buffer, buf.byteOffset, buf.byteLength).getUint32(0, true) === 0x04034b50;

  let backup: Record<string, any>;
  let entries = new Map<string, { method: number; slice: Uint8Array }>();
  if (isZip) {
    entries = readZipDirectory(buf);
    const backupEntry = entries.get('backup.json');
    const lookEntry = entries.get('odock.json');
    if (backupEntry) {
      backup = JSON.parse(new TextDecoder('utf-8').decode(await readZipEntry(backupEntry)));
    } else if (lookEntry) {
      // A .hdock: just the look settings, no layout.
      const look = JSON.parse(new TextDecoder('utf-8').decode(await readZipEntry(lookEntry)));
      if (look?.format !== 'odock') throw new Error('odock.json is not a Halcyon look');
      backup = { version: look.version ?? 1, settings: look.settings || {}, drawerTabs: [], homeWidgets: [] };
    } else {
      throw new Error('Could not find backup.json or odock.json inside this file');
    }
  } else {
    const rawJson = JSON.parse(new TextDecoder('utf-8').decode(buf));
    const desktop = rawJson?.desktop || {};
    const gestures = Array.isArray(rawJson?.scribeGestures) ? rawJson.scribeGestures : [];
    backup = {
      version: 1,
      settings: {
        gridColumns: desktop.gridColumns || 4,
        gridRows: desktop.gridRows || 4,
        iconShape: String(desktop.iconShape || 'SQUIRCLE').toUpperCase(),
        iconScale: 1,
        showLabels: true,
        darkMode: String(rawJson?.theme || 'DARK').toUpperCase(),
        accentColorHex: rawJson?.accent?.hex || '#8FD3FF',
        wallpaperDepthClockEnabled: false,
        drawerGridColumns: desktop.gridColumns || 4,
        drawerGridRows: desktop.gridRows || 6,
        drawerBackgroundEffect: rawJson?.skin === 'velvet' ? 'FESTIVE_VELVET' : 'CLEAN',
        pageTransition: 'SLIDE',
        appOpenAnimation: 'ZOOM',
        scribeEnabled: gestures.length > 0,
      },
      drawerTabs: [],
      homeWidgets: [],
    };
  }
  const s = backup.settings || {};
  const tabs: string[] = Array.isArray(backup.drawerTabs)
    ? backup.drawerTabs.map((t: { label?: string }) => t.label).filter(Boolean) as string[]
    : [];
  const widgets: string[] = Array.isArray(backup.homeWidgets)
    ? backup.homeWidgets.map((w: { providerClass?: string }) => w.providerClass).filter(Boolean) as string[]
    : [];

  let wallpaperBytes: Uint8Array | null = null;
  let wallpaperExt = 'png';
  let wallpaperBlobUrl: string | null = null;
  for (const [entryName, item] of entries.entries()) {
    const m = entryName.match(/^wallpaper_portrait\.(png|jpe?g|webp)$/i);
    if (m) {
      wallpaperBytes = await readZipEntry(item);
      // Newer Halcyon stores WebP under the old .png name: go by the bytes.
      const mime = sniffImageMime(wallpaperBytes);
      wallpaperExt = mime === 'image/webp' ? 'webp' : mime === 'image/jpeg' ? 'jpg' : mime === 'image/png' ? 'png' : (m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase());
      const wAb = wallpaperBytes.buffer.slice(wallpaperBytes.byteOffset, wallpaperBytes.byteOffset + wallpaperBytes.byteLength) as ArrayBuffer;
      wallpaperBlobUrl = URL.createObjectURL(new Blob([wAb], { type: mime }));
      break;
    }
  }

  let depthSubject: ClientParsedOrion['depthSubject'] = null;
  const subjEntry = entries.get('depth_subject.webp');
  const subjMeta = entries.get('depth_subject.json');
  if (subjEntry && subjMeta) {
    depthSubject = parseDepthSubjectBytes(await readZipEntry(subjMeta), await readZipEntry(subjEntry));
  }

  let preview: ClientParsedOrion['preview'] = null;
  const pvEntry = entries.get('preview.json');
  if (pvEntry) {
    preview = parseSetupPreviewBytes(await readZipEntry(pvEntry));
  }

  const iconPackPkg: string | null = s.selectedIconPackPackage || null;
  const iconPackName = labelFromPackage(iconPackPkg);
  const specs: ClientParsedSpecs = {
    // Material You: the wallpaper's main tone, as the app uses it.
    accentHex: (s.useDynamicColor && preview?.tones?.[0] ? `#${preview.tones[0].slice(3)}` : null) || s.accentColorHex || '#F56A36',
    darkMode: s.darkMode || 'DARK',
    grid: `${s.gridColumns || 4} × ${s.gridRows || 8}`,
    drawerGrid: `${s.drawerGridColumns || 4} × ${s.drawerGridRows || 8}`,
    iconShape: String(s.iconShape || 'SQUIRCLE').toUpperCase(),
    iconScale: Number((s.iconScale ?? 1).toFixed(2)),
    iconPackPackage: iconPackPkg,
    iconPackName,
    iconPackPlayUrl: iconPackPkg
      ? `https://play.google.com/store/apps/details?id=${encodeURIComponent(iconPackPkg)}`
      : null,
    depthClockEnabled: Boolean(s.depthClockOnHome ?? s.wallpaperDepthClockEnabled),
    depthClockFace: s.depthClockStyle || s.depthClockFace || null,
    clockFont: s.clockFont || null,
    drawerTabBar: s.drawerTabBarPosition
      ? `${humanizeToken(String(s.drawerTabBarPosition))} · ${humanizeToken(String(s.drawerTabBarStyle || 'DEFAULT'))}`
      : null,
    drawerBlur: s.drawerBackgroundEffect ? humanizeToken(String(s.drawerBackgroundEffect)) : null,
    drawerTabNames: tabs,
    transition: humanizeToken(String(s.pageTransition || 'SLIDE')),
    appOpenAnimation: humanizeToken(String(s.appOpenAnimation || 'ZOOM')),
    scribeEnabled: Boolean(s.scribeEnabled),
    backupVersion: backup.version ?? 1,
    primeFeatures: detectPrimeFeatures(s as Record<string, unknown>, {
      drawerTabCount: tabs.length,
      scribeCount: Array.isArray(backup.scribeGestures) ? backup.scribeGestures.length : 0,
    }),
  };

  const baseName = file.name.replace(/\.(halcyon|hdock|orion|odock)$/i, '').replace(/[_-]+/g, ' ').trim();
  const rawTitle = baseName && !/^my (halcyon|orion) (setup|look)$/i.test(baseName) ? humanizeToken(baseName.replace(/\s+/g, '-')) : 'Custom Halcyon Setup';
  const suggestedSlug = slugifySetupName(rawTitle);

  const tags: string[] = [];
  if (specs.depthClockEnabled) tags.push('Depth Clock');
  if (specs.drawerBlur && /glass|blur/i.test(specs.drawerBlur)) tags.push('Glass Drawer');
  tags.push(humanizeToken(specs.iconShape) + (specs.iconShape === 'CIRCLE' ? 's' : ''));
  if (specs.scribeEnabled) tags.push('Scribe');

  const clockPhrase = specs.depthClockEnabled
    ? `a ${humanizeToken(s.depthClockStyle || specs.depthClockFace || 'Depth')} ${humanizeToken(specs.clockFont || '').trim()} depth clock`.replace(/\s+/g, ' ')
    : 'a minimal workspace';
  const tabSummary = tabs.length > 1 ? ` across ${tabs.length} tabs (${tabs.slice(0, 4).join(', ')})` : '';
  const iconPhrase = iconPackPkg ? ` paired with ${iconPackName}` : '';
  const description = `${specs.grid} ${specs.iconShape.toLowerCase()} layout with ${clockPhrase} in ${s.useDynamicColor ? 'Material You colours' : specs.accentHex}, ${(specs.drawerBlur || 'clean').toLowerCase()} drawer${tabSummary}${iconPhrase}.`;

  const sanitizedPreviewJson = {
    schema: `HALCYON-BACKUP-V${specs.backupVersion}`,
    grid: { columns: s.gridColumns, rows: s.gridRows, shape: s.iconShape, iconScale: specs.iconScale, showLabels: s.showLabels },
    clock: { depthEnabled: Boolean(s.depthClockOnHome ?? s.wallpaperDepthClockEnabled), face: s.depthClockFace, font: s.clockFont, fx: s.depthClockFx },
    drawer: {
      columns: s.drawerGridColumns,
      rows: s.drawerGridRows,
      tabPosition: s.drawerTabBarPosition,
      tabStyle: s.drawerTabBarStyle,
      effect: s.drawerBackgroundEffect,
      tabs,
    },
    theme: { darkMode: s.darkMode, accentColorHex: s.accentColorHex, iconPack: iconPackPkg },
    motion: { pageTransition: s.pageTransition, appOpen: s.appOpenAnimation, scribeEnabled: s.scribeEnabled },
    widgets,
  };

  const strippedPackages = Array.isArray(backup.appPreferencesList) ? backup.appPreferencesList.length : 0;
  const strippedHiddenCount =
    (Array.isArray(backup.hiddenApps) ? backup.hiddenApps.length : 0) +
    (Array.isArray(backup.lockedApps) ? backup.lockedApps.length : 0);

  return {
    fileName: file.name,
    fileSizeBytes: buf.length,
    rawBytes: buf,
    suggestedTitle: rawTitle,
    suggestedSlug,
    description,
    tags,
    wallpaperBytes,
    wallpaperExt,
    wallpaperBlobUrl,
    specs,
    rawSettings: s as Record<string, unknown>,
    drawerTabsRaw: Array.isArray(backup.drawerTabs)
      ? backup.drawerTabs.map((t: { label?: string; iconName?: string }) => ({ label: String(t.label || ''), iconName: String(t.iconName || '') })).filter((t: { label: string }) => t.label)
      : [],
    depthSubject,
    preview,
    homeWidgetsRaw: Array.isArray(backup.homeWidgets)
      ? backup.homeWidgets.map((w: { providerClass?: string; page?: number; cell?: number; spanCols?: number; spanRows?: number }) => ({
          provider: String(w.providerClass || ''), page: Number(w.page || 0), cell: Number(w.cell || 0),
          spanCols: Number(w.spanCols || 1), spanRows: Number(w.spanRows || 1),
        }))
      : [],
    sanitizedPreviewJson,
    privacyAudit: {
      strippedPackages,
      strippedHiddenCount,
      sanitizedKeys: ['grid', 'depthClock', 'drawerTabs', 'themeAccent', 'motion', 'widgets'],
    },
  };
}

export async function optimizeScreenshotToJpeg(file: File, maxWidth = 1080): Promise<{ bytes: Uint8Array; previewUrl: string }> {
  const bitmap = await createImageBitmap(file);
  const scale = bitmap.width > maxWidth ? maxWidth / bitmap.width : 1;
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image encode failed'))), 'image/jpeg', 0.86);
  });
  return {
    bytes: new Uint8Array(await blob.arrayBuffer()),
    previewUrl: URL.createObjectURL(blob),
  };
}

export function buildPostMarkdown(opts: {
  title: string;
  author: string;
  tags: string[];
  iconPackName: string;
  description: string;
  createdAt?: string;
}): string {
  const clean = (v: string) => v.replace(/[\r\n]+/g, ' ').trim();
  const dateStr = opts.createdAt || new Date().toISOString().slice(0, 10);
  const tagsList = opts.tags.map((t) => clean(t)).filter(Boolean).join(', ');
  return [
    '---',
    `title: ${clean(opts.title)}`,
    `author: ${clean(opts.author).replace(/^@/, '') || 'Community'}`,
    `tags: [${tagsList}]`,
    ...(opts.iconPackName && opts.iconPackName !== 'System Icons' ? [`iconPackName: ${clean(opts.iconPackName)}`] : []),
    `description: ${clean(opts.description)}`,
    `createdAt: ${dateStr}`,
    '---',
    '',
  ].join('\n');
}
