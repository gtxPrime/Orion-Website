/**
 * The setups renderer for the admin panel (server/setups-api/admin.php): bundled on its own by
 * scripts/build-admin-render.mjs and served from the API host, so the panel draws each setup's
 * home and drawer from its own file, as the site does, instead of showing pictures.
 *
 * window.OrionRender(url) → { home, drawer } as data URLs. One at a time: each render is heavy.
 */
import { bytesSource } from './orionZip';
import { readSetup, readWallpaper } from './orionSetupFile';
import { renderArchiveScreens } from './renderArchiveScreens';
import { configureRenderer } from './setupScreen';

const script = document.currentScript as HTMLScriptElement | null;
const base = script?.src ? new URL('.', script.src).href : 'render/';
configureRenderer({ fontBase: `${base}fonts/orion-clock/`, liveMask: false });

type Drawn = { home: string; drawer: string };
const done = new Map<string, Promise<Drawn>>();
let queue: Promise<unknown> = Promise.resolve();

async function draw(url: string): Promise<Drawn> {
  const res = await fetch(url, { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const read = await readSetup(bytesSource(new Uint8Array(await res.arrayBuffer())));
  const wall = await readWallpaper(read.zip);
  const wallUrl = wall ? URL.createObjectURL(new Blob([wall.bytes as BlobPart], { type: wall.mime })) : null;
  try {
    const s = await renderArchiveScreens(read, wallUrl);
    return { home: s.home.toDataURL('image/webp', 0.9), drawer: s.drawer.toDataURL('image/webp', 0.9) };
  } finally {
    if (wallUrl) URL.revokeObjectURL(wallUrl);
  }
}

(window as unknown as { OrionRender: (url: string) => Promise<Drawn> }).OrionRender = (url: string) => {
  let p = done.get(url);
  if (!p) {
    p = queue.then(() => draw(url));
    queue = p.catch(() => undefined);
    done.set(url, p);
  }
  return p;
};
