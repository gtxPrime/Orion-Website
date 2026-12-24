import { DEFAULT_SETUPS_API, SITE_URL } from '../data/site';
/**
 * The community shelf's client side: the file list from the server and a cache of what was
 * read from each file.
 *
 * Nothing is copied into a database: the server lists the files it has, and the browser
 * reads each file itself. File names carry a content hash, so a name always means the same
 * bytes. Whatever we read from a file (its summary and a small thumbnail of its wallpaper) is
 * therefore kept in IndexedDB for good, and a returning visitor reads no setup file twice.
 */
import { urlSource } from './orionZip';
import { readSetup, readWallpaper, type SetupSummary } from './orionSetupFile';

export interface ListedFile {
  /** File name, e.g. "neon-depth--gxdevs--3fa9c1d2e4.orion". */
  n: string;
  /** Size in bytes. */
  s: number;
  /** Approved at, unix seconds. */
  t: number;
  /** Screenshot files next to it ("<base>.home.webp", "<base>.drawer.webp"). */
  shots?: string[];
  /** For a .halcyon: its look as a .hdock, made by the server when it was approved. */
  look?: string;
  /** Its address, orionlauncher.space/setups/<u>: "<id>-<name>". */
  u?: string;
}

export interface Listing {
  base: string;
  files: ListedFile[];
}

/**
 * Bump when what readSetup() puts in a summary changes: cached rows from an older version are
 * read again from their files (once).
 */
const PARSE_VERSION = 5;

export interface CachedSetup {
  name: string;
  v?: number;
  summary: SetupSummary;
  thumb: Blob | null;
  drawerThumb?: Blob | null;
}

export const SETUPS_API: string = (import.meta.env.PUBLIC_SETUPS_API || DEFAULT_SETUPS_API).replace(/\/+$/, '');

/** A file's name as people get it: the new endings, without the hash's ".look". Stored names stay as they are. */
export function shownFileName(name: string): string {
  return name.replace(/\.look\.odock$/i, '.hdock').replace(/\.odock$/i, '.hdock').replace(/\.orion$/i, '.halcyon');
}

/** "neon-depth--gxdevs--3fa9c1d2e4.orion" → its parts. */
export function parseFileName(name: string) {
  const m = name.match(/^([a-z0-9-]+)--([a-z0-9_.-]+)--([a-f0-9]{8,40})\.(orion|odock)$/i);
  if (!m) return { slug: name.replace(/\.[^.]+$/, ''), author: 'unknown', hash: '', kind: name.endsWith('.odock') ? 'odock' : 'orion' };
  return { slug: m[1], author: m[2], hash: m[3], kind: m[4].toLowerCase() as 'orion' | 'odock' };
}

// ── File list (localStorage, revalidated with ETag) ─────────────────────────

const LIST_KEY = 'orion-community-list-v1';

const NAME_RE = /^[a-z0-9-]{1,60}--[a-z0-9_.-]{1,40}--[a-f0-9]{12}\.(orion|odock)$/;
const SHOT_RE = /^[a-z0-9_.-]+\.(home|drawer)\.webp$/;

/**
 * Only what a listing should hold: names in the server's own pattern and a plain http(s)
 * base. Anything else is dropped, so a tampered response can't point the page elsewhere.
 */
function cleanListing(raw: unknown): Listing | null {
  const l = raw as Partial<Listing> | null;
  if (!l || typeof l.base !== 'string' || !Array.isArray(l.files)) return null;
  let base: URL;
  try { base = new URL(l.base); } catch { return null; }
  if (base.protocol !== 'https:' && !(base.protocol === 'http:' && base.hostname === 'localhost')) return null;
  const files = l.files
    .filter((f): f is ListedFile => !!f && typeof f.n === 'string' && NAME_RE.test(f.n) && Number.isFinite(f.s) && f.s > 0 && Number.isFinite(f.t))
    .map((f) => ({
      n: f.n,
      s: f.s,
      t: f.t,
      shots: Array.isArray(f.shots) ? f.shots.filter((x) => typeof x === 'string' && SHOT_RE.test(x)) : [],
      ...(typeof f.look === 'string' && NAME_RE.test(f.look) ? { look: f.look } : {}),
      ...(typeof f.u === 'string' && /^[a-z0-9-]{1,80}$/.test(f.u) ? { u: f.u } : {}),
    }));
  return { base: base.toString().replace(/\/+$/, ''), files };
}

