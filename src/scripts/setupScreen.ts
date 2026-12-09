/**
 * A setup's home screen and app drawer, drawn flat from its backup.json the way Orion lays them
 * out on a phone. Geometry is ported from the app:
 *   - depth clock: DepthClockFaces.kt (Tower / Stack / Duo / Slim slots, digits fitted by the
 *     ink bounds of "0", the date line, each effect's stroke / shadow / glow), placed in its
 *     saved box, behind the wallpaper's subject (the phone's own cut-out when the file has one,
 *     else cut out in the browser, see subjectMask)
 *   - colours: DepthClockLayer.baseClockColor / adjustClockColor, ClockWidget.resolveClockColor,
 *     WallpaperTones (Material's quantizer, score and tonal-spot scheme, as the app); a newer
 *     file's preview.json carries the colours the phone itself worked out, used first
 *   - clock fonts: the app's own font files (public/fonts/orion-clock, ClockWidget font map)
 *   - home: the grid of gridColumns × gridRows, widgets in their saved cells (HomeCell.decode)
 *   - drawer: background effect, search pill, tab bar (edge dock / pill), grid
 * Apps are samples: a shared setup never shows the creator's apps, and icon packs can't be drawn here.
 */
import { ICON_SHAPES } from './iconShapes';
import { getBrandTileCanvas, glyphPath } from './brandTilesCanvas';
import { faApp, faFit, faGlyph } from '../data/faApps';
import { Hct, Score, SchemeTonalSpot } from '@material/material-color-utilities';
import { quantizeCelebi } from './quantize';

type S = Record<string, unknown>;
export interface SetupTab { label: string; iconName: string }
export interface SetupWidget { provider: string; page: number; cell: number; spanCols: number; spanRows: number }
export interface SetupScreens { home: HTMLCanvasElement; drawer: HTMLCanvasElement }
/** The phone's own cut-out of the wallpaper's subject: where it sits on the wallpaper scaled to fullW × fullH. */
export interface SetupSubject { url: string; left: number; top: number; width: number; height: number; fullW: number; fullH: number }
/** preview.json from a newer Orion: what the phone itself worked out (screen size, clock colours). */
export interface SetupPreview {
  screen?: { widthDp: number; heightDp: number };
  clock?: { depthMain?: string; depthPartner?: string; classic?: string };
  tones?: string[];
  themedIcons?: { bg?: string; fg?: string };
}
export interface SetupExtras { subject?: SetupSubject | null; preview?: SetupPreview | null }

/** Logical screen in dp (a 20:9 phone), drawn at K device px per dp. */
/** The screen in dp: the phone's own when the file says (preview.json), else a common size. */
let SCREEN_W = 412;
let SCREEN_H = 916;
const K = 2.5;
const UI = 'Roboto, "Google Sans", "Geist", system-ui, sans-serif';

const num = (v: unknown, d: number) => (typeof v === 'number' && isFinite(v) ? v : d);
const str = (v: unknown, d: string) => (typeof v === 'string' && v ? v : d);
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
type Ctx = CanvasRenderingContext2D & { letterSpacing: string };

/* ---------- Clock fonts: the app's files ---------- */

const FONT_FILE: Record<string, string> = {
  ROUNDED_GEOMETRIC: 'fredoka_bold', HEAVY_CONDENSED: 'bebas_neue', ELEGANT_SERIF: 'playfair_serif', CURSIVE_SCRIPT: 'dancing_script',
  HANDWRITTEN_CUTE: 'caveat', SOFT_ROUNDED: 'quicksand', SYSTEM_SANS: 'space_grotesk', CYBER_MATRIX: 'share_tech_mono',
  FUTURISTIC: 'orbitron', PIXEL_RETRO: 'vt323', NEON_OUTLINE: 'monoton', BLOCK_SIGNAGE: 'bungee', ART_DECO: 'righteous',
  WIDE_EXTENDED: 'unbounded', GOTHIC: 'unifraktur', GLITCH: 'rubik_glitch', COMIC_BANG: 'bangers', COMIC_LUCKY: 'luckiest_guy',
  PUFFY: 'dynapuff', POSTER: 'anton', TALL_GOTHIC: 'big_shoulders', FAT_FACE: 'abril_fatface', BODONI: 'bodoni_moda',
  INSTRUMENT: 'instrument_serif', INSTRUMENT_ITALIC: 'instrument_serif_italic', GLOOCK: 'gloock', DOTS: 'doto',
  MAJOR_MONO: 'major_mono', BRUSH_MARKER: 'caveat_brush', LONDRINA: 'londrina_solid',
};
/** Android system families the app uses for the rest. */
const FONT_SYSTEM: Record<string, string> = {
  TECH_MONO: '"Roboto Mono", ui-monospace, monospace', CONDENSED: '"Roboto Condensed", "Arial Narrow", sans-serif',
  THIN: UI, BLACK: UI, CASUAL: '"Comic Neue", "Comic Sans MS", cursive', SERIF_MONO: '"Courier New", monospace', SMALL_CAPS: UI, CUSTOM: UI,
};
const SYSTEM_WEIGHT: Record<string, number> = { THIN: 100, BLACK: 900 };

/** Where the clock fonts are served, and whether a subject may be cut in the browser. The admin
 * panel (another host, a strict CSP) points the fonts at its own copy and cuts nothing. */
let fontBase = '/fonts/orion-clock/';
let liveMask = true;
export function configureRenderer(o: { fontBase?: string; liveMask?: boolean }) {
  if (o.fontBase) fontBase = o.fontBase.endsWith('/') ? o.fontBase : `${o.fontBase}/`;
  if (typeof o.liveMask === 'boolean') liveMask = o.liveMask;
}

const fontLoads = new Map<string, Promise<boolean>>();
function loadFont(file: string): Promise<boolean> {
  let p = fontLoads.get(file);
  if (!p) {
    const face = new FontFace(`OrionClock-${file}`, `url(${fontBase}${file}.woff2) format("woff2")`);
    p = face.load().then((f) => { document.fonts.add(f); return true; }).catch(() => false);
    fontLoads.set(file, p);
  }
  return p;
}

interface ClockFont { family: string; synth: boolean; fixedWeight?: number }
async function clockFont(s: S): Promise<ClockFont> {
  const id = str(s.clockFont, 'SYSTEM_SANS');
  const file = FONT_FILE[id];
  if (file && (await loadFont(file))) return { family: `"OrionClock-${file}"`, synth: false };
  return { family: FONT_SYSTEM[id] ?? UI, synth: true, fixedWeight: SYSTEM_WEIGHT[id] };
}
const weightOf = (f: ClockFont, wt: number) => f.fixedWeight ?? (f.synth ? wt : 400);

/* ---------- Colour ---------- */

type RGB = [number, number, number];
const hexRgb = (h: string): RGB => {
  const m = h.replace('#', '').match(/^([0-9a-f]{6})/i);
  const n = m ? parseInt(m[1], 16) : 0xffffff;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const argbRgb = (v: unknown): RGB => {
  const u = (typeof v === 'number' ? v : -1) >>> 0;
  return [(u >>> 16) & 255, (u >>> 8) & 255, u & 255];
};
const lum = ([r, g, b]: RGB) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c: RGB, a = 1) => `rgba(${c.map((v) => Math.round(clamp(v, 0, 255))).join(',')},${a})`;

