/**
 * The app drawer, painted onto the phone's 486×1080 screen canvas:
 *   step 0      swipe up from the home screen and the drawer rises over a frosted wallpaper
 *   steps 1..n  the drawer's pages flip with each of Halcyon's page transitions
 *
 * The transition maths is a port of applyPageTransition() in the app (OrionAnimations.kt):
 * same pageOffset convention, pivots, angles, scales, alphas and camera distances, drawn with a
 * real perspective projection (strip-sliced) so Cube, Flip, Fold, Revolver and Roll turn in depth.
 * Used by the WebGL phone and by the plain-canvas fallback alike.
 */
import { DRAWER_PAGES, faApp, faFit, faGlyph } from '../data/faApps';
import { getBrandTileCanvas, glyphPath } from './brandTilesCanvas';

export type PageStyle =
  | 'slide' | 'cube' | 'revolver' | 'carousel' | 'flip' | 'fold' | 'accordion'
  | 'stack' | 'fan' | 'throw' | 'zoom' | 'roll' | 'blur';

// The site shows the five most striking of the app's 13; the painter can draw them all.
export const DRAWER_TRANSITIONS: { id: PageStyle; name: string; mega: string; desc: string }[] = [
  { id: 'cube', name: 'Cube', mega: 'CUBE', desc: 'Pages turn on the edge of a 3D cube.' },
  { id: 'revolver', name: 'Revolver', mega: 'REVOLVER', desc: 'The page spins on its centre and sinks back.' },
  { id: 'flip', name: 'Flip', mega: 'FLIP', desc: 'A full 180° card turn.' },
  { id: 'fold', name: 'Fold', mega: 'FOLD', desc: 'Pages fold in from the edge like paper.' },
  { id: 'throw', name: 'Throw', mega: 'THROW', desc: 'The page is tossed away, spinning.' },
];

/** The last step: swipe down and the drawer morphs back into the home screen. */
export const DRAWER_CLOSE = {
  id: 'close',
  name: 'Swipe down',
  mega: 'HOME',
  desc: 'Swipe down: the drawer melts back into your home screen.',
} as const;

/** Step 0 is the swipe up, then one step per transition, then the swipe back down. */
export const DRAWER_STEPS = 1 + DRAWER_TRANSITIONS.length + 1;