export function cachedListing(): Listing | null {
  try {
    const raw = localStorage.getItem(LIST_KEY);
    return raw ? cleanListing(JSON.parse(raw).listing) : null;
  } catch {
    return null;
  }
}

/** Paths under /setups/ that are pages of the site, not setups. */
const SETUP_PAGES = new Set(['view', 'submit', 'community']);

/**
 * A setup's address on the site, "https://orionlauncher.space/setups/tpq351-laughing-joker", as the
 * server gives it ([ListedFile.u]). Bots get its preview card there, people the setup page, and the
 * Halcyon app (which opens every /setups/<name>) downloads it.
 */
export function setupLink(f: ListedFile, absolute = true): string {
  const path = f.u ? `/setups/${f.u}` : `/setups/view?s=${encodeURIComponent(f.n)}`;
  return absolute ? SITE_URL + path : path;
}

/** The setup name in an address ("/setups/laughing-joker" → "laughing-joker"), or ''. */
export function setupRef(path: string): string {
  const m = path.match(/^\/(?:setups|s)\/([a-z0-9-]{1,80})\/?$/i);
  return m && !SETUP_PAGES.has(m[1].toLowerCase()) ? m[1].toLowerCase() : '';
}

/**
 * Whether [f] is the setup an address names. Its address is "<id>-<name>" ([ListedFile.u]): the
 * six-character id (its upload time, base 36) finds it whatever name follows; plain "<name>" and
 * "<title>-<hash>" links from before ids still work.
 */
export function matchesRef(f: ListedFile, ref: string): boolean {
  if (!ref) return false;
  if (f.u === ref) return true;
  const id = f.u?.match(/^([a-z0-9]{6})-(.+)$/);
  if (id && (ref.startsWith(`${id[1]}-`) || ref === id[2])) return true;
  const m = ref.match(/(?:^|-)([a-f0-9]{6,12})$/);
  return !!m && parseFileName(f.n).hash.startsWith(m[1]);
}

/** The server's /s/<file> page: what the app opens a setup from. */
export function shareUrl(name: string): string {
  return `${SETUPS_API}/s/${encodeURIComponent(name)}`;
}

/** An accent colour that is really a colour (it ends up in CSS). */
export function safeHex(v: unknown, fallback = '#F56A36'): string {
  return typeof v === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(v) ? v : fallback;
}

/**
 * The list from the server. `no-cache` makes the browser revalidate its own copy with the
 * ETag (a 304 with no body when nothing changed), without a CORS preflight.
 */
export async function fetchListing(): Promise<Listing> {
  if (!SETUPS_API) throw new Error('The setups server is not set (PUBLIC_SETUPS_API).');
  const res = await fetch(`${SETUPS_API}/list.php`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`List failed (${res.status})`);
  const listing = cleanListing(await res.json());
  if (!listing) throw new Error('The setups list came back in a shape this page does not know');
  try {
    localStorage.setItem(LIST_KEY, JSON.stringify({ listing }));
  } catch { /* full or private mode */ }
  return listing;
}

export function fileUrl(listing: Listing, name: string): string {
  return `${listing.base.replace(/\/+$/, '')}/${encodeURIComponent(name)}`;
}

// ── Per-file cache (IndexedDB) ──────────────────────────────────────────────

const DB_NAME = 'orion-community';
const STORE = 'setups';
let dbPromise: Promise<IDBDatabase | null> | null = null;

function db(): Promise<IDBDatabase | null> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'name' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    });
  }
  return dbPromise;
}

async function idbGet(name: string): Promise<CachedSetup | null> {
  const d = await db();
  if (!d) return null;
  return new Promise((resolve) => {
    const req = d.transaction(STORE).objectStore(STORE).get(name);
    req.onsuccess = () => {
      const row = req.result as CachedSetup | undefined;
      resolve(row && row.v === PARSE_VERSION ? row : null);
    };
    req.onerror = () => resolve(null);
  });
}