const argbOf = ([r, g, b]: RGB) => ((0xff << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)) >>> 0;
const rgbOf = (v: number): RGB => [(v >>> 16) & 255, (v >>> 8) & 255, v & 255];
/** "#AARRGGBB" (preview.json) to a colour and its alpha. */
const hexArgb = (h: unknown): [RGB, number] | null => {
  if (typeof h !== 'string' || !/^#[0-9a-f]{8}$/i.test(h)) return null;
  const v = parseInt(h.slice(1), 16) >>> 0;
  return [rgbOf(v), ((v >>> 24) & 255) / 255];
};
const close = (a: number, b: number) => {
  const dr = ((a >>> 16) & 255) - ((b >>> 16) & 255), dg = ((a >>> 8) & 255) - ((b >>> 8) & 255), db = (a & 255) - (b & 255);
  return dr * dr + dg * dg + db * db < 18 * 18;
};

/** WallpaperTones.of(), with the same Material quantizer, score and tonal-spot scheme as the app. */
function wallTones(img: (CanvasImageSource & { width: number; height: number }) | null): RGB[] {
  if (!img || !img.width) return [];
  try {
    const w = 128, h = clamp(Math.round((w * img.height) / img.width), 1, 480);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    // Plain bilinear, like Android's createScaledBitmap: the quantizer is sensitive to it.
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'low';
    g.drawImage(img, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data;
    const px: number[] = [];
    for (let i = 0; i < d.length; i += 4) px.push(((d[i + 3] << 24) | (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]) >>> 0);
    const pop = quantizeCelebi(px, 128);
    const seeds = Score.score(pop, { desired: 4 });
    const exact = Score.score(pop, { desired: 6, fallbackColorARGB: seeds[0], filter: false });
    const common = [...pop.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4).map((e) => e[0]);
    const scheme = new SchemeTonalSpot(Hct.fromInt(seeds[0]), true, 0);
    const vivid = (argb: number, t: number) => { const x = Hct.fromInt(argb); return Hct.from(x.hue, Math.max(x.chroma, 48), t).toInt(); };
    const second = seeds[1] ?? scheme.tertiaryPalette.tone(70);
    const third = seeds[2] ?? scheme.secondaryPalette.tone(70);
    const all = [
      scheme.primaryPalette.tone(80), scheme.primaryPalette.tone(94), vivid(seeds[0], 72),
      scheme.secondaryPalette.tone(85), scheme.tertiaryPalette.tone(80), vivid(second, 76), vivid(third, 76),
      ...exact, ...common,
    ];
    const out: number[] = [];
    for (const col of all) if (!out.some((o) => close(o, col))) out.push(col);
    return out.slice(0, 14).map(rgbOf);
  } catch { return []; }
}

/** WallpaperTones.auto(): the most colourful of the Material tones, lifted to a light tone; white for a grey picture. */
function autoTone(tones: RGB[]): RGB | null {
  if (!tones.length) return null;
  const best = tones.slice(0, 7).map((t) => Hct.fromInt(argbOf(t))).sort((x, y) => y.chroma - x.chroma)[0];
  if (best.chroma < 14) return [255, 255, 255];
  return rgbOf(Hct.from(best.hue, Math.max(best.chroma, 40), clamp(best.tone, 78, 88)).toInt());
}

const THEME: Record<string, string> = {
  WHITE: '#FFFFFF', ELECTRIC_BLUE: '#38BDF8', NEON_MINT: '#00FF9D', CYBER_PINK: '#FF007A', SUNSET_ORANGE: '#FF7B00',
  AMBER_GOLD: '#FBBF24', ICE_CYAN: '#22D3EE', PURPLE_NEBULA: '#A855F7',
};
const themed = (s: S, accent: string): RGB => {
  const t = str(s.clockColorTheme, 'WHITE');
  return hexRgb(t === 'DYNAMIC_ACCENT' ? accent : THEME[t] ?? '#FFFFFF');
};

/** baseClockColor() then adjustClockColor() (brightness; opacity is applied to the whole clock). */
function clockColors(s: S, accent: string, tones: RGB[]): { main: RGB; partner: RGB } {
  const i = num(s.depthClockWallTone, -1);
  let c: RGB;
  if (i === -2) c = argbRgb(s.clockCustomArgb);
  else if (i === -3) c = autoTone(tones) ?? themed(s, accent);
  else if (i >= 0 && tones[i]) c = tones[i];
  else c = themed(s, accent);
  const same = (x: RGB, y: RGB) => x[0] === y[0] && x[1] === y[1] && x[2] === y[2];
  let p: RGB = tones.length ? tones[(Math.max(0, i) + 4) % tones.length] : mix(c, [255, 255, 255], 0.55);
  if (tones.length && same(p, c)) p = tones[(Math.max(0, i) + 2) % tones.length];
  const b = clamp(num(s.clockColorBrightness, 0), -1, 1);
  const adjust = (x: RGB) => (b > 0 ? mix(x, [255, 255, 255], b * 0.85) : b < 0 ? mix(x, [0, 0, 0], -b * 0.85) : x);
  const grad = num(s.clockGradEndArgb, 0x00ffffff);
  const partner = str(s.clockFill, 'SOLID') === 'GRADIENT' && grad !== 0x00ffffff ? argbRgb(grad) : adjust(p);
  return { main: adjust(c), partner };
}

/* ---------- Drawing helpers ---------- */

function makeCanvas(w = SCREEN_W, h = SCREEN_H, k = K): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k));
  c.height = Math.max(1, Math.round(h * k));
  const g = c.getContext('2d')!;
  g.scale(k, k);
  return [c, g];
}

function cover(g: CanvasRenderingContext2D, img: CanvasImageSource & { width: number; height: number }, w: number, h: number) {
  const k = Math.max(w / img.width, h / img.height);
  g.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k);
}

const shapePaths = new Map<string, Path2D>();
function shapePath(shape: string): Path2D | null {
  const id = shape.toLowerCase().replace('rounded_square', 'square');
  if (id === 'none') return null;
  let p = shapePaths.get(id);
  if (!p) { p = new Path2D((ICON_SHAPES.find((x) => x.id === id) ?? ICON_SHAPES[0]).path); shapePaths.set(id, p); }
  return p;
}

/** Material You themed icons: the plate and the glyph colour. */
type Themed = { bg: string; fg: string };

const toHsv = ([r, g, b]: RGB): [number, number, number] => {
  const R = r / 255, G = g / 255, B = b / 255, mx = Math.max(R, G, B), mn = Math.min(R, G, B), d = mx - mn;
  let h = 0;
  if (d) h = mx === R ? ((G - B) / d) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return [(h * 60 + 360) % 360, mx ? d / mx : 0, mx];
};
const fromHsv = (h: number, sat: number, v: number): RGB => {
  const f = (n: number) => { const k = (n + h / 60) % 6; return (v - v * sat * Math.max(0, Math.min(k, 4 - k, 1))) * 255; };
  return [f(5), f(3), f(1)];
};

/**
 * IconPackHelper.resolveDynamicThemedColors, for the drawer's sample apps: a custom tint wins,
 * then the colours the phone wrote (preview.json), then the wallpaper's Material tones
 * (dark: accent2 800 plate, accent1 100 glyph; light: accent1 100 plate, accent1 700 glyph).
 */
