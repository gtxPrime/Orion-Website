/**
 * Shared Depth Clock & Studio renderer for /docs (3D Halcyon Phone Twin + mobile canvas fallback).
 * Composites two-layer foreground subject mattes (Zen, Halcyon Noir, The Batman, Vice City, Miles)
 * with Behind / Fit around / Front digit adaptation, Width/Height/Y sliders, and overscanned
 * Background-only blur (keeping foreground cutouts razor-sharp with optical rim separation).
 */

export const CLOCK_STYLES = [
  { id: 'brush', label: 'Brush', family: 'Clock Caveat Brush', outline: true },
  { id: 'poster', label: 'Poster', family: 'Clock Bebas' },
  { id: 'bold', label: 'Bold', family: 'Clock Anton' },
  { id: 'editorial', label: 'Editorial', family: 'Clock Instrument' },
  { id: 'bubble', label: 'Bubble', family: 'Clock Fredoka' },
  { id: 'dots', label: 'Dots', family: 'Clock Doto' },
  { id: 'neon', label: 'Neon', family: 'Clock Monoton' },
  { id: 'wide', label: 'Wide', family: 'Clock Unbounded' },
  { id: 'vogue', label: 'Vogue', family: 'Clock Bodoni' },
] as const;

export const CLOCK_COLORS = [
  { id: 'ink', label: 'Ink', value: '#2A2926' },
  { id: 'cream', label: 'Cream', value: '#FBF6E6' },
  { id: 'sage', label: 'Sage', value: '#566F52' },
  { id: 'straw', label: 'Straw', value: '#A9874C' },
  { id: 'orion', label: 'Halcyon orange', value: '#FF6A36' },
  { id: 'rose', label: 'Rose', value: '#E0708F' },
] as const;

export interface DepthSubjectDef {
  id: string;
  label: string;
  bgUrl: string;
  fgUrl: string;
  isLightBg: boolean;
  defaultColor: string;
  defaultStyle: string;
  defaultWidth: number;
  defaultHeight: number;
  defaultFitY: number;
  behindScanY: number;
}

export const CLOCK_SUBJECTS: DepthSubjectDef[] = [
  {
    id: 'zen',
    label: 'Zen Monk',
    bgUrl: '/wallpapers/zen-bg.webp',
    fgUrl: '/wallpapers/zen-subject.webp',
    isLightBg: true,
    defaultColor: '#2A2926',
    defaultStyle: 'brush',
    defaultWidth: 86,
    defaultHeight: 40,
    defaultFitY: 16,
    behindScanY: 0.25,
  },
  {
    id: 'noir',
    label: 'Halcyon Noir',
    bgUrl: '/wallpapers/orion-noir-bg.webp',
    fgUrl: '/wallpapers/orion-noir-subject.webp',
    isLightBg: false,
    defaultColor: '#FBF6E6',
    defaultStyle: 'poster',
    defaultWidth: 84,
    defaultHeight: 48,
    defaultFitY: 15,
    behindScanY: 0.30,
  },
  {
    id: 'batman',
    label: 'The Batman',
    bgUrl: '/wallpapers/batman-bg.webp',
    fgUrl: '/wallpapers/batman-subject.webp',
    isLightBg: false,
    defaultColor: '#FF6A36',
    defaultStyle: 'poster',
    defaultWidth: 86,
    defaultHeight: 54,
    defaultFitY: 10,
    behindScanY: 0.14,
  },
  {
    id: 'vice',
    label: 'Vice City',
    bgUrl: '/wallpapers/vice-bg.webp',
    fgUrl: '/wallpapers/vice-subject.webp',
    isLightBg: false,
    defaultColor: '#FBF6E6',
    defaultStyle: 'bold',
    defaultWidth: 84,
    defaultHeight: 46,
    defaultFitY: 11,
    behindScanY: 0.20,
  },
  {
    id: 'miles',
    label: 'Miles Morales',
    bgUrl: '/wallpapers/miles-bg.webp',
    fgUrl: '/wallpapers/miles-subject.webp',
    isLightBg: false,
    defaultColor: '#FBF6E6',
    defaultStyle: 'bold',
    defaultWidth: 84,
    defaultHeight: 48,
    defaultFitY: 9,
    behindScanY: 0.12,
  },
];