const W = 486;
const H = 1080;
// Grid viewport (right of the category rail, under the search bar)
const VX = 92;
const VY = 152;
const VW = 386;
const VH = 860;
const RAIL_W = 80;
const RAIL_Y0 = 196;
const RAIL_STEP = 138;
/** Device px per our px for translations the app gives in pixels (page ≈ 885 device px wide). */
const DEV = VW / 885;
/** Compose camera distance (×72 dpi × density, scaled to this page): perspective strength. */
const CAM = 72 * 2.625 * DEV;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Smootherstep: no overshoot, so scrubbing forwards and backwards looks the same. */
const smoother = (t: number) => {
  const x = clamp(t, 0, 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
};

interface Layer {
  sx: number; sy: number; rotY: number; rotX: number; rotZ: number;
  alpha: number; ox: number; oy: number; tx: number; ty: number; cd: number; blur: number;
}

/** applyPageTransition() from the app, for one page at `o` (= page - current - fraction). */
function layerFor(style: PageStyle, o: number): Layer {
  const L: Layer = { sx: 1, sy: 1, rotY: 0, rotX: 0, rotZ: 0, alpha: 1, ox: 0.5, oy: 0.5, tx: 0, ty: 0, cd: 8, blur: 0 };
  const a = clamp(Math.abs(o), 0, 1);
  const sc = (v: number) => {
    L.sx = v;
    L.sy = v;
  };
  switch (style) {
    case 'slide':
      sc(clamp(1 - a * 0.035, 0.965, 1));
      L.alpha = clamp(1 - a * 0.22, 0.78, 1);
      break;
    case 'cube':
      L.cd = 24;
      if (o !== 0) {
        L.ox = o > 0 ? 0 : 1;
        L.rotY = o * 90;
        L.alpha = clamp(1 - a * 0.35, 0.1, 1);
      }
      break;
    case 'revolver':
      L.cd = 28;
      L.rotY = o * 65;
      sc(clamp(1 - a * 0.25, 0.75, 1));
      L.alpha = clamp(1 - a * 0.5, 0.1, 1);
      break;
    case 'carousel':
      L.cd = 30;
      sc(clamp(1 - a * 0.3, 0.7, 1));
      L.ox = o > 0 ? 0.2 : 0.8;
      L.rotY = -o * 45;
      L.alpha = clamp(1 - a * 0.45, 0.2, 1);
      L.tx = -o * VW * 0.25;
      break;
    case 'flip':
      L.cd = 32;
      L.rotY = o * 180;
      L.alpha = a <= 0.5 ? 1 : 0;
      sc(clamp(1 - a * 0.15, 0.85, 1));
      break;
    case 'fold':
      L.cd = 28;
      if (o !== 0) {
        L.ox = o > 0 ? 0 : 1;
        L.rotY = -o * 90;
        L.alpha = clamp(1 - a * 0.4, 0, 1);
      }
      break;
    case 'stack':
      if (o <= 0) {
        sc(clamp(1 + o * 0.15, 0.85, 1));
        L.alpha = clamp(1 + o * 0.5, 0, 1);
        L.tx = -o * VW * 0.8;
      }
      break;
    case 'accordion':
      if (o !== 0) {
        L.ox = o > 0 ? 0 : 1;
        L.sx = clamp(1 - a, 0, 1);
        L.alpha = clamp(1 - a * 0.4, 0, 1);
      }
      break;
    case 'fan':
      L.oy = 1;
      L.rotZ = o * 22;
      sc(clamp(1 - a * 0.15, 0.85, 1));
      L.alpha = clamp(1 - a * 0.35, 0, 1);
      break;
    case 'throw':
      sc(clamp(1 - a * 0.4, 0.6, 1));
      L.rotZ = o * 30;
      L.alpha = clamp(1 - a * 0.7, 0, 1);
      L.ty = a * 180 * DEV;
      break;
    case 'zoom':
      sc(clamp(1 - a * 0.35, 0.65, 1));
      L.alpha = clamp(1 - a * 0.9, 0, 1);
      break;
    case 'roll':
      L.cd = 26;
      L.rotX = o * 70;
      sc(clamp(1 - a * 0.2, 0.8, 1));
      L.alpha = clamp(1 - a * 0.4, 0.1, 1);
      break;
    case 'blur':
      sc(clamp(1 - a * 0.08, 0.92, 1));
      L.alpha = clamp(1 - a * 0.85, 0, 1);
      L.blur = a * 14;
      break;
  }
  return L;
}

/** Draw a page with its layer transform; 3D rotations are projected in thin strips. */
function drawLayer(ctx: CanvasRenderingContext2D, src: HTMLCanvasElement, L: Layer, px: number, py: number, strips: number) {
  if (L.alpha <= 0.004 || L.sx <= 0.001 || L.sy <= 0.001) return;
  ctx.save();
  ctx.globalAlpha *= L.alpha;
  if (L.blur > 0.3) ctx.filter = `blur(${L.blur.toFixed(1)}px)`;
  const cx = px + L.ox * VW + L.tx;
  const cy = py + L.oy * VH + L.ty;
  const sw = src.width;
  const sh = src.height;

  if (!L.rotY && !L.rotX) {
    ctx.translate(cx, cy);
    if (L.rotZ) ctx.rotate((L.rotZ * Math.PI) / 180);
    ctx.scale(L.sx, L.sy);
    ctx.drawImage(src, -L.ox * VW, -L.oy * VH, VW, VH);
    ctx.restore();
    return;
  }

  const D = L.cd * CAM;
  if (L.rotY) {
    const th = (L.rotY * Math.PI) / 180;
    const c = Math.cos(th);
    const s = Math.sin(th);
    for (let i = 0; i < strips; i++) {
      const u0 = i / strips;
      const u1 = (i + 1) / strips;
      const l0 = (u0 - L.ox) * VW * L.sx;
      const l1 = (u1 - L.ox) * VW * L.sx;
      const z0 = l0 * s;
      const z1 = l1 * s;
      const zm = (z0 + z1) / 2;
      if (D + z0 < 8 || D + z1 < 8) continue;
      const x0 = cx + (l0 * c * D) / (D + z0);
      const x1 = cx + (l1 * c * D) / (D + z1);
      if (x1 - x0 < 0.05) continue; // seen edge-on or from behind
      const f = D / (D + zm);
      const h = VH * L.sy * f;
      ctx.drawImage(src, u0 * sw, 0, (u1 - u0) * sw, sh, x0, cy - L.oy * h, x1 - x0 + 0.6, h);
    }
  } else {
    const th = (L.rotX * Math.PI) / 180;
    const c = Math.cos(th);
    const s = Math.sin(th);
    for (let i = 0; i < strips; i++) {
      const v0 = i / strips;
      const v1 = (i + 1) / strips;
      const l0 = (v0 - L.oy) * VH * L.sy;
      const l1 = (v1 - L.oy) * VH * L.sy;
      const z0 = l0 * s;
      const z1 = l1 * s;
      const zm = (z0 + z1) / 2;
      if (D + z0 < 8 || D + z1 < 8) continue;
      const y0 = cy + (l0 * c * D) / (D + z0);
      const y1 = cy + (l1 * c * D) / (D + z1);
      if (y1 - y0 < 0.05) continue;
      const f = D / (D + zm);
      const w = VW * L.sx * f;
      ctx.drawImage(src, 0, v0 * sh, sw, (v1 - v0) * sh, cx - L.ox * w, y0, w, y1 - y0 + 0.6);
    }
  }
  ctx.restore();
}

function fitLabel(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t + '…';
}

export interface DrawerPainter {
  /** Paint step `step` at progress `t` (0..1). Returns false while the wallpaper is still loading. */
  paint(ctx: CanvasRenderingContext2D, step: number, t: number): boolean;
}

/**
 * @param home the home screen shown before the swipe; its wallpaper, frosted, backs the drawer.
 */
/**
 * @param ss supersampling: app pages are built at ss× so icons and labels stay crisp on a
 *   screen canvas that is itself ss× (drawLayer reads the source size, so nothing else changes).
 */
export function createDrawerPainter(home: HTMLImageElement, lite = false, ss = 1): DrawerPainter {
  const strips = lite ? 22 : 44;
  let frosted: HTMLCanvasElement | null = null;
  let pages: HTMLCanvasElement[] | null = null;

  const ready = () => home.complete && home.naturalWidth > 0;

  function buildFrosted(): HTMLCanvasElement {
    // Cheap, browser-independent blur: shrink hard, then scale back up smoothly (twice).
    const small = document.createElement('canvas');
    small.width = 14;
    small.height = 31;
    const sctx = small.getContext('2d')!;
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(home, 0, 0, small.width, small.height);
    const mid = document.createElement('canvas');
    mid.width = 54;
    mid.height = 120;
    const mctx = mid.getContext('2d')!;
    mctx.imageSmoothingQuality = 'high';
    mctx.drawImage(small, 0, 0, mid.width, mid.height);
    const out = document.createElement('canvas');
    out.width = W;
    out.height = H;
    const octx = out.getContext('2d')!;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(mid, 0, 0, W, H);
    octx.fillStyle = 'rgba(6,7,10,0.38)';
    octx.fillRect(0, 0, W, H);
    return out;
  }

  function buildPage(apps: string[]): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = Math.round(VW * ss);
    c.height = Math.round(VH * ss);
    const g = c.getContext('2d')!;
    g.scale(ss, ss);
    const cols = 4;
    const cellW = VW / cols;
    const icon = 66;
    const rowH = 128;
    g.font = '500 13px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'top';
    apps.forEach((id, i) => {
      const r = Math.floor(i / cols);
      const col = i % cols;
      const x = col * cellW + (cellW - icon) / 2;
      const y = 22 + r * rowH;
      g.save();
      g.shadowColor = 'rgba(0,0,0,0.28)';
      g.shadowBlur = 10;
      g.shadowOffsetY = 4;
      g.beginPath();
      g.roundRect(x, y, icon, icon, icon * 0.3);
      g.fillStyle = '#000';
      g.fill();
      g.restore();
      g.save();
      g.beginPath();
      g.roundRect(x, y, icon, icon, icon * 0.3);
      g.clip();
      g.drawImage(getBrandTileCanvas(id, ss > 1.5 ? 192 : 132), x, y, icon, icon);
      g.restore();
      g.save();
      g.fillStyle = 'rgba(255,255,255,0.94)';
      g.shadowColor = 'rgba(0,0,0,0.55)';
      g.shadowBlur = 4;
      g.fillText(fitLabel(g, faApp(id).label, cellW - 8), col * cellW + cellW / 2, y + icon + 8);
      g.restore();
    });
    return c;
  }

  function drawGlyph(ctx: CanvasRenderingContext2D, icon: Parameters<typeof faGlyph>[0], cx: number, cy: number, size: number, col: string) {
    const { d } = faGlyph(icon);
    const { x, y, k } = faFit(icon, size, 1);
    ctx.save();
    ctx.translate(cx - size / 2 + x, cy - size / 2 + y);
    ctx.scale(k, k);
    ctx.fillStyle = col;
    ctx.fill(glyphPath(d));
    ctx.restore();
  }

  /** Search bar, category rail (with its indicator at `railPos`), handle. */
  function drawChrome(ctx: CanvasRenderingContext2D, railPos: number) {
    // Status bar
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '600 16px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('8:24', 26, 34);
    ctx.fillRect(W - 50, 28, 22, 11);
    ctx.fillRect(W - 27, 31, 2, 5);

    // Category rail
    ctx.fillStyle = 'rgba(0,0,0,0.20)';
    ctx.fillRect(0, 0, RAIL_W, H);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(RAIL_W - 1, 0, 1, H);
    DRAWER_PAGES.forEach((p, i) => {
      const cy = RAIL_Y0 + i * RAIL_STEP;
      const on = clamp(1 - Math.abs(railPos - i), 0, 1);
      const col = `rgba(255,255,255,${(0.42 + 0.56 * on).toFixed(3)})`;
      drawGlyph(ctx, p.icon, RAIL_W / 2, cy, 26, col);
      ctx.fillStyle = col;
      ctx.font = '700 10.5px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(p.label, RAIL_W / 2, cy + 22);
    });
    const iy = RAIL_Y0 + railPos * RAIL_STEP + 6;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(RAIL_W - 5, iy - 24, 3.5, 48, 2);
    ctx.fill();

    // Search bar + overflow button
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.strokeStyle = 'rgba(255,255,255,0.26)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(VX + 4, 70, 314, 56, 28);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(VX + 356, 98, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.arc(VX + 356, 98 + k * 7, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(VX + 36, 96, 8, 0, Math.PI * 2);
    ctx.moveTo(VX + 42, 102);
    ctx.lineTo(VX + 48, 108);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.font = '400 16px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Search apps, contacts…', VX + 60, 98);

    // Gesture handle
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.roundRect(W / 2 - 54, H - 22, 108, 5, 3);
    ctx.fill();
  }

  /** Pages `from` → `to` with the given transition at progress t. */
  function drawPager(ctx: CanvasRenderingContext2D, style: PageStyle, from: number, to: number, t: number) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(VX, VY, VW, VH);
    ctx.clip();
    const pair: [HTMLCanvasElement, number][] = [
      [pages![from], -t],
      [pages![to], 1 - t],
    ];
    for (const [src, o] of pair) {
      const px = VX + o * VW;
      if (px >= VX + VW || px + VW <= VX) continue;
      ctx.save();
      ctx.beginPath();
      ctx.rect(px, VY, VW, VH); // each page clips to its own bounds, as in the app
      ctx.clip();
      drawLayer(ctx, src, layerFor(style, o), px, VY, strips);
      ctx.restore();
    }
    ctx.restore();
  }

  /**
   * Home ⇄ drawer morph. `open` is how far the drawer is open (0 = home, 1 = drawer); the frame is
   * a pure function of `open`, so scrolling back plays exactly the same frames in reverse. The home
   * sinks and blurs into the frosted backdrop while the drawer's rows rise in a soft stagger.
   * `t` drives only the finger hint, which moves up when opening and down when closing.
   */
  function paintMorph(ctx: CanvasRenderingContext2D, open: number, page: number, t: number, closing: boolean) {
    const k = smoother(open);
    // Home sinks back a little; the frosted copy of the same wallpaper fades in over it (= blur)
    ctx.save();
    const hs = 1 - 0.07 * k;
    ctx.translate(W / 2, H / 2);
    ctx.scale(hs, hs);
    ctx.drawImage(home, -W / 2, -H / 2, W, H);
    ctx.restore();
    if (k > 0.001) {
      ctx.save();
      ctx.globalAlpha *= k;
      ctx.drawImage(frosted!, 0, 0);
      ctx.restore();
    }

    // Chrome (rail, search) rises with the sheet
    const sheet = smoother((open - 0.05) / 0.75);
    if (sheet > 0.001) {
      ctx.save();
      ctx.globalAlpha *= sheet;
      ctx.translate(0, (1 - sheet) * H * 0.16);
      drawChrome(ctx, page);
      ctx.restore();
    }

    // Grid rows rise one after another, each settling from a little lower and smaller
    const src = pages![page];
    const rowH = 128;
    const rows = Math.ceil(src.height / rowH);
    for (let r = 0; r < rows; r++) {
      const e = smoother((open - 0.12 - r * 0.045) / 0.62);
      if (e <= 0.001) continue;
      const y = VY + r * rowH;
      const off = (1 - e) * (H * 0.2 + r * 18);
      const s = 0.9 + 0.1 * e;
      const h = Math.min(rowH, src.height - r * rowH);
      ctx.save();
      ctx.globalAlpha *= e;
      ctx.translate(VX + VW / 2, y + off + h / 2);
      ctx.scale(s, s);
      ctx.drawImage(src, 0, r * rowH, VW, h, -VW / 2, -h / 2, VW, h);
      ctx.restore();
    }

    // Finger hint tracing the swipe
    if (t < 0.7) {
      const f = t / 0.7;
      const fy = closing ? H - 540 + f * 430 : H - 110 - f * 430;
      ctx.save();
      ctx.globalAlpha *= Math.sin(f * Math.PI) * 0.9;
      // The trail follows behind the fingertip: below it going up, above it going down
      const tail = closing ? fy - 170 : fy + 170;
      const grad = ctx.createLinearGradient(0, fy, 0, tail);
      grad.addColorStop(0, 'rgba(255,255,255,0.55)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(W / 2 - 3, Math.min(fy, tail), 6, 170);
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath();
      ctx.arc(W / 2, fy, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  return {
    paint(ctx, step, t) {
      ctx.fillStyle = '#07080B';
      ctx.fillRect(0, 0, W, H);
      if (!ready()) return false;
      if (!frosted) frosted = buildFrosted();
      if (!pages) pages = DRAWER_PAGES.map((p) => buildPage(p.apps));

      const n = pages.length;
      if (step <= 0) {
        paintMorph(ctx, t, 0, t, false);
        return true;
      }
      if (step > DRAWER_TRANSITIONS.length) {
        // Close from the page the last transition landed on
        paintMorph(ctx, 1 - t, DRAWER_TRANSITIONS.length % n, t, true);
        return true;
      }
      const from = (step - 1) % n;
      const to = step % n;
      const e = easeInOutCubic(clamp(t, 0, 1));
      ctx.drawImage(frosted, 0, 0);
      drawChrome(ctx, from + (to - from) * e);
      drawPager(ctx, DRAWER_TRANSITIONS[step - 1].id, from, to, e);
      return true;
    },
  };
}