function themedIconColors(s: S, light: boolean, tones: RGB[], accent: string, pv: SetupPreview | null): Themed | null {
  if (!(bool(s.iconMonochromeThemed, false) || s.selectedIconPackPackage === 'material_you')) return null;
  const tint = str(s.iconMonochromeTint, '').trim();
  const m = tint.match(/^#(?:[0-9a-f]{2})?([0-9a-f]{6})$/i);
  if (m && m[1].toUpperCase() !== 'FFFFFF') {
    const fg = hexRgb(m[1]);
    const [h, sat] = toHsv(fg);
    const bg = light ? fromHsv(h, clamp(sat * 0.25, 0.08, 0.3), 0.92) : fromHsv(h, clamp(sat * 0.35, 0.1, 0.4), 0.16);
    return { bg: css(bg), fg: css(fg) };
  }
  const pb = hexArgb(pv?.themedIcons?.bg), pf = hexArgb(pv?.themedIcons?.fg);
  if (pb && pf) return { bg: css(pb[0]), fg: css(pf[0]) };
  const seed = tones.length ? argbOf(tones[0]) : argbOf(hexRgb(accent));
  const sc = new SchemeTonalSpot(Hct.fromInt(seed), !light, 0);
  return light
    ? { bg: css(rgbOf(sc.primaryPalette.tone(90))), fg: css(rgbOf(sc.primaryPalette.tone(30))) }
    : { bg: css(rgbOf(sc.secondaryPalette.tone(20))), fg: css(rgbOf(sc.primaryPalette.tone(90))) };
}

function icon(g: CanvasRenderingContext2D, app: string, x: number, y: number, size: number, shape: string, themed: Themed | null = null) {
  if (themed) {
    // A plate in the icon's shape (squircle when it has none), the app's glyph laid on it.
    const p = shapePath(shape) ?? shapePath('squircle')!;
    const a = faApp(app);
    const gl = faGlyph(a.icon);
    const fit = faFit(a.icon, 1, (a.size ?? 0.5) * 0.98);
    g.save();
    g.translate(x, y);
    g.scale(size, size);
    g.shadowColor = 'rgba(0,0,0,0.22)'; g.shadowBlur = size * 0.07 * K; g.shadowOffsetY = size * 0.02 * K;
    g.fillStyle = themed.bg; g.fill(p);
    g.shadowColor = 'transparent';
    g.translate(fit.x, fit.y);
    g.scale(fit.k, fit.k);
    g.fillStyle = themed.fg;
    g.fill(glyphPath(gl.d));
    g.restore();
    return;
  }
  const tile = getBrandTileCanvas(app, 192);
  const p = shapePath(shape);
  g.save();
  g.translate(x, y);
  if (p) {
    g.scale(size, size);
    g.shadowColor = 'rgba(0,0,0,0.25)'; g.shadowBlur = size * 0.08 * K; g.shadowOffsetY = size * 0.025 * K;
    g.fillStyle = '#000'; g.fill(p);
    g.shadowColor = 'transparent';
    g.clip(p);
    g.drawImage(tile, 0, 0, 1, 1);
  } else g.drawImage(tile, size * 0.08, size * 0.08, size * 0.84, size * 0.84);
  g.restore();
}

function ellipsize(g: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (g.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && g.measureText(t + '...').width > maxW) t = t.slice(0, -1);
  return t + '...';
}

function statusBar(g: CanvasRenderingContext2D, color: string) {
  g.save();
  g.fillStyle = color; g.strokeStyle = color;
  g.font = `500 13px ${UI}`;
  g.textBaseline = 'middle';
  const now = new Date();
  g.fillText(`${now.getHours() % 12 || 12}:${String(now.getMinutes()).padStart(2, '0')}`, 22, 16);
  const x = SCREEN_W - 20;
  g.lineWidth = 1.3;
  g.beginPath(); g.roundRect(x - 20, 11, 18, 10, 2.5); g.stroke();
  g.fillRect(x - 18.5, 12.5, 12, 7);
  g.beginPath(); g.moveTo(x - 40, 21); g.lineTo(x - 28, 21); g.lineTo(x - 28, 10); g.closePath(); g.fill();
  g.restore();
}

/** Lucide-style tab icons (24×24, stroked). Unknown names get a dot. */
const TAB_ICONS: Record<string, string> = {
  webhook: 'M18 16.98h-5.99c-1.1 0-1.95.94-2.48 1.9A4 4 0 0 1 2 17c.01-.7.2-1.4.57-2M6 17l3.13-5.78c.53-.97.1-2.18-.5-3.1a4 4 0 1 1 6.89-4.06M12 6l3.13 5.73C15.66 12.7 16.9 13 18 13a4 4 0 0 1 0 8',
  folders: 'M20 17a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3.9a2 2 0 0 1-1.69-.9l-.81-1.2a2 2 0 0 0-1.67-.9H8a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2ZM2 8v11a2 2 0 0 0 2 2h14',
  wallet: 'M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4',
  productivity: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z',
  wrench: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z',
  social: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  games: 'M6 11h4M8 9v4M15 12h.01M18 10h.01M17.32 5H6.68a4 4 0 0 0-3.978 3.59l-.6 6A3 3 0 0 0 5 18h1.4a3 3 0 0 0 2.3-1.07L10 15h4l1.3 1.93A3 3 0 0 0 17.6 18H19a3 3 0 0 0 2.9-3.41l-.6-6A4 4 0 0 0 17.32 5z',
  music: 'M9 18V5l12-2v13M6 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6M18 13a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  camera: 'M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3zM12 10a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  heart: 'M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z',
  star: 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z',
};
const tabIconPaths = new Map<string, Path2D | null>();
function drawTabIcon(g: CanvasRenderingContext2D, name: string, cx: number, cy: number, size: number, color: string) {
  const key = name.replace(/^lucide:/, '');
  if (!tabIconPaths.has(key)) tabIconPaths.set(key, TAB_ICONS[key] ? new Path2D(TAB_ICONS[key]) : null);
  const p = tabIconPaths.get(key)!;
  g.save();
  g.strokeStyle = color; g.fillStyle = color;
  g.translate(cx - size / 2, cy - size / 2);
  g.scale(size / 24, size / 24);
  g.lineWidth = 2.1; g.lineCap = 'round'; g.lineJoin = 'round';
  if (key === 'apps' || key === 'grid' || key === 'layout-grid') {
    for (const [x, y] of [[3, 3], [14, 3], [14, 14], [3, 14]]) { g.beginPath(); g.roundRect(x, y, 7, 7, 1.8); g.stroke(); }
  } else if (p) g.stroke(p);
  else { g.beginPath(); g.arc(12, 12, 4, 0, 7); g.fill(); }
  g.restore();
}

/* ---------- Depth clock (DepthClockFaces.kt) ---------- */

interface Face { font: ClockFont; c1: RGB; c2: RGB; fx: string; weight: number; strokeWeight: number }
type Layer = HTMLCanvasElement & { pad: number };

/**
 * glyphIn(): the glyph scaled into its slot by the ink bounds of "0" (height-filling, width by
 * "0", a narrow "1" stays narrow, centred by advance), on its own layer so an outline can be
 * stroked with an even width after the stretch, like the app strokes the transformed path.
 */
function glyphLayer(ch: string, w: number, h: number, f: Face, weight: number): Layer {
  const pad = Math.ceil(Math.max(w, h) * 0.25);
  const c = document.createElement('canvas') as Layer;
  c.width = Math.ceil((w + pad * 2) * K); c.height = Math.ceil((h + pad * 2) * K);
  c.pad = pad;
  const g = c.getContext('2d')!;
  g.scale(K, K);
  g.translate(pad, pad);
  g.font = `${weightOf(f.font, weight)} 200px ${f.font.family}`;
  const z = g.measureText('0');
  const zl = z.actualBoundingBoxLeft, zw = Math.max(1, z.actualBoundingBoxLeft + z.actualBoundingBoxRight);
  const za = z.actualBoundingBoxAscent, zh = Math.max(1, z.actualBoundingBoxAscent + z.actualBoundingBoxDescent);
  const adv = g.measureText(ch).width;
  g.scale(w / zw, h / zh);
  g.fillStyle = '#fff';
  g.fillText(ch, zl - (adv - z.width) / 2, za);
  return c;
}

/** An even outline of a filled layer (a centred stroke): dilate minus erode by half the width. */
function outlineOf(src: Layer, stroke: number): Layer {
  const r = (stroke * K) / 2;
  const mk = () => { const c = document.createElement('canvas') as Layer; c.width = src.width; c.height = src.height; c.pad = src.pad; return c; };
  const dil = mk(), ero = mk();
  const dg = dil.getContext('2d')!, eg = ero.getContext('2d')!;
  eg.drawImage(src, 0, 0);
  eg.globalCompositeOperation = 'destination-in';
  const steps = 24;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2, dx = Math.cos(a) * r, dy = Math.sin(a) * r;
    dg.drawImage(src, dx, dy);
    eg.drawImage(src, dx, dy);
  }
  dg.globalCompositeOperation = 'destination-out';
  dg.drawImage(ero, 0, 0);
  return dil;
}

