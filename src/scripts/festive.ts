/**
 * The festive theme. Which festival (or none) is chosen in the setups server's admin panel and
 * served by `site.php`; visitors only get an on/off switch. The choice is cached so the next
 * visit paints it before first frame (see the inline script in BaseLayout).
 *
 *   localStorage["orion-site-festival"]  last value from site.php: "auto" | "off" | festival id
 *   localStorage["orion-festive"]        "off" when the visitor turned it off
 */
import { DEFAULT_SETUPS_API } from '../data/site';
import {
  FESTIVALS,
  getFestivalTagline,
  resolveActiveFestivalContext,
  type FestivalId,
} from '../data/festivals';

export const SITE_FESTIVAL_KEY = 'orion-site-festival';
export const USER_FESTIVE_KEY = 'orion-festive';

const API = (import.meta.env.PUBLIC_SETUPS_API || DEFAULT_SETUPS_API).replace(/\/+$/, '');
const root = document.documentElement;

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

/** What the admin chose: "off", "auto" or any of the 14 festival ids. Unknown until site.php answers once. */
export function adminFestival(): string {
  return read(SITE_FESTIVAL_KEY) || 'off';
}

/** Resolved festival context (QA query params override when present; otherwise admin choice or solar/lunar auto). */
export function currentFestivalContext(): { id: FestivalId; tagline: string; date: Date; isPreview: boolean } {
  const ctx = resolveActiveFestivalContext();
  if (ctx.isPreview) return ctx;
  const a = adminFestival();
  if (a in FESTIVALS) {
    const id = a as FestivalId;
    return { id, tagline: getFestivalTagline(id, ctx.date), date: ctx.date, isPreview: false };
  }
  return ctx;
}

/** The festival shown when festive is on. */
export function currentFestival(): FestivalId {
  return currentFestivalContext().id;
}

export function festiveAvailable(): boolean {
  return currentFestivalContext().isPreview || adminFestival() !== 'off';
}

export function festiveActive(): boolean {
  return root.getAttribute('data-skin') === 'velvet' && !root.hasAttribute('data-accent');
}

/** Puts the page in the state the admin's choice and the visitor's switch say. */
export function applyFestive(): void {
  const ctx = currentFestivalContext();
  const available = ctx.isPreview || adminFestival() !== 'off';
  root.toggleAttribute('data-festive-none', !available);
  const on = ctx.isPreview || (available && read(USER_FESTIVE_KEY) !== 'off');
  if (on) {
    root.setAttribute('data-skin', 'velvet');
    root.setAttribute('data-festival', ctx.id);
    root.removeAttribute('data-accent');
  } else if (festiveActive() || !root.hasAttribute('data-accent')) {
    root.removeAttribute('data-skin');
    root.setAttribute('data-accent', 'orange');
  }
}

/** The visitor's switch. */
export function setFestiveOn(on: boolean): void {
  write(USER_FESTIVE_KEY, on ? 'on' : 'off');
  applyFestive();
}

let fetched = false;

/** Asks site.php for the admin's choice (once per page), and applies it if it changed. */
export function refreshSiteFestival(): void {
  if (fetched) return;
  fetched = true;
  const go = () =>
    fetch(`${API}/site.php`, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { festival?: unknown } | null) => {
        if (!j) return;
        const f = String(j.festival ?? 'off');
        const value = f === 'auto' || f === 'off' || f in FESTIVALS ? f : 'off';
        if (value !== adminFestival()) {
          write(SITE_FESTIVAL_KEY, value);
          applyFestive();
        }
      })
      .catch(() => {});
  const idle = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void })
    .requestIdleCallback;
  if (idle) idle(go, { timeout: 4000 });
  else setTimeout(go, 1500);
}