export type DepthLayerMode = 'behind' | 'fit' | 'front';

export interface DepthClockOptions {
  subjectId?: string;
  mode?: DepthLayerMode;
  styleId?: string;
  color?: string;
  widthPct?: number;  // 25..100 (% of phone width)
  heightPct?: number; // 8..70 (% of phone height)
  clockY?: number;    // 6..62 (% from top)
  wpBlur?: number;    // 0..14 (px bokeh blur on background layer only)
}

interface AssetEntry {
  bg: HTMLImageElement;
  fg: HTMLImageElement;
  mask?: Uint8ClampedArray;
  ready: boolean;
}

const MW = 135;
const MH = 300;
const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export function createDepthClockPainter(onReady?: () => void) {
  const assets = new Map<string, AssetEntry>();
  const fontsLoaded = new Set<string>();

  let glyphLayer: HTMLCanvasElement | null = null;
  let ringLayer: HTMLCanvasElement | null = null;
  let bgBlurLayer: HTMLCanvasElement | null = null;

  function ensureLayers(w: number, h: number) {
    if (!glyphLayer) {
      glyphLayer = document.createElement('canvas');
      ringLayer = document.createElement('canvas');
      bgBlurLayer = document.createElement('canvas');
    }
    if (glyphLayer.width !== w || glyphLayer.height !== h) {
      glyphLayer.width = ringLayer!.width = w;
      glyphLayer.height = ringLayer!.height = h;
    }
    return { gctx: glyphLayer.getContext('2d')!, rctx: ringLayer!.getContext('2d')!, bCanvas: bgBlurLayer! };
  }

  function ensureFont(family: string) {
    if (fontsLoaded.has(family) || typeof document === 'undefined' || !document.fonts) return;
    fontsLoaded.add(family);
    document.fonts
      .load(`100px '${family}'`, '0123456789:')
      .then(() => onReady?.())
      .catch(() => {});
  }

  function buildMask(fgImg: HTMLImageElement): Uint8ClampedArray | undefined {
    try {
      const c = document.createElement('canvas');
      c.width = MW;
      c.height = MH;
      const g = c.getContext('2d', { willReadFrequently: true });
      if (!g) return undefined;
      // Cover-crop onto MWxMH identically to drawCover so coordinates align pixel-for-pixel
      const tr = MW / MH;
      const sr = fgImg.naturalWidth / fgImg.naturalHeight;
      let sw = fgImg.naturalWidth;
      let sh = fgImg.naturalHeight;
      let sx = 0;
      let sy = 0;
      if (sr > tr) {
        sw = sh * tr;
        sx = (fgImg.naturalWidth - sw) / 2;
      } else {
        sh = sw / tr;
        sy = (fgImg.naturalHeight - sh) / 2;
      }
      g.drawImage(fgImg, sx, sy, sw, sh, 0, 0, MW, MH);
      return g.getImageData(0, 0, MW, MH).data;
    } catch {
      return undefined;
    }
  }

  function ensureSubject(def: DepthSubjectDef): AssetEntry {
    const existing = assets.get(def.id);
    if (existing) return existing;

    const bg = new Image();
    const fg = new Image();
    bg.decoding = 'async';
    fg.decoding = 'async';
    const entry: AssetEntry = { bg, fg, ready: false };

    const checkReady = () => {
      const bgOk = bg.complete && bg.naturalWidth > 0;
      const fgOk = fg.complete && fg.naturalWidth > 0;
      if (bgOk && fgOk) {
        if (!entry.mask) entry.mask = buildMask(fg);
        entry.ready = true;
        onReady?.();
      }
    };

    bg.onload = checkReady;
    fg.onload = checkReady;
    bg.src = def.bgUrl;
    fg.src = def.fgUrl;

    assets.set(def.id, entry);
    return entry;
  }

  /** Returns Y coordinate (in W×H canvas px) of highest opaque foreground pixel in columns [x0..x1] at or below yStart. */
  function subjectTop(mask: Uint8ClampedArray | undefined, W: number, H: number, x0: number, x1: number, yStart: number): number {
    if (!mask) return H;
    const kx = W / MW;
    const ky = H / MH;
    const c0 = Math.max(0, Math.floor(x0 / kx));
    const c1 = Math.min(MW - 1, Math.ceil(x1 / kx));
    const r0 = Math.max(0, Math.floor(yStart / ky));
    let best = MH;
    for (let c = c0; c <= c1; c++) {
      for (let r = r0; r < best; r++) {
        if (mask[(r * MW + c) * 4 + 3] > 60) {
          best = r;
          break;
        }
      }
    }
    return best * ky;
  }

  function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, W: number, H: number) {
    const tr = W / H;
    const sr = img.naturalWidth / img.naturalHeight;
    let sw = img.naturalWidth;
    let sh = img.naturalHeight;
    let sx = 0;
    let sy = 0;
    if (sr > tr) {
      sw = sh * tr;
      sx = (img.naturalWidth - sw) / 2;
    } else {
      sh = sw / tr;
      sy = (img.naturalHeight - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
  }

  /** Renders background with overscan padding so Gaussian blur never introduces dark border vignettes. */
  function drawBlurredBg(ctx: CanvasRenderingContext2D, bgImg: HTMLImageElement, W: number, H: number, blurPx: number) {
    if (blurPx <= 0.2) {
      drawCover(ctx, bgImg, W, H);
      return;
    }
    const { bCanvas } = ensureLayers(W, H);
    const pad = Math.ceil(blurPx * 2.4);
    const bw = W + pad * 2;
    const bh = H + pad * 2;
    if (bCanvas.width !== bw || bCanvas.height !== bh) {
      bCanvas.width = bw;
      bCanvas.height = bh;
    }
    const bctx = bCanvas.getContext('2d')!;
    bctx.clearRect(0, 0, bw, bh);
    bctx.save();
    bctx.filter = `blur(${blurPx}px)`;
    // Stretch cover slightly over the padded buffer so border kernels always sample valid wallpaper colors
    const tr = bw / bh;
    const sr = bgImg.naturalWidth / bgImg.naturalHeight;
    let sw = bgImg.naturalWidth;
    let sh = bgImg.naturalHeight;
    let sx = 0;
    let sy = 0;
    if (sr > tr) {
      sw = sh * tr;
      sx = (bgImg.naturalWidth - sw) / 2;
    } else {
      sh = sw / tr;
      sy = (bgImg.naturalHeight - sh) / 2;
    }
    bctx.drawImage(bgImg, sx, sy, sw, sh, 0, 0, bw, bh);
    bctx.restore();
    ctx.drawImage(bCanvas, pad, pad, W, H, 0, 0, W, H);
  }

  return {
    preloadDefault() {
      CLOCK_SUBJECTS.forEach((s, i) => {
        if (i < 3) ensureSubject(s);
      });
      ensureFont(CLOCK_STYLES[0].family);
    },

    paint(ctx: CanvasRenderingContext2D, W: number, H: number, opts: DepthClockOptions = {}): boolean {
      const subDef = CLOCK_SUBJECTS.find((s) => s.id === opts.subjectId) || CLOCK_SUBJECTS[0];
      const styleId = opts.styleId || subDef.defaultStyle;
      const stDef = CLOCK_STYLES.find((s) => s.id === styleId) || CLOCK_STYLES[0];
      const mode: DepthLayerMode = opts.mode || 'fit';
      const color = opts.color || subDef.defaultColor;
      const wpBlur = Math.max(0, Math.min(18, opts.wpBlur ?? 0));
      const isOutline = 'outline' in stDef && stDef.outline;

      ensureFont(stDef.family);
      const entry = ensureSubject(subDef);
      ctx.clearRect(0, 0, W, H);

      if (!entry.bg.complete || !entry.bg.naturalWidth) {
        ctx.fillStyle = subDef.isLightBg ? '#E9E1C8' : '#101218';
        ctx.fillRect(0, 0, W, H);
        return false;
      }

      // 1. Background plate (padded overscanned bokeh when wpBlur > 0)
      drawBlurredBg(ctx, entry.bg, W, H, wpBlur);

      // 2. Clock digit layout (with safe horizontal cushion for wide & outline glyphs)
      const now = new Date();
      const two = (n: number) => String(n).padStart(2, '0');
      const hh = two(now.getHours() % 12 || 12);
      const mm = two(now.getMinutes());
      const timeStr = `${hh}:${mm}`;
      const dateStr = `${DAYS[now.getDay()]}, ${MONTHS[now.getMonth()]} ${now.getDate()}`;

      const rawWidth = opts.widthPct ?? subDef.defaultWidth;
      const rawHeight = opts.heightPct ?? subDef.defaultHeight;
      // Keep outline/wide glyphs cleanly inside bezels
      const share = Math.min(isOutline ? 0.86 : 0.90, Math.max(0.25, rawWidth / 100));
      const heightShare = Math.min(0.70, Math.max(0.08, rawHeight / 100));
      const boxH = H * heightShare;

      ctx.save();
      ctx.font = `100px '${stDef.family}', sans-serif`;
      ctx.textBaseline = 'alphabetic';
      const rawWidths = timeStr.split('').map((ch) => ctx.measureText(ch).width);
      const gap = 6;
      const sum = rawWidths.reduce((a, b) => a + b, 0) + gap * 4;
      const F = (100 * W * share) / Math.max(1, sum);
      const k = F / 100;
      ctx.font = `${F}px '${stDef.family}', sans-serif`;
      const gh = ctx.measureText('0').actualBoundingBoxAscent || F * 0.7;
      const ws = rawWidths.map((w) => w * k);
      const totalW = sum * k;
      let cx = (W - totalW) / 2;
      const xs = ws.map((w) => {
        const at = cx;
        cx += w + gap * k;
        return at;
      });
      ctx.restore();

      // Compute anchor top Y identically to ClockStudio behindTop() unless user dragged / slid Clock Y explicitly
      let clockTop = H * ((opts.clockY ?? subDef.defaultFitY) / 100);
      if (mode === 'behind' && opts.clockY === undefined && entry.mask) {
        const markTop = subjectTop(entry.mask, W, H, xs[0], xs[4] + ws[4], H * subDef.behindScanY);
        clockTop = Math.max(H * 0.085, Math.min(H * 0.62, markTop - boxH * 0.56));
      } else if (mode === 'front' && opts.clockY === undefined) {
        clockTop = H * 0.14;
      }

      // Compute per-digit vertical stretch: fills boxH in Behind/Front, or stretches until meeting subject alpha mask in Fit around
      const fullStretch = Math.max(0.32, boxH / Math.max(1, gh));
      const padBottom = Math.round(H * 0.011);
      const stretches = timeStr.split('').map((_, i) => {
        if (i === 2) return 1;
        if (mode !== 'fit' || !entry.mask) return fullStretch;
        const scanStart = Math.max(clockTop + gh * 0.28, H * Math.min(0.32, subDef.behindScanY));
        const bottom = subjectTop(entry.mask, W, H, xs[i] + ws[i] * 0.08, xs[i] + ws[i] * 0.92, scanStart) - padBottom;
        const fitStretch = (bottom - clockTop) / Math.max(1, gh);
        return Math.max(Math.min(0.85, fullStretch), Math.min(fullStretch, fitStretch));
      });

      // Date above digits
      ctx.save();
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.94;
      ctx.font = isOutline
        ? `${Math.round(W * 0.052)}px '${stDef.family}', system-ui, sans-serif`
        : `700 ${Math.round(W * 0.038)}px 'Geist', system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.shadowColor = isOutline ? 'transparent' : 'rgba(0,0,0,0.42)';
      ctx.shadowBlur = 12;
      ctx.fillText(dateStr, W / 2, Math.max(Math.round(H * 0.068), clockTop - 16));
      ctx.restore();

      // 3. Draw digits (composited behind foreground subject except in Front mode)
      const glow = stDef.family === 'Clock Monoton';
      const layers = isOutline ? ensureLayers(W, H) : null;
      const g = layers ? layers.gctx : ctx;
      if (layers) layers.gctx.clearRect(0, 0, W, H);

      g.save();
      g.font = `${F}px '${stDef.family}', sans-serif`;
      g.textBaseline = 'alphabetic';
      g.textAlign = 'left';
      g.fillStyle = isOutline ? '#000' : color;
      if (!isOutline) {
        g.shadowColor = glow ? color : 'rgba(0,0,0,0.34)';
        g.shadowBlur = glow ? 24 : 18;
        g.shadowOffsetY = glow ? 0 : 4;
      }
      timeStr.split('').forEach((ch, i) => {
        g.save();
        if (i === 2) {
          g.translate(xs[i], clockTop + ((Math.min(stretches[1], stretches[3]) - 1) * gh) / 2);
        } else {
          g.translate(xs[i], clockTop);
          g.scale(1, stretches[i]);
        }
        g.fillText(ch, 0, gh);
        g.restore();
      });
      g.restore();

      if (layers && isOutline) {
        const d = Math.max(3, F * 0.034);
        const { gctx, rctx } = layers;
        rctx.clearRect(0, 0, W, H);
        rctx.globalCompositeOperation = 'source-over';
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          rctx.drawImage(glyphLayer!, Math.cos(a) * d, Math.sin(a) * d);
        }
        rctx.globalCompositeOperation = 'source-in';
        rctx.fillStyle = color;
        rctx.fillRect(0, 0, W, H);
        rctx.globalCompositeOperation = 'destination-out';
        rctx.drawImage(glyphLayer!, 0, 0);

        gctx.globalCompositeOperation = 'source-in';
        gctx.fillStyle = subDef.isLightBg ? 'rgba(255, 252, 240, 0.24)' : 'rgba(255, 255, 255, 0.14)';
        gctx.fillRect(0, 0, W, H);
        gctx.globalCompositeOperation = 'source-over';
        rctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(glyphLayer!, 0, 0);
        ctx.drawImage(ringLayer!, 0, 0);
      }

      // 4. Foreground subject cutout (razor-sharp over both blurred background and occluded digits!)
      if (mode !== 'front' && entry.fg.complete && entry.fg.naturalWidth > 0) {
        ctx.save();
        if (wpBlur > 0) {
          ctx.shadowColor = 'rgba(0,0,0,0.45)';
          ctx.shadowBlur = Math.round(wpBlur * 1.3);
        }
        drawCover(ctx, entry.fg, W, H);
        ctx.restore();
      }

      // 5. Status bar + frosted search pill
      const ink = subDef.isLightBg && mode !== 'front' ? 'rgba(32,31,28,0.86)' : 'rgba(245,244,240,0.9)';
      ctx.save();
      ctx.fillStyle = ink;
      ctx.font = `600 ${Math.round(W * 0.034)}px 'Geist', system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(timeStr, Math.round(W * 0.062), Math.round(H * 0.038));
      ctx.fillRect(W - Math.round(W * 0.11), Math.round(H * 0.032), Math.round(W * 0.048), Math.round(H * 0.011));

      ctx.fillStyle = subDef.isLightBg ? 'rgba(255,255,255,0.42)' : 'rgba(18,20,28,0.52)';
      ctx.strokeStyle = subDef.isLightBg ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.20)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(Math.round(W * 0.07), H - Math.round(H * 0.105), W - Math.round(W * 0.14), Math.round(H * 0.052), 28);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = subDef.isLightBg ? 'rgba(32,31,28,0.68)' : 'rgba(255,255,255,0.68)';
      ctx.font = `400 ${Math.round(W * 0.033)}px 'Geist', system-ui, sans-serif`;
      ctx.fillText('Search apps, contacts…', Math.round(W * 0.145), H - Math.round(H * 0.079));
      ctx.restore();

      return true;
    },
  };
}