function tint(layer: Layer, paint: string | CanvasGradient): Layer {
  const c = document.createElement('canvas') as Layer;
  c.width = layer.width; c.height = layer.height; c.pad = layer.pad;
  const g = c.getContext('2d')!;
  g.drawImage(layer, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = paint;
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

/** paintGlyph(): one digit with the clock's effect, onto the clock layer at slot (x, y, w, h). */
function digit(out: CanvasRenderingContext2D, ch: string, x: number, y: number, w: number, h: number, f: Face, outline: boolean, i: number, alpha = 1) {
  const fill = glyphLayer(ch, w, h, f, outline ? f.strokeWeight : f.weight);
  const col = f.fx === 'DUOTONE' && i >= 2 ? f.c2 : f.c1;
  const dx = x - fill.pad, dy = y - fill.pad, dw = fill.width / K, dh = fill.height / K;
  const put = (layer: Layer, a: number, shadow?: [number, number, string], ox = 0, oy = 0) => {
    out.save();
    out.globalAlpha = a * alpha;
    if (shadow) { out.shadowBlur = shadow[0] * K; out.shadowOffsetY = shadow[1] * K; out.shadowColor = shadow[2]; }
    out.drawImage(layer, dx + ox, dy + oy, dw, dh);
    out.restore();
  };
  const shadowC = 'rgba(0,0,0,0.35)';
  if (f.fx === 'GLASS') {
    put(tint(fill, css(col)), 0.26);
    put(tint(outlineOf(fill, Math.max(1.5 / K, w * 0.022)), css(col)), 1, [w * 0.04, 0, 'rgba(0,0,0,0.25)']);
    return;
  }
  const isOutline = outline || f.fx === 'OUTLINE';
  const shape = isOutline ? outlineOf(fill, Math.max(2 / K, w * 0.045)) : fill;
  if (f.fx === 'EXTRUDE') {
    const depth = w * 0.07;
    const dark = tint(shape, css(mix(col, [0, 0, 0], 0.42)));
    for (let k = 7; k >= 1; k--) put(dark, 1, undefined, -depth / 2 + (depth * k) / 7, -depth / 2 + (depth * k) / 7);
    put(tint(shape, css(col)), 1, undefined, -depth / 2, -depth / 2);
    return;
  }
  let paint: string | CanvasGradient = css(col);
  if (f.fx === 'GRADIENT') {
    const gr = document.createElement('canvas').getContext('2d')!.createLinearGradient(0, fill.pad * K, 0, (fill.pad + h) * K);
    gr.addColorStop(0, css(f.c1)); gr.addColorStop(1, css(f.c2));
    paint = gr;
  }
  const layer = tint(shape, paint);
  if (f.fx === 'GLOW') put(layer, 1, [w * 0.2, 0, css(col, 0.9)]);
  else if (isOutline) put(layer, 1, [w * 0.05, w * 0.01, shadowC]);
  else put(layer, 1, [w * 0.06, w * 0.015, shadowC]);
}

// clockFontScale() in ClockWidget.kt: how much bigger or smaller each clock font is set.
const CLOCK_FONT_SCALE: Record<string, number> = {
  WIDE_EXTENDED: 0.74, NEON_OUTLINE: 0.74, BLOCK_SIGNAGE: 0.8, FUTURISTIC: 0.8, GLITCH: 0.9, ROUNDED_GEOMETRIC: 0.9,
  HEAVY_CONDENSED: 1.15, PIXEL_RETRO: 1.25, COMIC_BANG: 1.05, COMIC_LUCKY: 0.92, PUFFY: 0.92, POSTER: 1.1,
  TALL_GOTHIC: 1.15, FAT_FACE: 0.95, INSTRUMENT: 1.1,
};

/**
 * A depth clock set to one of the app's clock styles (depthClockStyle) rather than a Depth face:
 * ImmersiveClockFace draws that style at its natural size and scales it to fit the box, kept in
 * proportion (FitClockBox). Orbit Arcs is drawn as the app does; other styles show their time and
 * weekday the same way, so the clock sits where and as large as on the phone.
 */
function styledDepthClock(g: CanvasRenderingContext2D, s: S, f: Face, style: string, bx: number, by: number, w: number, h: number) {
  const now = new Date();
  const hh = bool(s.clockIs24h, false) ? now.getHours() : now.getHours() % 12 || 12;
  const mm = now.getMinutes(), ss = now.getSeconds();
  const two = (n: number) => String(n).padStart(2, '0');
  const time = `${two(hh)}:${two(mm)}`;
  const day = now.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
  const fs = CLOCK_FONT_SCALE[str(s.clockFont, '')] ?? 1;
  // The style's own size in dp (OrbitArcsClock: 170 × 170, 4 dp padding top and bottom).
  const [nw, nh] = style === 'ORBIT_ARCS' ? [170, 170] : [Math.max(120, 30 * fs * 3.4), 62];
  const k = clamp(Math.min(w / nw, h / nh), 0.1, 6);
  g.save();
  g.translate(bx + (w - nw * k) / 2, by + (h - nh * k) / 2);
  g.scale(k, k);
  g.shadowColor = 'rgba(0,0,0,0.3)'; g.shadowBlur = 6 * K * k;
  const cx = nw / 2, cy = nh / 2;
  if (style === 'ORBIT_ARCS') {
    // Hour, minute and second rings, outside in: a faint full track, then the arc so far from 12.
    const rings: [number, number][] = [[(now.getHours() % 12 + mm / 60) / 12, 10], [(mm + ss / 60) / 60, 7], [ss / 60, 4]];
    let inset = 6;
    const side = nh - 8;
    rings.forEach(([frac, sw], i) => {
      const r = (side - inset * 2) / 2;
      g.lineWidth = sw;
      g.strokeStyle = css(f.c1, 0.14); g.lineCap = 'butt';
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = css(f.c1, 1 - i * 0.25); g.lineCap = 'round';
      g.beginPath(); g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(frac, 0.005)); g.stroke();
      inset += sw + 6;
    });
  }
  g.textAlign = 'center';
  g.fillStyle = css(f.c1);
  g.font = `${weightOf(f.font, 700)} ${30 * fs}px ${f.font.family}`;
  g.fillText(time, cx, cy + 6);
  g.font = `600 10px ${UI}`;
  (g as Ctx).letterSpacing = '2px';
  g.fillStyle = css(f.c1, 0.6);
  g.fillText(day, cx, cy + 24);
  g.restore();
}

function depthClock(g: CanvasRenderingContext2D, s: S, f: Face, bx: number, by: number, w: number, h: number, fit: number[] | null = null) {
  const style = typeof s.depthClockStyle === 'string' ? s.depthClockStyle : '';
  if (style) { styledDepthClock(g, s, f, style, bx, by, w, h); return; }
  const face = str(s.depthClockFace, 'TOWER');
  const now = new Date();
  let hh = now.getHours();
  if (!bool(s.clockIs24h, false)) hh = hh % 12 || 12;
  const time = (String(hh).padStart(2, '0') + String(now.getMinutes()).padStart(2, '0')).slice(-4);
  const showDate = bool(s.depthClockShowDate, true);

  g.save();
  g.translate(bx, by);
  const dateH = showDate && face !== 'DUO' ? h * 0.085 : 0;
  if (dateH > 0) {
    const d = now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).toUpperCase();
    g.save();
    g.font = `${weightOf(f.font, 600)} ${dateH * 0.62}px ${f.font.family}`;
    (g as Ctx).letterSpacing = `${dateH * 0.62 * 0.12}px`;
    g.fillStyle = css(f.c1);
    g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = dateH * 0.18 * K; g.shadowOffsetY = dateH * 0.05 * K;
    g.textAlign = 'center';
    g.fillText(d, w / 2, dateH * 0.72);
    g.restore();
  }
  const top = dateH > 0 ? dateH * 1.15 : 0;
  const area = h - top;
  // DepthClockFaces.fitSlot: a fitted digit's room, from its span of the digit area.
  const span = (i: number): [number, number] => {
    if (!fit || fit[i * 2 + 1] - fit[i * 2] < 0.05) return [top, area];
    return [top + area * fit[i * 2], area * (fit[i * 2 + 1] - fit[i * 2])];
  };

  if (face === 'SLIM') {
    const colonW = w * 0.08, sw = (w - colonW) / 4;
    let x = 0;
    for (let i = 0; i < 4; i++) {
      if (i === 2) {
        const r = Math.min(colonW * 0.16, area * 0.03);
        g.save();
        g.globalAlpha = 0.86; g.fillStyle = css(f.c1);
        g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = r * K; g.shadowOffsetY = r * 0.3 * K;
        g.beginPath(); g.arc(x + colonW / 2, top + area * 0.36, r, 0, 7); g.fill();
        g.beginPath(); g.arc(x + colonW / 2, top + area * 0.64, r, 0, 7); g.fill();
        g.restore();
        x += colonW;
      }
      const [dy, dh] = span(i);
      digit(g, time[i], x, dy, sw, dh, f, false, i, 0.86);
      x += sw;
    }
  } else if (face === 'STACK') {
    const gap = area * 0.04, rowH = (area - gap) / 2, rowW = Math.min(w, rowH * 1.55), left = (w - rowW) / 2;
    const dg = rowW * 0.04, sw = (rowW - dg) / 2;
    for (let i = 0; i < 4; i++) {
      const row = i >> 1, col = i & 1;
      digit(g, time[i], left + col * (sw + dg), top + row * (rowH + gap), sw, rowH, f, row === 1, i);
    }
  } else if (face === 'DUO') {
    const dateW = showDate ? w * 0.13 : 0, dw = w - dateW, rowH = area * 0.56, dg = dw * 0.03, sw = (dw - dg) / 2;
    for (let i = 0; i < 4; i++) {
      const row = i >> 1, col = i & 1;
      digit(g, time[i], col * (sw + dg), top + (row === 0 ? 0 : area - rowH), sw, rowH, f, row === 1, i);
    }
    if (showDate) {
      const d = now.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: '2-digit' }).toUpperCase().replace(/,\s*/, ' · ');
      g.save();
      g.fillStyle = css(f.c1);
      g.font = `${weightOf(f.font, 600)} ${dateW * 0.52}px ${f.font.family}`;
      (g as Ctx).letterSpacing = `${dateW * 0.52 * 0.12}px`;
      g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = dateW * 0.12 * K;
      g.translate(w - dateW * 0.25, top);
      g.rotate(Math.PI / 2);
      g.fillText(d, 0, 0);
      g.restore();
    }
  } else {
    const gap = w * 0.018, sw = (w - gap * 3) / 4;
    for (let i = 0; i < 4; i++) { const [dy, dh] = span(i); digit(g, time[i], i * (sw + gap), dy, sw, dh, f, false, i); }
  }
  g.restore();
}

/* ---------- Depth: the wallpaper's subject, so the clock sits behind it ----------
 * Orion finds the subject on the phone (ML Kit). Here MediaPipe's DeepLab segmenter does it in the
 * visitor's browser, loaded from its CDN only for setups with a depth clock; the wallpaper never
 * leaves the device. Anything that isn't background counts as subject. */

const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/deeplab_v3/float32/1/deeplab_v3.tflite';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let segmenter: Promise<any> | null = null;
const masks = new Map<string, Promise<HTMLCanvasElement | null>>();