async function idbPut(v: CachedSetup): Promise<void> {
  const d = await db();
  if (!d) return;
  await new Promise<void>((resolve) => {
    const tx = d.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(v);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

/** Drops cache rows for files the server no longer lists. */
export async function pruneCache(keep: Set<string>): Promise<void> {
  const d = await db();
  if (!d) return;
  const tx = d.transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  const req = store.getAllKeys();
  req.onsuccess = () => {
    for (const k of req.result as string[]) if (!keep.has(k)) store.delete(k);
  };
}

/** Scales a rendered HTMLCanvasElement down to a compact WebP thumbnail blob for grid/stage cards. */
async function canvasThumb(canvas: HTMLCanvasElement, width = 460, quality = 0.85): Promise<Blob | null> {
  try {
    const w = Math.min(width, canvas.width || width);
    const h = Math.max(1, Math.round((canvas.height / Math.max(1, canvas.width)) * w));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    if (!g) return null;
    g.imageSmoothingQuality = 'high';
    g.drawImage(canvas, 0, 0, w, h);
    return await new Promise<Blob | null>((r) => c.toBlob(r, 'image/webp', quality));
  } catch {
    return null;
  }
}

/** A small WebP of a wallpaper for the grid (keeps the cache tiny). */
async function makeThumb(bytes: Uint8Array, mime: string, width = 420): Promise<Blob | null> {
  try {
    const src = new Blob([bytes as BlobPart], { type: mime });
    const bmp = await createImageBitmap(src);
    if (bmp.width * bmp.height > 40_000_000) { bmp.close(); return null; }
    const h = Math.round((bmp.height / bmp.width) * width);
    let out: Blob | null = null;
    if (typeof OffscreenCanvas !== 'undefined') {
      const c = new OffscreenCanvas(width, h);
      c.getContext('2d')!.drawImage(bmp, 0, 0, width, h);
      out = await c.convertToBlob({ type: 'image/webp', quality: 0.8 });
    } else {
      const c = document.createElement('canvas');
      c.width = width;
      c.height = h;
      c.getContext('2d')!.drawImage(bmp, 0, 0, width, h);
      out = await new Promise((r) => c.toBlob(r, 'image/webp', 0.8));
    }
    bmp.close();
    return out;
  } catch {
    return null;
  }
}

// At most three files are read at once, so the grid doesn't flood the server.
let running = 0;
const waiting: (() => void)[] = [];
async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= 3) await new Promise<void>((r) => waiting.push(r));
  running++;
  try {
    return await fn();
  } finally {
    running--;
    waiting.shift()?.();
  }
}

const inflight = new Map<string, Promise<CachedSetup>>();

/**
 * A setup's summary and thumbnail: from the cache, or read from the file once (its JSON and
 * its wallpaper, in byte ranges) and cached.
 */
export function loadSetup(listing: Listing, file: ListedFile): Promise<CachedSetup> {
  const hit = inflight.get(file.n);
  if (hit) return hit;
  const p = (async () => {
    const cached = await idbGet(file.n);
    if (cached) return cached;
    return slot(async () => {
      const read = await readSetup(await urlSource(fileUrl(listing, file.n), file.s));
      const wall = await readWallpaper(read.zip);
      if (wall) read.summary.wallpaperMime = wall.mime;

      let thumb: Blob | null = null;
      let drawerThumb: Blob | null = null;
      const hasHomeShot = file.shots?.some((x) => x.includes('.home.'));
      if (wall && !hasHomeShot && typeof document !== 'undefined') {
        const wUrl = URL.createObjectURL(new Blob([wall.bytes as BlobPart], { type: wall.mime }));
        try {
          const { renderArchiveScreens } = await import('./renderArchiveScreens');
          const screens = await renderArchiveScreens(read, wUrl);
          [thumb, drawerThumb] = await Promise.all([
            canvasThumb(screens.home, 460, 0.86),
            canvasThumb(screens.drawer, 460, 0.84),
          ]);
        } catch {
          /* Fall back to wallpaper thumbnail below if canvas rendering fails. */
        } finally {
          URL.revokeObjectURL(wUrl);
        }
      }
      if (!thumb && wall) {
        thumb = await makeThumb(wall.bytes, wall.mime);
      }

      const entry: CachedSetup = {
        name: file.n,
        v: PARSE_VERSION,
        summary: read.summary,
        thumb,
        drawerThumb,
      };
      await idbPut(entry);
      return entry;
    });
  })();
  inflight.set(file.n, p);
  p.catch(() => inflight.delete(file.n));
  return p;
}