function getSegmenter() {
  if (!segmenter) {
    segmenter = (async () => {
      const vision = await import(/* @vite-ignore */ `${MP}/vision_bundle.mjs`);
      const files = await vision.FilesetResolver.forVisionTasks(`${MP}/wasm`);
      const opts = (delegate: 'GPU' | 'CPU') => ({
        baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'IMAGE', outputCategoryMask: true, outputConfidenceMasks: false,
      });
      try { return await vision.ImageSegmenter.createFromOptions(files, opts('GPU')); }
      catch { return await vision.ImageSegmenter.createFromOptions(files, opts('CPU')); }
    })().catch((e) => { console.warn('Depth segmenter unavailable', e); segmenter = null; return null; });
  }
  return segmenter;
}

/** Where a screen-sized subject layer covers the screen (alpha ≥ 128), one cell per dp. */
function coverage(layer: HTMLCanvasElement): (x: number, y: number) => boolean {
  const c = document.createElement('canvas');
  c.width = SCREEN_W; c.height = SCREEN_H;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(layer, 0, 0, SCREEN_W, SCREEN_H);
  const d = g.getImageData(0, 0, SCREEN_W, SCREEN_H).data;
  return (x, y) => {
    const cx = Math.floor(x), cy = Math.floor(y);
    if (cx < 0 || cy < 0 || cx >= SCREEN_W || cy >= SCREEN_H) return false;
    return d[(cy * SCREEN_W + cx) * 4 + 3] >= 128;
  };
}

/**
 * SubjectFit.subjectFitSpans: for each digit, the top and bottom of its room as fractions of
 * the digit area: the longest stretch of its column free of the subject, less the gap. A digit
 * with too little room stays full height and goes behind the subject. Null when none fits.
 */
function subjectFitSpans(covered: (x: number, y: number) => boolean, face: string,
  bx: number, by: number, w: number, h: number, hasDate: boolean, gap: number): number[] | null {
  if (w <= 1 || h <= 1) return null;
  const dateH = hasDate ? h * 0.085 : 0;
  const top = dateH > 0 ? dateH * 1.15 : 0;
  const area = h - top;
  const slots: number[] = [];
  if (face === 'TOWER') {
    const g = w * 0.018, sw = (w - g * 3) / 4;
    for (let i = 0; i < 4; i++) slots.push(i * (sw + g), i * (sw + g) + sw);
  } else {
    const colonW = w * 0.08, sw = (w - colonW) / 4;
    for (let i = 0; i < 4; i++) { const x = i * sw + (i >= 2 ? colonW : 0); slots.push(x, x + sw); }
  }
  const rows = 120, probes = 9;
  const g = (clamp(gap, 0, 0.2) * h) / area;
  const out: number[] = [];
  let any = false;
  for (let i = 0; i < 4; i++) {
    const l = slots[i * 2], r = slots[i * 2 + 1];
    const blocked: boolean[] = [];
    let hit = false;
    for (let row = 0; row < rows; row++) {
      const y = top + (area * (row + 0.5)) / rows;
      let b = false;
      for (let p = 0; p < probes && !b; p++) b = covered(bx + l + (r - l) * (0.08 + (0.84 * p) / (probes - 1)), by + y);
      blocked.push(b);
      if (b) hit = true;
    }
    if (!hit) { out.push(0, 1); continue; }
    let bestStart = 0, bestLen = 0, start = -1;
    for (let row = 0; row <= rows; row++) {
      const free = row < rows && !blocked[row];
      if (free && start < 0) start = row;
      if (!free && start >= 0) { if (row - start > bestLen) { bestLen = row - start; bestStart = start; } start = -1; }
    }
    let t = bestStart / rows, b = (bestStart + bestLen) / rows;
    if (bestStart > 0) t += g;
    if (bestStart + bestLen < rows) b -= g;
    if (b - t < 0.22) { out.push(0, 1); continue; }
    out.push(clamp(t, 0, 1), clamp(b, 0, 1));
    any = true;
  }
  return any ? out : null;
}

function subjectMask(key: string, wallScreen: HTMLCanvasElement): Promise<HTMLCanvasElement | null> {
  let p = masks.get(key);
  if (!p) {
    p = (async () => {
      const seg = await getSegmenter();
      if (!seg) return null;
      const res = seg.segment(wallScreen);
      const m = res.categoryMask;
      if (!m) return null;
      const w = m.width, h = m.height, cat: Uint8Array = m.getAsUint8Array();
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d')!;
      const img = g.createImageData(w, h);
      let any = 0;
      for (let i = 0; i < cat.length; i++) {
        const on = cat[i] !== 0;
        if (on) any++;
        img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = 255;
        img.data[i * 4 + 3] = on ? 255 : 0;
      }
      m.close?.(); res.close?.();
      g.putImageData(img, 0, 0);
      return any > cat.length * 0.02 && any < cat.length * 0.9 ? c : null;
    })().catch(() => null);
    masks.set(key, p);
  }
  return p;
}

/* ---------- Widgets ---------- */

/** HomeCell.decode → sub-grid (2 per cell) column and row. */
function decodeCell(cell: number, cols: number, rows: number): [number, number] {
  if (cell >= 1_000_000) { const v = cell - 1_000_000; return [v % 1000, Math.floor(v / 1000)]; }
  if (cell < 0) return [0, 0];
  if (cell < cols * rows) return [(cell % cols) * 2, Math.floor(cell / cols) * 2];
  return [cell % (cols * 2), Math.floor(cell / (cols * 2))];
}

/** A frosted pill: the blurred wallpaper under it, a light veil and a hairline. Returns whether what's under it is light. */
function glassPill(g: CanvasRenderingContext2D, wall: HTMLCanvasElement, x: number, y: number, w: number, h: number, r: number, veil = 0.14): boolean {
  const probe = document.createElement('canvas');
  probe.width = 6; probe.height = 2;
  const pg = probe.getContext('2d', { willReadFrequently: true })!;
  pg.drawImage(wall, x * K, y * K, w * K, h * K, 0, 0, 6, 2);
  const d = pg.getImageData(0, 0, 6, 2).data;
  let L = 0;
  for (let i = 0; i < d.length; i += 4) L += lum([d[i], d[i + 1], d[i + 2]]);
  const light = L / 12 > 0.45;
  g.save();
  g.beginPath(); g.roundRect(x, y, w, h, r); g.clip();
  g.filter = `blur(${14 * K}px)`;
  g.drawImage(wall, 0, 0, SCREEN_W, SCREEN_H);
  g.filter = 'none';
  g.fillStyle = `rgba(255,255,255,${light ? veil + 0.06 : veil})`;
  g.fillRect(x, y, w, h);
  g.restore();
  g.save();
  g.strokeStyle = light ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.28)';
  g.lineWidth = 1;
  g.beginPath(); g.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, r); g.stroke();
  g.restore();
  return light;
}

/**
 * The search bar's own look when the file says it's filled (SearchBarLook.kt): Default dark,
 * a custom colour, or Material You. Every surface that matches the search bar wears it: the home
 * bar, the drawer's bar and menu button, and the tab bar. Null for glass, and for files from
 * before the setting, which keep the frosted look.
 */
interface BarLook { fill: string; border: string; ink: string; light: boolean }
function barLook(s: S, accent: string): BarLook | null {
  if (s.searchBarGlass !== false && !(bool(s.useDynamicColor, false))) return null;
  const kind = bool(s.useDynamicColor, false) ? 'MATERIAL_YOU' : str(s.searchBarFill, 'DEFAULT');
  let rgb: RGB = [28, 28, 36], a = 0.96;
  if (kind === 'CUSTOM' && typeof s.searchBarFillColor === 'number') {
    const v = s.searchBarFillColor >>> 0;
    rgb = [(v >>> 16) & 255, (v >>> 8) & 255, v & 255]; a = ((v >>> 24) & 255) / 255;
  } else if (kind === 'MATERIAL_YOU') {
    // surfaceContainerHigh of a dark scheme: a deep neutral tinted with the wallpaper's colour.
    rgb = mix(hexRgb(accent), [22, 22, 26], 0.8); a = 0.97;
  }
  // contentOn(): white or black, whichever reads on the fill (WCAG, opacity counted).
  const lin = (c: number) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const L = (0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2])) * a + 0.04 * (1 - a);
  const light = L > 0.18;
  const ink = light ? 'rgb(0,0,0)' : 'rgb(255,255,255)';
  return { fill: css(rgb, a), border: kind === 'CUSTOM' ? (light ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.12)') : 'rgba(255,255,255,0.16)', ink, light };
}

/** A bar in [look]: its fill and hairline. Returns whether its content is drawn dark. */
function filledBar(g: CanvasRenderingContext2D, look: BarLook, x: number, y: number, w: number, h: number, r: number): boolean {
  g.save();
  g.fillStyle = look.fill;
  g.beginPath(); g.roundRect(x, y, w, h, r); g.fill();
  g.strokeStyle = look.border; g.lineWidth = 0.6;
  g.beginPath(); g.roundRect(x + 0.3, y + 0.3, w - 0.6, h - 0.6, r); g.stroke();
  g.restore();
  return look.light;
}

function magnifier(g: CanvasRenderingContext2D, cx: number, cy: number, size: number, color: string) {
  g.save();
  g.strokeStyle = color; g.lineWidth = size * 0.11; g.lineCap = 'round';
  const r = size * 0.32, ox = cx - size * 0.06, oy = cy - size * 0.06;
  g.beginPath(); g.arc(ox, oy, r, 0, 7);
  g.moveTo(ox + r * 0.72, oy + r * 0.72); g.lineTo(cx + size * 0.42, cy + size * 0.42);
  g.stroke(); g.restore();
}

function mic(g: CanvasRenderingContext2D, cx: number, cy: number, size: number, color: string) {
  g.save();
  g.strokeStyle = color; g.lineWidth = size * 0.1; g.lineCap = 'round';
  g.beginPath(); g.roundRect(cx - size * 0.16, cy - size * 0.46, size * 0.32, size * 0.6, size * 0.16); g.stroke();
  g.beginPath(); g.arc(cx, cy - size * 0.04, size * 0.32, 0.1, Math.PI - 0.1); g.moveTo(cx, cy + size * 0.28); g.lineTo(cx, cy + size * 0.46); g.stroke();
  g.restore();
}

/* ---------- Screens ---------- */

const DRAWER_APPS = ['calculator', 'calendar', 'camera', 'chrome', 'clock', 'contacts', 'discord', 'drive', 'files', 'gmail', 'google', 'instagram',
  'linkedin', 'maps', 'chat', 'music', 'notes', 'phone', 'photos', 'playstore', 'reddit', 'settings', 'snapchat', 'spotify', 'send',
  'translate', 'weather', 'whatsapp', 'x', 'youtube'].sort((a, b) => faApp(a).label.localeCompare(faApp(b).label));

async function loadImage(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return null;
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  try { await img.decode(); return img; } catch { return null; }
}

export async function renderSetupScreens(
  s: S, wallpaperUrl: string | null, accent: string, tabs: SetupTab[] = [], widgets: SetupWidget[] = [], extra: SetupExtras = {},
): Promise<SetupScreens> {
  const wall = await loadImage(wallpaperUrl);
  const pv = extra.preview ?? null;
  const scr = pv?.screen;
  const sizeOk = !!scr && scr.widthDp >= 280 && scr.widthDp <= 600 && scr.heightDp >= 500 && scr.heightDp <= 1400;
  SCREEN_W = sizeOk ? scr!.widthDp : 412;
  SCREEN_H = sizeOk ? scr!.heightDp : 916;
  const pvTones = (pv?.tones ?? []).map(hexArgb).filter((x): x is [RGB, number] => !!x).map((x) => x[0]);
  const tones = pvTones.length ? pvTones : wallTones(wall);
  const subjectImg = await loadImage(extra.subject?.url ?? null);
  const light = str(s.darkMode, 'DARK') === 'LIGHT';
  const shape = str(s.iconShape, 'SQUIRCLE');
  const themedIcons = themedIconColors(s, light, tones, accent, pv);
  const iconScale = clamp(num(s.iconScale, 1), 0.5, 1.5);
  const statusH = bool(s.hideStatusBar, false) ? 0 : 28;

  // The wallpaper as home shows it (cover, then the dim); wallRaw is undimmed, for the cut-out.
  const [wallRaw, rg] = makeCanvas();
  if (wall) cover(rg, wall, SCREEN_W, SCREEN_H);
  else {
    const gr = rg.createLinearGradient(0, 0, SCREEN_W, SCREEN_H);
    gr.addColorStop(0, '#1d1f26'); gr.addColorStop(1, '#0b0b0c');
    rg.fillStyle = gr; rg.fillRect(0, 0, SCREEN_W, SCREEN_H);
  }
  const [wallC, wg] = makeCanvas();
  wg.drawImage(wallRaw, 0, 0, SCREEN_W, SCREEN_H);
  const dim = clamp(num(s.wallpaperDimLevel, 0.2), 0, 0.9);
  if (dim > 0) { wg.fillStyle = `rgba(0,0,0,${dim})`; wg.fillRect(0, 0, SCREEN_W, SCREEN_H); }

  /* ---- Home ---- */
  const [home, hg] = makeCanvas();
  hg.drawImage(wallC, 0, 0, SCREEN_W, SCREEN_H);

  if (bool(s.wallpaperDepthClockEnabled, false)) {
    const bw = clamp(num(s.depthClockW, 0.84), 0.15, 1) * SCREEN_W;
    const bh = clamp(num(s.depthClockH, 0.3), 0.05, 0.9) * SCREEN_H;
    const bx = clamp(num(s.depthClockX, 0.5), 0, 1) * SCREEN_W - bw / 2;
    const by = clamp(num(s.depthClockY, 0.3), 0, 1) * SCREEN_H - bh / 2;
    const face = str(s.depthClockFace, 'TOWER');
    const wt = num(s.depthClockWeight, 0);
    const font = await clockFont(s);
    let { main, partner } = clockColors(s, accent, tones);
    // The colours as the phone resolved them (opacity included), when the file says.
    const pm = hexArgb(pv?.clock?.depthMain), pp = hexArgb(pv?.clock?.depthPartner);
    let alpha = clamp(num(s.clockColorAlpha, 1), 0.02, 1);
    if (pm) { main = pm[0]; alpha = clamp(pm[1], 0.02, 1); }
    if (pp && str(s.clockFill, 'SOLID') !== 'GRADIENT') partner = pp[0];
    // The subject, laid over the screen like the wallpaper: the phone's own cut-out when the
    // file has it, else one cut in the browser.
    const sj = extra.subject;
    const mask = subjectImg || !wall || !wallpaperUrl || !liveMask ? null : await subjectMask(wallpaperUrl, wallRaw);
    let sub: HTMLCanvasElement | null = null;
    if (subjectImg && sj && wall) {
      const k = Math.max(SCREEN_W / wall.width, SCREEN_H / wall.height);
      const dw = wall.width * k, dh = wall.height * k, dx = (SCREEN_W - dw) / 2, dy = (SCREEN_H - dh) / 2;
      const [c, sg] = makeCanvas();
      sg.imageSmoothingQuality = 'high';
      sg.drawImage(subjectImg, dx + (sj.left / sj.fullW) * dw, dy + (sj.top / sj.fullH) * dh, (sj.width / sj.fullW) * dw, (sj.height / sj.fullH) * dh);
      if (dim > 0) { sg.globalCompositeOperation = 'source-atop'; sg.fillStyle = `rgba(0,0,0,${dim})`; sg.fillRect(0, 0, SCREEN_W, SCREEN_H); }
      sub = c;
    } else if (mask) {
      const c = document.createElement('canvas');
      c.width = wallC.width; c.height = wallC.height;
      const sg = c.getContext('2d')!;
      sg.drawImage(wallC, 0, 0);
      sg.globalCompositeOperation = 'destination-in';
      sg.filter = `blur(${(0.6 + clamp(num(s.wallpaperDepthSoftness, 0.3), 0, 1) * 2) * K}px)`;
      sg.imageSmoothingQuality = 'high';
      sg.drawImage(mask, 0, 0, c.width, c.height);
      sub = c;
    }
    // "Fit around the subject" (Tower / Slim): each digit keeps to the free stretch of its column.
    const fit = sub && bool(s.depthClockFitSubject, false) && s.depthClockStyle == null && (face === 'TOWER' || face === 'SLIM')
      ? subjectFitSpans(coverage(sub), face, bx, by, bw, bh, bool(s.depthClockShowDate, true), num(s.depthClockFitGap, 0.03))
      : null;
    const [clockC, cg] = makeCanvas();
    depthClock(cg, s, {
      font, c1: main, c2: partner, fx: str(s.depthClockFx, 'SOLID'),
      weight: wt > 0 ? wt : face === 'TOWER' ? 500 : face === 'SLIM' ? 200 : 800,
      strokeWeight: wt > 0 ? wt : face === 'DUO' ? 700 : 800,
    }, bx, by, bw, bh, fit);
    hg.save();
    hg.globalAlpha = alpha;
    hg.drawImage(clockC, 0, 0, SCREEN_W, SCREEN_H);
    hg.restore();
    // The subject back on top of the clock.
    if (sub) {
      hg.save();
      hg.globalAlpha = clamp(num(s.wallpaperDepthCutoutAlpha, 1), 0, 1);
      hg.drawImage(sub, 0, 0, SCREEN_W, SCREEN_H);
      hg.restore();
    }
  } else if (bool(s.showClock, true)) {
    const font = await clockFont(s);
    const now = new Date();
    let hh = now.getHours();
    if (!bool(s.clockIs24h, false)) hh = hh % 12 || 12;
    const pos = str(s.clockPosition, 'TOP_CENTER');
    const sc = clamp(num(s.clockScale, 1), 0.5, 2);
    const align: CanvasTextAlign = pos === 'TOP_LEFT' ? 'left' : pos === 'TOP_RIGHT' ? 'right' : 'center';
    const ax = align === 'left' ? 24 : align === 'right' ? SCREEN_W - 24 : SCREEN_W / 2;
    const ay = pos === 'CENTER_HERO' ? SCREEN_H * 0.38 : statusH + 96;
    hg.save();
    hg.textAlign = align;
    const pc = hexArgb(pv?.clock?.classic);
    hg.fillStyle = css(pc ? pc[0] : themed(s, accent), clamp(num(s.clockColorAlpha, 1), 0.05, 1));
    hg.shadowColor = 'rgba(0,0,0,0.35)'; hg.shadowBlur = 8 * K;
    hg.font = `${weightOf(font, 300)} ${Math.round(72 * sc)}px ${font.family}`;
    hg.fillText(`${hh}:${String(now.getMinutes()).padStart(2, '0')}`, ax, ay);
    hg.font = `500 15px ${UI}`;
    hg.fillStyle = 'rgba(255,255,255,0.9)';
    hg.fillText(now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }), ax, ay + 28);
    hg.restore();
  }

  const bar = barLook(s, accent);

  // Widgets in their saved cells (the grid fills the screen under the status bar).
  // HomePageGrid: 3–12 columns and rows.
  const cols = clamp(Math.round(num(s.gridColumns, 5)), 3, 12);
  const rows = clamp(Math.round(num(s.gridRows, 6)), 3, 12);
  const cellW = SCREEN_W / cols, cellH = (SCREEN_H - statusH) / rows;
  for (const wd of widgets.filter((x) => x.page === 0)) {
    const [sc, sr] = decodeCell(wd.cell, cols, rows);
    const x = (sc / 2) * cellW, y = statusH + (sr / 2) * cellH, w = wd.spanCols * cellW, h = wd.spanRows * cellH;
    if (/SearchBar/i.test(wd.provider)) {
      const ph = Math.min(h * 0.63, 56), px = x + 9, pw = w - 18, py = y + (h - ph) / 2;
      const lightUnder = bar ? filledBar(hg, bar, px, py, pw, ph, ph / 2) : glassPill(hg, wallC, px, py, pw, ph, ph / 2);
      const inkC = lightUnder ? 'rgba(20,20,22,0.82)' : 'rgba(255,255,255,0.9)';
      magnifier(hg, px + 29, py + ph / 2, 19, inkC);
      hg.save();
      hg.font = `400 15.5px ${UI}`; hg.textBaseline = 'middle';
      hg.fillStyle = lightUnder ? 'rgba(20,20,22,0.62)' : 'rgba(255,255,255,0.66)';
      hg.fillText(ellipsize(hg, str(s.searchBarHintText, 'Search apps, contacts, calculate…'), pw - 110), px + 52, py + ph / 2 + 0.5);
      hg.restore();
      mic(hg, px + pw - 29, py + ph / 2, 20, inkC);
    } else {
      const lightUnder = glassPill(hg, wallC, x + 8, y + 6, w - 16, h - 12, 22, 0.1);
      hg.save();
      hg.font = `500 12px ${UI}`; hg.textAlign = 'center'; hg.textBaseline = 'middle';
      hg.fillStyle = lightUnder ? 'rgba(20,20,22,0.55)' : 'rgba(255,255,255,0.6)';
      hg.fillText(wd.provider.replace(/Widget$/, '').replace(/([a-z])([A-Z])/g, '$1 $2') || 'Widget', x + w / 2, y + h / 2);
      hg.restore();
    }
  }
  if (statusH) statusBar(hg, '#FFFFFF');

  /* ---- Drawer ---- */
  const [drawer, dg] = makeCanvas();
  const effect = str(s.drawerBackgroundEffect, bool(s.drawerBackgroundBlur, true) ? 'GLASS_BLUR' : 'WALLPAPER_DIM');
  const intensity = clamp(num(s.drawerEffectIntensity, 0.3), 0, 1);
  if (effect === 'GLASS_BLUR' && wall) {
    dg.save();
    dg.filter = `blur(${30 * K}px)`;
    dg.drawImage(wallC, -60, -60, SCREEN_W + 120, SCREEN_H + 120);
    dg.restore();
    dg.fillStyle = light ? `rgba(248,246,240,${0.35 + intensity * 0.4})` : `rgba(0,0,0,${0.04 + intensity * 0.5})`;
    dg.fillRect(0, 0, SCREEN_W, SCREEN_H);
  } else if (effect === 'WALLPAPER_DIM' && wall) {
    dg.drawImage(wallC, 0, 0, SCREEN_W, SCREEN_H);
    dg.fillStyle = light ? 'rgba(248,246,240,0.7)' : `rgba(0,0,0,${0.35 + intensity * 0.4})`;
    dg.fillRect(0, 0, SCREEN_W, SCREEN_H);
  } else {
    dg.fillStyle = light ? '#F4F2EC' : '#0E0F12';
    dg.fillRect(0, 0, SCREEN_W, SCREEN_H);
  }
  const ink = light ? '#1A1A1D' : '#FFFFFF';
  const inkSoft = light ? 'rgba(26,26,29,0.5)' : 'rgba(255,255,255,0.45)';
  const veil = light ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.09)';
  const acc = hexRgb(accent);
  // Tab bars wear the search bar's look; their content is drawn to read on it.
  const tabLight = bar ? bar.light : light;
  const tabInk = bar ? bar.ink : ink;

  // Tabs only as the file has them (a .odock carries none, so it shows no bar); the bar shows
  // with two or more, as in the app. Geometry from AppDrawerScreen (OrionTabBar / OrionVerticalTabBar).
  const shownTabs = tabs.slice(0, 12);
  const tabPos = shownTabs.length > 1 ? str(s.drawerTabBarPosition, 'TOP_HORIZONTAL') : 'HIDDEN';
  const tabStyle = str(s.drawerTabBarStyle, 'AUTO');
  const vertical = tabPos === 'LEFT_VERTICAL' || tabPos === 'RIGHT_VERTICAL';
  // resolvedTabBarStyle(): AUTO is Edge Dock on the side, Floating Pill on top / bottom.
  const edge = tabStyle === 'AUTO' ? vertical : tabStyle === 'EDGE_DOCK';
  const tabLabel = (t: SetupTab) => (/^all apps$/i.test(t.label) ? 'All' : t.label).toUpperCase();
  let left = 0, right = SCREEN_W;

  if (vertical) {
    const onLeft = tabPos === 'LEFT_VERTICAL';
    const outerW = edge ? 64 : 72;
    const n = shownTabs.length;
    let colX: number, colW: number, colTop: number, colH: number;
    if (edge) {
      // A band down the whole edge in the search bar's fill, its inner corners curved.
      const rx = onLeft ? 0 : SCREEN_W - 64;
      const curve = clamp(num(s.drawerTabCardCurve, 0.7), 0, 1) * 28;
      dg.fillStyle = bar ? bar.fill : veil;
      dg.beginPath();
      dg.roundRect(rx, 0, 64, SCREEN_H, onLeft ? [0, curve, curve, 0] : [curve, 0, 0, curve]);
      dg.fill();
      colX = rx; colW = 64; colTop = statusH + 4; colH = SCREEN_H - statusH - 8;
    } else {
      // A capsule beside the apps, centred, sized to its tabs.
      const avail = SCREEN_H - statusH - 24;
      colH = Math.min(n * 68 + 12, avail);
      colX = onLeft ? 10 : SCREEN_W - 70; colW = 60;
      const top = statusH + 12 + (avail - colH) / 2;
      dg.fillStyle = light ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)';
      dg.beginPath(); dg.roundRect(colX, top, 60, colH, 30); dg.fill();
      dg.strokeStyle = light ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.28)'; dg.lineWidth = 1.1;
      dg.beginPath(); dg.roundRect(colX + 0.5, top + 0.5, 59, colH - 1, 29.5); dg.stroke();
      colTop = top + 6; colH -= 12;
    }
    const slot = colH / n;
    shownTabs.forEach((t, i) => {
      const cy = colTop + (i + 0.5) * slot;
      const on = i === 0;
      const col = on ? (edge ? tabInk : css(acc)) : (tabLight ? 'rgba(26,26,29,0.4)' : 'rgba(255,255,255,0.4)');
      drawTabIcon(dg, t.iconName || 'apps', colX + colW / 2, cy - 6, 22, col);
      dg.save();
      dg.font = `${on ? 700 : 500} 9px ${UI}`;
      (dg as Ctx).letterSpacing = '0.5px';
      dg.textAlign = 'center'; dg.textBaseline = 'middle'; dg.fillStyle = col;
      dg.fillText(ellipsize(dg, tabLabel(t), colW - 8), colX + colW / 2, cy + 13.5);
      dg.restore();
      if (on && edge) {
        // The selection bar on the cell's edge facing the apps.
        dg.fillStyle = tabInk;
        const bxp = onLeft ? colX + colW - 7 : colX + 4;
        dg.beginPath(); dg.roundRect(bxp, cy - 18, 3, 36, onLeft ? [1.5, 0, 0, 1.5] : [0, 1.5, 1.5, 0]); dg.fill();
      }
    });
    if (onLeft) left = outerW; else right = SCREEN_W - outerW;
  }

  // Search pill and the menu button.
  const searchOn = bool(s.searchBarEnabled, true) && str(s.searchBarPlacement, 'TOP') !== 'HIDDEN';
  const searchBottom = str(s.searchBarPlacement, 'TOP') === 'BOTTOM';
  const sh = 49;
  const sy = searchBottom ? SCREEN_H - 34 - sh : statusH + 33;
  if (searchOn) {
    const sx = left + 14.6, sw = right - 64.5 - sx;
    const pill = (x: number, w: number, h = sh) => {
      const y = sy + (sh - h) / 2;
      if (bar) { filledBar(dg, bar, x, y, w, h, h / 2); return; }
      dg.fillStyle = light ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)';
      dg.beginPath(); dg.roundRect(x, y, w, h, h / 2); dg.fill();
      dg.strokeStyle = light ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.28)'; dg.lineWidth = 1.1;
      dg.beginPath(); dg.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, h / 2); dg.stroke();
    };
    const pl = bar ? bar.light : light;
    pill(sx, sw);
    magnifier(dg, sx + 26, sy + sh / 2, 18, pl ? 'rgba(26,26,29,0.8)' : 'rgba(255,255,255,0.9)');
    dg.save();
    dg.font = `400 15px ${UI}`; dg.textBaseline = 'middle';
    dg.fillStyle = pl ? 'rgba(26,26,29,0.5)' : 'rgba(255,255,255,0.6)';
    dg.fillText(ellipsize(dg, str(s.searchBarHintText, 'Search apps, contacts, calculate…'), sw - 60), sx + 46, sy + sh / 2 + 0.5);
    dg.restore();
    const mx = right - 12.3 - 43.7;
    pill(mx, 43.7, 43.7);
    dg.fillStyle = pl ? 'rgba(26,26,29,0.8)' : 'rgba(255,255,255,0.9)';
    for (let k = -1; k <= 1; k++) { dg.beginPath(); dg.arc(mx + 21.85, sy + sh / 2 + k * 5.5, 1.7, 0, 7); dg.fill(); }
  }

  // Top / bottom tab bars.
  let gridTop = searchOn && !searchBottom ? sy + sh + 18.5 : statusH + 24;
  let gridBottom = SCREEN_H - 32 - (searchOn && searchBottom ? 70 : 0);
  if (tabPos === 'TOP_HORIZONTAL' || tabPos === 'BOTTOM_HORIZONTAL') {
    const top = tabPos === 'TOP_HORIZONTAL';
    const n = shownTabs.length;
    const few = n <= 3;
    // Floating Pill: a capsule like the search bar, 14 dp in. Edge Dock: a full-width band
    // to the screen edge, icon over label, a short bar under the selected tab.
    const barH = edge ? 57 : few ? 39 : 46;
    const bx = edge ? 0 : 14, bw = edge ? SCREEN_W : SCREEN_W - 28;
    const by = top ? (searchOn && !searchBottom ? sy + sh + 10 : statusH + 12) : SCREEN_H - 16 - barH - (searchOn && searchBottom ? sh + 12 : 0);
    if (edge) {
      dg.fillStyle = bar ? bar.fill : veil;
      if (top) dg.fillRect(0, 0, SCREEN_W, by + barH); else dg.fillRect(0, by, SCREEN_W, SCREEN_H - by);
      dg.fillStyle = light ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.22)';
      dg.fillRect(0, top ? by + barH - 0.75 : by, SCREEN_W, 0.75);
    } else {
      if (bar) filledBar(dg, bar, bx, by, bw, barH, barH / 2);
      else {
      dg.fillStyle = light ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)';
      dg.beginPath(); dg.roundRect(bx, by, bw, barH, barH / 2); dg.fill();
      dg.strokeStyle = light ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.28)'; dg.lineWidth = 1.1;
      dg.beginPath(); dg.roundRect(bx + 0.5, by + 0.5, bw - 1, barH - 1, barH / 2); dg.stroke();
      }
    }
    // Tabs share the width evenly up to five; past that each is 76 dp and the row scrolls.
    const inner = edge ? 0 : 6;
    const itemW = n <= 5 ? (bw - inner * 2) / n : 76;
    dg.save();
    dg.beginPath(); dg.rect(bx, by, bw, barH); dg.clip();
    shownTabs.forEach((t, i) => {
      const cx = bx + inner + itemW * (i + 0.5);
      const on = i === 0;
      const col = on ? (edge ? tabInk : css(acc)) : (tabLight ? 'rgba(26,26,29,0.5)' : 'rgba(255,255,255,0.5)');
      dg.save();
      dg.textAlign = 'center'; dg.textBaseline = 'middle'; dg.fillStyle = col;
      if (edge) {
        drawTabIcon(dg, t.iconName || 'apps', cx, by + 11 + 10.5, 21, col);
        dg.font = `${on ? 700 : 500} 9.5px ${UI}`; (dg as Ctx).letterSpacing = '0.5px';
        dg.fillText(ellipsize(dg, tabLabel(t), itemW - 8), cx, by + 11 + 21 + 3 + 5.5);
        if (on) { dg.fillStyle = tabInk; dg.beginPath(); dg.roundRect(cx - 14, top ? by + barH - 3 : by, 28, 3, 1.5); dg.fill(); }
      } else if (few) {
        dg.font = `${on ? 700 : 500} 11.5px ${UI}`; (dg as Ctx).letterSpacing = '0.8px';
        const label = ellipsize(dg, tabLabel(t), itemW - 34);
        const w = 16 + 6 + dg.measureText(label).width;
        drawTabIcon(dg, t.iconName || 'apps', cx - w / 2 + 8, by + barH / 2, 16, col);
        dg.textAlign = 'left';
        dg.fillText(label, cx - w / 2 + 22, by + barH / 2 + 0.5);
      } else {
        drawTabIcon(dg, t.iconName || 'apps', cx, by + 2 + 7 + 8.5, 17, col);
        dg.font = `${on ? 700 : 500} 8.5px ${UI}`; (dg as Ctx).letterSpacing = '0.5px';
        dg.fillText(ellipsize(dg, tabLabel(t), itemW - 8), cx, by + 2 + 7 + 17 + 1 + 5);
      }
      dg.restore();
    });
    dg.restore();
    if (top) gridTop = by + barH + 12; else gridBottom = by - 8;
  }

  // The app grid.
  const dCols = clamp(Math.round(num(s.drawerGridColumns, 4)), 2, 8);
  const dRows = clamp(Math.round(num(s.drawerGridRows, 5)), 2, 12);
  const gx = left + 4.4, gw = right - 5 - gx;
  const pitchX = gw / dCols, pitchY = (gridBottom - gridTop) / dRows;
  const dIcon = Math.min(50 * iconScale * clamp(num(s.drawerIconSizeFactor, 1), 0.5, 1.6), pitchX * 0.8, pitchY * 0.66);
  const labels = bool(s.showIconLabelsInDrawer, true);
  const labelSize = 13.5 * clamp(num(s.drawerIconLabelSizeFactor, 1), 0.6, 1.6);
  // Sample apps: a setup never shows which apps someone has, and icon packs can't be drawn here.
  type Tile = { label: string; draw: (x: number, y: number, size: number) => void };
  const tiles: Tile[] = DRAWER_APPS.map((app) => ({ label: faApp(app).label, draw: (x, y, size) => icon(dg, app, x, y, size, shape, themedIcons) }));
  tiles.sort((a, b) => a.label.localeCompare(b.label));
  let n = 0;
  for (let r = 0; r < dRows && n < tiles.length; r++) {
    for (let c = 0; c < dCols && n < tiles.length; c++) {
      const tile = tiles[n++];
      const cx = gx + c * pitchX + pitchX / 2, cy = gridTop + r * pitchY + pitchY / 2;
      tile.draw(cx - dIcon / 2, cy - dIcon / 2, dIcon);
      if (labels) {
        dg.save();
        dg.font = `400 ${labelSize}px ${UI}`; dg.textAlign = 'center'; dg.textBaseline = 'middle';
        dg.fillStyle = ink;
        if (!light) { dg.shadowColor = 'rgba(0,0,0,0.35)'; dg.shadowBlur = 3 * K; }
        dg.fillText(ellipsize(dg, tile.label, pitchX - 6), cx, cy + dIcon / 2 + labelSize * 1.25);
        dg.restore();
      }
    }
  }
  if (statusH) statusBar(dg, ink);

  return { home, drawer };
}
