/**
 * Every clock style of the app (ClockType), drawn the way the app lays it out: a port of
 * ClockWidget.kt, CanvasClocks.kt and ClockStyles{Extra,Graphic,Pop,Cute}.kt. Each face is built
 * from a few layout pieces that mirror Compose (text, row, column, box, padding, canvas), at its
 * natural size in dp; the caller then trims it to its ink and fits it into the clock's box, as
 * FitClockBox does on the phone.
 *
 * Shadow offsets / blurs and stroke widths that the app gives in px are turned into dp with a
 * typical phone density (PX).
 */

export type Col = [number, number, number, number]; // r, g, b (0..255), alpha (0..1)
export interface FaceFont { family: string; synth: boolean; fixedWeight?: number }
export interface FaceOpts {
  color: Col; font: FaceFont; clockFont: string; is24h: boolean; seconds: boolean; now: Date;
  /** Extra families the faces use (Cursive, Caveat, Bebas): loaded by the caller. */
  fams: { cursive: string; caveat: string; bebas: string };
}

const PX = 2.75;
const UI = 'Roboto, "Google Sans", "Geist", system-ui, sans-serif';
const MONO = '"Roboto Mono", "Droid Sans Mono", ui-monospace, Menlo, monospace';
const SERIF = '"Noto Serif", Georgia, "Times New Roman", serif';

/* ---------- colour ---------- */

const WHITE: Col = [255, 255, 255, 1];
const BLACK: Col = [0, 0, 0, 1];
const hex = (v: number): Col => [(v >>> 16) & 255, (v >>> 8) & 255, v & 255, ((v >>> 24) & 255) / 255];
const al = (c: Col, a: number): Col => [c[0], c[1], c[2], a];
const lerp = (a: Col, b: Col, t: number): Col => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
const css = (c: Col) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${Math.max(0, Math.min(1, c[3]))})`;
const lin = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const luminance = (c: Col) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
const inkOn = (c: Col): Col => (luminance(c) > 0.5 ? hex(0xff141414) : WHITE);

function toHsv(c: Col): [number, number, number] {
  const r = c[0] / 255, g = c[1] / 255, b = c[2] / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return [h, mx ? d / mx : 0, mx];
}
function fromHsv(h: number, s: number, v: number, a = 1): Col {
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255, a];
}
const colorful = (c: Col) => { const h = toHsv(c); return h[1] >= 0.18 && h[2] >= 0.12; };
/** ClockPalette.HueFollow: the face's palette turned into the clock colour's hue. */
function hueFollow(user: Col, anchor: Col) {
  const u = toHsv(user), a = toHsv(anchor);
  const shift = u[1] < 0.18 || u[2] < 0.12 ? null : u[0] - a[0];
  return (c: Col): Col => {
    if (shift === null) return c;
    const h = toHsv(c);
    if (h[1] < 0.12) return c;
    return fromHsv((((h[0] + shift) % 360) + 360) % 360, h[1], h[2], c[3]);
  };
}

/* ---------- time ---------- */

const two = (n: number) => String(n).padStart(2, '0');
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** The few SimpleDateFormat patterns the faces use. */
function fmt(d: Date, p: string): string {
  return p.replace(/EEEE|EEE|MMMM|MMM|MM|yyyy|dd|d|HH|hh|h|mm|a|'[^']*'/g, (t) => {
    switch (t) {
      case 'EEEE': return DAYS[d.getDay()];
      case 'EEE': return DAYS[d.getDay()].slice(0, 3);
      case 'MMMM': return MONTHS[d.getMonth()];
      case 'MMM': return MONTHS[d.getMonth()].slice(0, 3);
      case 'MM': return two(d.getMonth() + 1);
      case 'yyyy': return String(d.getFullYear());
      case 'dd': return two(d.getDate());
      case 'd': return String(d.getDate());
      case 'HH': return two(d.getHours());
      case 'hh': return two(d.getHours() % 12 || 12);
      case 'h': return String(d.getHours() % 12 || 12);
      case 'mm': return two(d.getMinutes());
      case 'a': return d.getHours() < 12 ? 'AM' : 'PM';
      default: return t.slice(1, -1);
    }
  });
}

/* ---------- layout: a little Compose ---------- */

type G = CanvasRenderingContext2D & { letterSpacing: string };
/** A laid-out piece: its size in dp and how to draw it with its top-left at (x, y). */
export interface N { w: number; h: number; d: (g: G, x: number, y: number) => void }
type Paint = Col | ((g: G, w: number, h: number) => CanvasGradient);
/** Shadow(color, Offset(dx, dy), blur) in the app's px. */
type Sh = [Col, number, number, number];
interface TO {
  size: number; wt?: number; c?: Paint; fam?: string | 'clock'; it?: boolean; ls?: number; lh?: number;
  sh?: Sh; st?: number; join?: CanvasLineJoin;
}

let F: FaceOpts;
const meas = document.createElement('canvas').getContext('2d') as G;
const scaleOf = (g: G) => { const m = g.getTransform(); return Math.hypot(m.a, m.b) || 1; };

function fontOf(o: TO): string {
  let fam = o.fam ?? UI, wt = o.wt ?? 400;
  if (fam === 'clock') { fam = F.font.family; wt = F.font.fixedWeight ?? wt; }
  return `${o.it ? 'italic ' : ''}${wt} ${o.size}px ${fam}`;
}
function setShadow(g: G, sh?: Sh) {
  if (!sh) return;
  const k = scaleOf(g);
  g.shadowColor = css(sh[0]);
  g.shadowOffsetX = (sh[1] / PX) * k; g.shadowOffsetY = (sh[2] / PX) * k;
  g.shadowBlur = (sh[3] / PX) * 1.15 * k;
}
const paintOf = (g: G, p: Paint, w: number, h: number) => (Array.isArray(p) ? css(p) : p(g, w, h));
const vgrad = (stops: [number, Col][]) => (g: G, _w: number, h: number) => {
  const gr = g.createLinearGradient(0, 0, 0, h);
  for (const [t, c] of stops) gr.addColorStop(t, css(c));
  return gr;
};
const dgrad = (cols: Col[]) => (g: G, w: number, h: number) => {
  const gr = g.createLinearGradient(0, 0, w, h);
  cols.forEach((c, i) => gr.addColorStop(i / Math.max(1, cols.length - 1), css(c)));
  return gr;
};

/** Text: one line, its box the font's line (or lineHeight), the glyphs centred in it. */
function text(t: string, o: TO): N {
  meas.font = fontOf(o); meas.letterSpacing = `${o.ls ?? 0}px`;
  const m = meas.measureText(t);
  const asc = m.fontBoundingBoxAscent ?? o.size * 0.93, desc = m.fontBoundingBoxDescent ?? o.size * 0.24;
  const w = Math.max(0, m.width), h = o.lh ?? asc + desc;
  const base = (h - (asc + desc)) / 2 + asc;
  return {
    w, h, d(g, x, y) {
      g.save();
      g.font = fontOf(o); g.letterSpacing = `${o.ls ?? 0}px`;
      g.textBaseline = 'alphabetic'; g.textAlign = 'left';
      g.translate(x, y);
      setShadow(g, o.sh);
      const p = paintOf(g, o.c ?? F.color, w, h);
      if (o.st) {
        g.strokeStyle = p; g.lineWidth = o.st / PX; g.lineJoin = o.join ?? 'round';
        g.strokeText(t, 0, base);
      } else { g.fillStyle = p; g.fillText(t, 0, base); }
      g.restore();
    },
  };
}
const sp = (w: number, h = 0): N => ({ w, h, d() {} });
type VA = 't' | 'c' | 'b';
type HA = 's' | 'c' | 'e';
function row(ch: (N | null | false)[], gap = 0, va: VA = 't'): N {
  const k = ch.filter(Boolean) as N[];
  const w = k.reduce((a, n) => a + n.w, 0) + gap * Math.max(0, k.length - 1), h = Math.max(0, ...k.map((n) => n.h));
  return { w, h, d(g, x, y) { let cx = x; for (const n of k) { n.d(g, cx, y + (va === 't' ? 0 : va === 'c' ? (h - n.h) / 2 : h - n.h)); cx += n.w + gap; } } };
}
function col(ch: (N | null | false)[], gap = 0, ha: HA = 's'): N {
  const k = ch.filter(Boolean) as N[];
  const h = k.reduce((a, n) => a + n.h, 0) + gap * Math.max(0, k.length - 1), w = Math.max(0, ...k.map((n) => n.w));
  return { w, h, d(g, x, y) { let cy = y; for (const n of k) { n.d(g, x + (ha === 's' ? 0 : ha === 'c' ? (w - n.w) / 2 : w - n.w), cy); cy += n.h + gap; } } };
}
/** padding: all, [h, v] or [start, top, end, bottom]. */
function pad(n: N, p: number | [number, number] | [number, number, number, number]): N {
  const [l, t, r, b] = typeof p === 'number' ? [p, p, p, p] : p.length === 2 ? [p[0], p[1], p[0], p[1]] : p;
  return { w: n.w + l + r, h: n.h + t + b, d(g, x, y) { n.d(g, x + l, y + t); } };
}
/** A fixed or minimum size, the content centred. */
function sized(n: N | null, w: number, h: number, min = false): N {
  const W = min && n ? Math.max(w, n.w) : w, H = min && n ? Math.max(h, n.h) : h;
  return { w: W, h: H, d(g, x, y) { n?.d(g, x + (W - n.w) / 2, y + (H - n.h) / 2); } };
}
type Al = 'c' | 'tl' | 'tc' | 'tr' | 'cl' | 'cr' | 'bl' | 'bc' | 'br';
/** Box: as big as its largest child, each child at its alignment. */
function stack(items: (N | [N, Al] | null | false)[], def: Al = 'tl'): N {
  const k = items.filter(Boolean).map((i) => (Array.isArray(i) ? i : [i, def])) as [N, Al][];
  const w = Math.max(0, ...k.map(([n]) => n.w)), h = Math.max(0, ...k.map(([n]) => n.h));
  return {
    w, h, d(g, x, y) {
      for (const [n, a] of k) {
        const fx = a.endsWith('l') ? 0 : a.endsWith('r') ? 1 : 0.5;
        const fy = a.startsWith('t') ? 0 : a.startsWith('b') ? 1 : 0.5;
        n.d(g, x + (w - n.w) * fx, y + (h - n.h) * fy);
      }
    },
  };
}
/** Draws behind (or in front of) the content, at the content's size. */
const behind = (n: N, f: (g: G, w: number, h: number) => void, front = false): N => ({
  w: n.w, h: n.h,
  d(g, x, y) {
    if (front) n.d(g, x, y);
    g.save(); g.translate(x, y); f(g, n.w, n.h); g.restore();
    if (!front) n.d(g, x, y);
  },
});
const canvas = (w: number, h: number, f: (g: G, w: number, h: number) => void): N => behind(sp(w, h), f);
const off = (n: N, dx: number, dy: number): N => ({ w: n.w, h: n.h, d(g, x, y) { n.d(g, x + dx, y + dy); } });
/** Turned about its centre; its layout size stays (Modifier.rotate / graphicsLayer). */
const rot = (n: N, deg: number): N => ({
  w: n.w, h: n.h,
  d(g, x, y) {
    g.save(); g.translate(x + n.w / 2, y + n.h / 2); g.rotate((deg * Math.PI) / 180); n.d(g, -n.w / 2, -n.h / 2); g.restore();
  },
});
/** Box with a background, clip shape and border (Compose: clip → background → border → padding). */
function boxed(n: N, o: { bg?: Paint; r?: number | [number, number, number, number]; border?: [number, Paint]; pad?: Parameters<typeof pad>[1] }): N {
  const inner = o.pad !== undefined ? pad(n, o.pad) : n;
  return {
    w: inner.w, h: inner.h,
    d(g, x, y) {
      const w = inner.w, h = inner.h;
      const r = o.r === undefined ? 0 : typeof o.r === 'number' ? Math.min(o.r, w / 2, h / 2) : o.r;
      g.save(); g.translate(x, y);
      if (o.bg) { g.fillStyle = paintOf(g, o.bg, w, h); g.beginPath(); g.roundRect(0, 0, w, h, r); g.fill(); }
      if (o.border && o.border[0] > 0) {
        const bw = o.border[0];
        g.strokeStyle = paintOf(g, o.border[1], w, h); g.lineWidth = bw;
        const rr = typeof r === 'number' ? Math.max(0, r - bw / 2) : r.map((v) => Math.max(0, v - bw / 2));
        g.beginPath(); g.roundRect(bw / 2, bw / 2, w - bw, h - bw, rr); g.stroke();
      }
      g.restore();
      inner.d(g, x, y);
    },
  };
}
const rect = (w: number, h: number, c: Paint, r = 0): N => canvas(w, h, (g, W, H) => { g.fillStyle = paintOf(g, c, W, H); g.beginPath(); g.roundRect(0, 0, W, H, r); g.fill(); });
/** Laid out a quarter turn to the left, taking the turned size. */
const sideways = (n: N): N => ({
  w: n.h, h: n.w,
  d(g, x, y) { g.save(); g.translate(x, y + n.w); g.rotate(-Math.PI / 2); n.d(g, 0, 0); g.restore(); },
});
/** Text without the font's empty room above and below (SidebarClock.trimLeading). */
const trim = (n: N, f: number): N => { const cut = n.h * f; return { w: n.w, h: n.h - 2 * cut, d(g, x, y) { n.d(g, x, y - cut); } }; };
/** Draws the content on its own layer, then [post] composites over it there (Die Cut, Glass). */
const layer = (n: N, post: (g: G, w: number, h: number) => void): N => ({
  w: n.w, h: n.h,
  d(g, x, y) {
    const k = scaleOf(g), m = 4;
    const c = document.createElement('canvas');
    c.width = Math.ceil((n.w + m * 2) * k); c.height = Math.ceil((n.h + m * 2) * k);
    const lg = c.getContext('2d') as G;
    lg.scale(k, k); lg.translate(m, m);
    n.d(lg, 0, 0);
    post(lg, n.w, n.h);
    g.drawImage(c, x - m, y - m, n.w + m * 2, n.h + m * 2);
  },
});

/* ---------- shared bits ---------- */

const fs = () => CLOCK_FONT_SCALE[F.clockFont] ?? 1;
export const CLOCK_FONT_SCALE: Record<string, number> = {
  WIDE_EXTENDED: 0.74, NEON_OUTLINE: 0.74, BLOCK_SIGNAGE: 0.8, FUTURISTIC: 0.8, GLITCH: 0.9, ROUNDED_GEOMETRIC: 0.9,
  HEAVY_CONDENSED: 1.15, PIXEL_RETRO: 1.25, COMIC_BANG: 1.05, COMIC_LUCKY: 0.92, PUFFY: 0.92, POSTER: 1.1,
  TALL_GOTHIC: 1.15, FAT_FACE: 0.95, INSTRUMENT: 1.1, INSTRUMENT_ITALIC: 1.1, GLOOCK: 0.95, DOTS: 0.92, MAJOR_MONO: 0.8,
  BRUSH_MARKER: 1.1, LONDRINA: 1.05,
};
const hourOf = () => (F.is24h ? F.now.getHours() : F.now.getHours() % 12 || 12);
const hh = () => two(hourOf());
const mm = () => two(F.now.getMinutes());
const hm = () => `${hh()}:${mm()}`;
const amPm = () => (F.now.getHours() < 12 ? 'AM' : 'PM');
const faceShadow: Sh = [al(BLACK, 0.7), 0, 2, 8];
const soft = (a = 0.4): Sh => [al(BLACK, a), 0, 3, 12];
const C = () => F.color;
const ca = (a: number) => al(F.color, a);
const PINK = hex(0xffff8fb1);
/** The small AM / PM tag of the graphic and cute faces (nothing in 24-hour time). */
const amTag = (p?: Parameters<typeof pad>[1]): N | null => {
  if (F.is24h) return null;
  const t = text(amPm(), { size: 12, wt: 600, fam: 'clock', c: ca(0.75), ls: 3, sh: soft(0.35) });
  return p !== undefined ? pad(t, p) : t;
};
const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
  'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty'];
const words = (n: number) => (n < 20 ? ONES[n] : n % 10 === 0 ? TENS[n / 10 | 0] : `${TENS[n / 10 | 0]}-${ONES[n % 10]}`);
const hour12 = () => F.now.getHours() % 12 || 12;
const partOfDay = () => { const h = F.now.getHours(); return h >= 5 && h <= 11 ? 'in the morning' : h >= 12 && h <= 16 ? 'in the afternoon' : h >= 17 && h <= 20 ? 'in the evening' : 'at night'; };
const HOUR_WORDS = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'];

const line = (g: G, x1: number, y1: number, x2: number, y2: number, c: Col, w: number, cap: CanvasLineCap = 'butt') => {
  g.strokeStyle = css(c); g.lineWidth = w; g.lineCap = cap;
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
};
const circle = (g: G, x: number, y: number, r: number, c: Col | string | CanvasGradient, stroke = 0) => {
  g.beginPath(); g.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
  if (stroke) { g.strokeStyle = typeof c === 'object' && Array.isArray(c) ? css(c) : c; g.lineWidth = stroke; g.stroke(); }
  else { g.fillStyle = Array.isArray(c) ? css(c) : c; g.fill(); }
};
const rotAt = (g: G, deg: number, cx: number, cy: number, f: () => void) => {
  g.save(); g.translate(cx, cy); g.rotate((deg * Math.PI) / 180); g.translate(-cx, -cy); f(); g.restore();
};
/** Dial hand: a round-capped line from [tail] below the centre to [len] above, turned [deg]. */
const hand = (g: G, cx: number, cy: number, deg: number, len: number, w: number, c: Col, tail = 0) =>
  rotAt(g, deg, cx, cy, () => line(g, cx, cy + tail, cx, cy - len, c, w, 'round'));
const hourAngle = () => (F.now.getHours() % 12 + F.now.getMinutes() / 60) * 30;
const minuteAngle = () => F.now.getMinutes() * 6;
const pointAt = (cx: number, cy: number, r: number, deg: number): [number, number] => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
};
/** Text centred on a point (TextMeasurer + drawText at point - size / 2). */
function textAt(g: G, t: string, x: number, y: number, o: TO) {
  const n = text(t, o);
  n.d(g, x - n.w / 2, y - n.h / 2);
}

/** Kotlin's Random(seed) (XorWow), so the confetti falls where it does on the phone. */
function kRandom(seed: number) {
  let x = seed | 0, y = seed >> 31, z = 0, w = 0, v = ~x, add = (x << 10) ^ (y >>> 4);
  const next = () => {
    let t = x; t ^= t >>> 2; x = y; y = z; z = w; const v0 = v; w = v0;
    t = (t ^ (t << 1)) ^ v0 ^ (v0 << 4); v = t; add = (add + 362437) | 0; return (t + add) | 0;
  };
  for (let i = 0; i < 64; i++) next();
  return () => (next() >>> 8) / (1 << 24);
}

/* ---------- the faces ---------- */

function digital(): N {
  const s = fs();
  const t = hm() + (F.seconds ? `:${two(F.now.getSeconds())}` : '');
  return row([
    text(t, { size: 72 * s, fam: 'clock', ls: s < 1 || F.clockFont === 'PIXEL_RETRO' ? 0 : -2, sh: [al(BLACK, 0.85), 0, 2, 8] }),
    !F.is24h && sp(6),
    !F.is24h && pad(text(amPm(), { size: 16, wt: 500, fam: 'clock', c: ca(0.75), sh: [al(BLACK, 0.8), 0, 1.5, 5] }), [0, 0, 0, 12]),
  ], 0, 'b');
}

function analog(): N {
  return pad(canvas(160, 160, (g, w, h) => {
    const cx = w / 2, cy = h / 2, r = Math.min(w, h) / 2;
    const n = F.now, sec = n.getSeconds(), mn = n.getMinutes() + sec / 60, hr = (n.getHours() % 12) + mn / 60;
    const accent = C(), isWhite = accent[0] > 250 && accent[1] > 250 && accent[2] > 250;
    for (let i = 0; i < 60; i++) {
      const a = ((i * 6 - 90) * Math.PI) / 180, major = i % 5 === 0, len = major ? r * 0.1 : r * 0.05;
      const c = major && !isWhite ? al(accent, 0.8) : al(WHITE, major ? 0.8 : 0.25);
      line(g, cx + (r - len) * Math.cos(a), cy + (r - len) * Math.sin(a), cx + r * Math.cos(a), cy + r * Math.sin(a), c, (major ? 2.5 : 1) / PX, 'round');
    }
    hand(g, cx, cy, hr * 30, r * 0.52, 5 / PX, WHITE, r * 0.1);
    hand(g, cx, cy, mn * 6, r * 0.73, 3.5 / PX, al(WHITE, 0.95), r * 0.12);
    hand(g, cx, cy, sec * 6, r * 0.84, 2 / PX, accent, r * 0.22);
    circle(g, cx, cy, 5 / PX, accent); circle(g, cx, cy, 2.5 / PX, BLACK);
  }), [0, 6]);
}

function flip(): N {
  const card = (v: string, small = false) => {
    const t = text(v, { size: small ? 36 : 54, wt: 700, fam: 'clock', ls: 1 });
    return behind(boxed(t, {
      r: 12, bg: vgrad([[0, hex(0xff24252e)], [1, hex(0xff16171e)]]), border: [0.75, al(WHITE, 0.16)], pad: small ? [8, 6] : [12, 10],
    }), (g, w, h) => { g.fillStyle = css(al(BLACK, 0.7)); g.fillRect(0, h / 2 - 0.5, w, 1); }, true);
  };
  const colon = (size: number, p: number) => pad(text(':', { size, wt: 300, fam: 'clock', c: ca(0.45) }), [p, 0]);
  return row([
    card(hh()), colon(44, 4), card(mm()),
    F.seconds && colon(32, 3), F.seconds && card(two(F.now.getSeconds()), true),
    !F.is24h && sp(8), !F.is24h && text(amPm(), { size: 14, wt: 500, fam: 'clock', c: ca(0.5) }),
  ], 0, 'c');
}

function wordTime(): string {
  const h = F.now.getHours() % 12, m = F.now.getMinutes(), H = (i: number) => HOUR_WORDS[i % 12].toUpperCase();
  if (m === 0) return `IT IS ${H(h)} O'CLOCK`;
  const steps: [number, string][] = [[5, 'JUST PAST'], [10, 'FIVE PAST'], [15, 'TEN PAST'], [20, 'QUARTER PAST'], [25, 'TWENTY PAST'], [30, 'TWENTY FIVE PAST'],
    [35, 'HALF PAST'], [40, 'TWENTY FIVE TO'], [45, 'TWENTY TO'], [50, 'QUARTER TO'], [55, 'TEN TO'], [60, 'FIVE TO']];
  const [lim, w] = steps.find(([l]) => m < l)!;
  return `IT IS ${w} ${lim <= 35 ? H(h) : H(h + 1)}`;
}
const word = (): N => pad(text(wordTime(), { size: 22, wt: 500, fam: 'clock', lh: 30, ls: 1.5 }), [0, 4]);

function stacked(): N {
  const sh: Sh = [al(BLACK, 0.88), 0, 2.5, 8];
  return pad(col([
    text(hh(), { size: 68, wt: 900, fam: 'clock', ls: -3, lh: 64, sh }),
    text(mm(), { size: 68, wt: 700, fam: 'clock', c: ca(0.85), ls: -3, lh: 64, sh }),
  ], 0, 'c'), [0, 2]);
}

function neon(): N {
  const t = hm() + (F.seconds ? `:${two(F.now.getSeconds())}` : '');
  return row([
    text(t, { size: 70, wt: 800, fam: 'clock', ls: 1, sh: [ca(0.85), 0, 0, 24] }),
    !F.is24h && sp(8), !F.is24h && pad(text(amPm(), { size: 16, wt: 700, fam: 'clock', c: ca(0.7) }), [0, 0, 0, 12]),
  ], 0, 'b');
}

function fuzzy(): N {
  const h = F.now.getHours() % 12, m = F.now.getMinutes(), w = (i: number) => HOUR_WORDS[i % 12];
  const t = m < 5 ? `Around ${w(h)} o'clock` : m < 15 ? `A little past ${w(h)}` : m < 25 ? `Quarter past ${w(h)}` : m < 35 ? `About half past ${w(h)}`
    : m < 45 ? `Twenty to ${w(h + 1)}` : m < 55 ? `Quarter to ${w(h + 1)}` : `Almost ${w(h + 1)}`;
  return text(t, { size: 24, fam: 'clock' });
}

function binary(): N {
  const n = F.now, h = hourOf(), m = n.getMinutes(), s = n.getSeconds();
  const bits = (v: number, c: number) => Array.from({ length: c }, (_, i) => (v & (1 << (c - 1 - i))) !== 0);
  const hb = bits(h, 4), mb = bits(m, 6), sb = bits(s, 6);
  const acc = C();
  const led = (on: boolean) => canvas(18, 18, (g) => {
    const k = on ? 1.08 : 0.95, r = 9 * k;
    const gr = g.createRadialGradient(9, 9, 0, 9, 9, r);
    if (on) { gr.addColorStop(0, '#fff'); gr.addColorStop(1, css(acc)); } else { gr.addColorStop(0, '#22252E'); gr.addColorStop(1, '#14151B'); }
    circle(g, 9, 9, r, gr);
    circle(g, 9, 9, r - 0.5, on ? acc : al(WHITE, 0.12), 1);
  });
  const rows: N[] = [];
  for (let i = 0; i < 6; i++) rows.push(row([i >= 2 ? led(hb[i - 2]) : sp(18, 18), led(mb[i]), led(sb[i])], 0, 'c'));
  const hdr = (t: string) => text(t, { size: 11, wt: 700, c: acc, fam: MONO });
  return boxed(col([
    row([hdr('H O U R'), hdr('M I N'), hdr('S E C')]),
    sp(0, 10),
    col(rows, 8, 'c'),
    sp(0, 12),
    text(`${two(h)} : ${two(m)} : ${two(s)}`, { size: 13, wt: 600, fam: MONO, c: al(acc, 0.85), ls: 2 }),
  ], 0, 'c'), { r: 18, bg: hex(0xe60d0f14), border: [1, al(acc, 0.4)], pad: [20, 14] });
}

function retroLcd(): N {
  const n = F.now, acc = C();
  const green = colorful(acc) ? lerp(hex(0xff9ea792), al(acc, 1), 0.4) : hex(0xff9ea792);
  const dark = hex(0xff1b2018), ghost = hex(0x1f1b2018);
  const days = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const top = row([
    row(days.map((d, i) => {
      const today = i === n.getDay();
      return boxed(text(d, { size: 9, wt: 900, fam: MONO, c: today ? green : al(dark, 0.35) }), { r: 3, bg: today ? dark : undefined, pad: [3, 1] });
    }), 4, 'c'),
    text(`${n.getMonth() + 1}-${n.getDate()}`, { size: 11, wt: 700, fam: MONO, c: dark }),
  ], 0, 'c');
  const big = (t: string, c: Col) => text(t, { size: 46, wt: 700, fam: MONO, c, ls: 2 });
  const sm = (t: string, c: Col) => text(t, { size: 18, wt: 700, fam: MONO, c });
  const main = row([
    !F.is24h && pad(text(amPm()[0], { size: 13, wt: 700, fam: MONO, c: dark }), [0, 0, 4, 8]),
    stack([big('88:88', ghost), big(`${String(hourOf()).padStart(2, ' ')}:${two(n.getMinutes())}`, dark)], 'c'),
    sp(6),
    pad(boxed(stack([sm('88', ghost), sm(two(n.getSeconds()), dark)], 'c'), { r: 4, bg: al(dark, 0.08), pad: [4, 2] }), [0, 0, 0, 6]),
  ], 0, 'b');
  const screen = boxed(col([top, sp(0, 8), main], 0, 'c'), { r: 14, bg: green, border: [1.5, hex(0xff7a8370)], pad: [16, 12] });
  return pad(boxed(screen, { r: 20, bg: vgrad([[0, hex(0xff2b2e35)], [1, hex(0xff191b20)]]), border: [2, hex(0xff424754)], pad: 8 }), [0, 6]);
}

function architectural(): N {
  return col([
    text(fmt(F.now, 'EEE').toUpperCase().split('').join(' '), { size: 44, wt: 700, fam: 'clock', ls: 6, sh: [al(BLACK, 0.88), 0, 2.5, 8] }),
    sp(0, 4),
    text(fmt(F.now, F.is24h ? 'HH:mm' : 'h:mm'), { size: 18, wt: 500, fam: 'clock', c: ca(0.85), ls: 2, sh: [al(BLACK, 0.82), 0, 1.5, 5] }),
  ], 0, 'c');
}

const bubble = (): N => text(fmt(F.now, F.is24h ? 'HHmm' : 'hhmm'), { size: 62, wt: 800, fam: 'clock', ls: 1, sh: [ca(0.35), 0, 6, 12] });

function serifDuo(): N {
  const sh: Sh = [al(BLACK, 0.88), 0, 2.5, 8];
  return row([
    text(fmt(F.now, F.is24h ? 'HH' : 'hh'), { size: 62, wt: 700, fam: 'clock', sh }), sp(4),
    text(mm(), { size: 62, fam: 'clock', c: al(WHITE, 0.95), sh }),
  ], 0, 'c');
}

function calligraphy(): N {
  const sh: Sh = [al(BLACK, 0.88), 0, 2.5, 8];
  return col([
    text(fmt(F.now, 'EEE') + '.', { size: 58, wt: 600, fam: 'clock', sh }),
    text(fmt(F.now, F.is24h ? 'HH:mm' : 'h:mm a'), { size: 15, wt: 600, fam: 'clock', c: ca(0.85), ls: 1, sh }),
  ], 0, 'c');
}

function minutesSub(): N {
  return pad(row([
    text(fmt(F.now, F.is24h ? 'HH' : 'h'), { size: 64, wt: 700, fam: 'clock', sh: [al(BLACK, 0.88), 0, 2.5, 8] }), sp(6),
    pad(text(mm(), { size: 28, wt: 600, fam: 'clock', c: ca(0.88), sh: [al(BLACK, 0.85), 0, 1.5, 5] }), [0, 0, 0, 10]),
  ], 0, 'b'), [0, 0, 0, 2]);
}

function duoWeight(): N {
  const s = fs();
  return row([
    text(hh(), { size: 76 * s, wt: 900, fam: 'clock', sh: faceShadow }),
    text(mm(), { size: 76 * s, wt: 100, fam: 'clock', c: ca(0.72), sh: faceShadow }),
    !F.is24h && pad(text(amPm(), { size: 14, wt: 500, fam: 'clock', c: ca(0.6) }), [6, 0, 0, 14]),
  ], 0, 'b');
}

function capsule(): N {
  const s = fs(), even = F.now.getSeconds() % 2 === 0;
  return boxed(row([
    rect(10, 10, ca(even ? 1 : 0.35), 5), sp(14),
    text(hm(), { size: 52 * s, wt: 500, fam: 'clock' }),
    !F.is24h && pad(text(amPm(), { size: 13, wt: 600, fam: 'clock', c: ca(0.65) }), [8, 0, 0, 0]),
  ], 0, 'c'), { r: 999, bg: al(BLACK, 0.28), border: [1.2, ca(0.55)], pad: [26, 8] });
}

const outline = (): N => text(hm() + (F.seconds ? `:${two(F.now.getSeconds())}` : ''), { size: 84 * fs(), wt: 700, fam: 'clock', st: 4 });

function aurora(): N {
  const h = toHsv(C());
  const shifted = fromHsv((h[0] + 70) % 360, Math.max(h[1], 0.55), 1);
  return text(hm(), { size: 80 * fs(), wt: 800, fam: 'clock', c: dgrad([WHITE, al(C(), 1), shifted]), sh: [al(shifted, 0.55), 0, 0, 24] });
}

function terminal(): N {
  const t = hm() + (F.seconds ? `:${two(F.now.getSeconds())}` : '') + (F.is24h ? '' : ` ${amPm().toLowerCase()}`);
  return boxed(col([
    text('orion@home:~$ date', { size: 12, fam: MONO, c: ca(0.55) }),
    row([text(`> ${t}`, { size: 40, wt: 700, fam: MONO }), sp(6), rect(18, 34, ca(F.now.getSeconds() % 2 === 0 ? 0.9 : 0))], 0, 'c'),
    text(fmt(F.now, 'EEE dd MMM yyyy').toLowerCase(), { size: 12, fam: MONO, c: ca(0.55) }),
  ]), { r: 14, bg: hex(0xcc0a0d0a), border: [1, ca(0.35)], pad: [18, 12] });
}

function dayProgress(): N {
  const s = fs(), mins = F.now.getHours() * 60 + F.now.getMinutes(), frac = mins / 1440;
  const top = row([
    text(hm(), { size: 68 * s, wt: 600, fam: 'clock', sh: faceShadow }),
    !F.is24h && pad(text(amPm(), { size: 14, fam: 'clock', c: ca(0.6) }), [6, 0, 0, 12]),
  ], 0, 'b');
  const note = text(`${Math.floor(frac * 100)}% of today · ${Math.floor((1440 - mins) / 60)}h ${(1440 - mins) % 60}m left`, { size: 12, wt: 500, c: ca(0.7), ls: 0.3 });
  const W = Math.max(top.w, note.w);
  const bar = canvas(W, 6, (g, w, h) => {
    g.fillStyle = css(ca(0.18)); g.beginPath(); g.roundRect(0, 0, w, h, h / 2); g.fill();
    g.fillStyle = css(C()); g.beginPath(); g.roundRect(0, 0, w * Math.min(1, Math.max(0.02, frac)), h, h / 2); g.fill();
  });
  return col([top, sp(0, 4), bar, sp(0, 6), note]);
}

function orbitArcs(): N {
  const n = F.now, h = (n.getHours() % 12) + n.getMinutes() / 60, m = n.getMinutes() + n.getSeconds() / 60, s = n.getSeconds();
  const rings = canvas(170, 162, (g, w, H) => {
    let inset = 6;
    ([[h / 12, 10], [m / 60, 7], [s / 60, 4]] as [number, number][]).forEach(([frac, sw], i) => {
      const r = (Math.min(w, H) - inset * 2) / 2;
      g.lineWidth = sw;
      g.strokeStyle = css(ca(0.14)); g.lineCap = 'butt';
      g.beginPath(); g.arc(w / 2, H / 2, r, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = css(ca(1 - i * 0.25)); g.lineCap = 'round';
      g.beginPath(); g.arc(w / 2, H / 2, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(frac, 0.005)); g.stroke();
      inset += sw + 6;
    });
  });
  const mid = col([
    text(hm(), { size: 30 * fs(), wt: 700, fam: 'clock' }),
    text(fmt(n, 'EEE').toUpperCase(), { size: 10, wt: 600, c: ca(0.6), ls: 2 }),
  ], 0, 'c');
  return pad(stack([rings, [mid, 'c']]), [0, 4]);
}

function editorial(): N {
  const s = fs();
  return row([
    text(hh(), { size: 104 * s, wt: 700, fam: 'clock', sh: faceShadow }), sp(10),
    rect(2, 72, ca(0.5)), sp(12),
    col([
      text(mm(), { size: 40 * s, wt: 500, fam: 'clock' }),
      text(fmt(F.now, 'EEEE').toUpperCase(), { size: 11, wt: 700, c: ca(0.7), ls: 2.5 }),
      !F.is24h && text(amPm(), { size: 11, c: ca(0.5), ls: 2 }),
    ]),
  ], 0, 'c');
}

function glass(): N {
  const size = 96 * fs(), t = hm(), tint = lerp(WHITE, al(C(), 1), 0.3);
  const o: TO = { size, wt: 900, fam: 'clock' };
  return pad(col([
    stack([
      off(text(t, { ...o, c: al(BLACK, 0.18), sh: [al(BLACK, 0.45), 0, 8, 30] }), 0, 5),
      text(t, { ...o, c: al(tint, 0.38) }),
      text(t, { ...o, c: vgrad([[0, al(WHITE, 0.42)], [0.45, al(WHITE, 0.06)], [1, al(WHITE, 0)]]) }),
      text(t, { ...o, st: 3.5, c: vgrad([[0, WHITE], [0.35, al(WHITE, 0.25)], [0.8, al(WHITE, 0.12)], [1, al(WHITE, 0.6)]]) }),
    ]),
    !F.is24h && text(amPm(), { size: 13, wt: 600, fam: 'clock', c: al(WHITE, 0.8), ls: 4, sh: [al(BLACK, 0.4), 0, 2, 6] }),
  ], 0, 'c'), [10, 12]);
}

function comic(): N {
  const ink = hex(0xff111111);
  const fill = luminance(C()) > 0.85 ? hex(0xffffd43b) : al(C(), 1);
  const burst = lerp(fill, hex(0xffff4d6d), 0.65);
  const o: TO = { size: 78 * fs(), wt: 900, fam: 'clock' }, t = hm();
  const layered = stack([
    off(text(t, { ...o, c: ink, st: 16 }), 5, 5), off(text(t, { ...o, c: ink }), 5, 5),
    text(t, { ...o, c: ink, st: 16 }), text(t, { ...o, c: fill }),
    off(text(t, { ...o, st: 2, c: vgrad([[0, al(WHITE, 0.7)], [1, al(WHITE, 0)]]) }), -1.5, -2),
  ]);
  const body = rot(pad(layered, [34, 26]), -5);
  return pad(behind(body, (g, w, h) => {
    const cx = w / 2, cy = h / 2, rx = w / 2 - 4, ry = h / 2 - 4;
    const path = new Path2D();
    for (let i = 0; i < 28; i++) {
      const a = (Math.PI * i) / 14 - Math.PI / 2, k = i % 2 === 0 ? 1 : 0.78;
      const x = cx + Math.cos(a) * rx * k, y = cy + Math.sin(a) * ry * k;
      if (i) path.lineTo(x, y); else path.moveTo(x, y);
    }
    path.closePath();
    g.save(); g.translate(5 / PX, 5 / PX); g.fillStyle = css(ink); g.fill(path); g.restore();
    g.fillStyle = css(burst); g.fill(path);
    g.strokeStyle = css(ink); g.lineWidth = 4; g.lineJoin = 'round'; g.stroke(path);
    const step = 9;
    for (let y = cy - ry, r = 0; y < cy + ry; y += step * 0.86, r++) {
      for (let x = cx - rx + (r % 2 ? step / 2 : 0); x < cx + rx; x += step) {
        const dx = (x - cx) / rx, dy = (y - cy) / ry, d = dx * dx + dy * dy;
        if (d < 0.55) circle(g, x, y, 1.6, al(WHITE, 0.22 * (1 - d)));
      }
    }
  }), [6, 4]);
}

function sticker(): N {
  const s = fs(), tilts = [-7, 4, 0, -3, 6];
  return pad(row(hm().split('').map((ch, i) => {
    if (ch === ':') return pad(text(':', { size: 60 * s, wt: 900, fam: 'clock', c: WHITE, sh: [al(BLACK, 0.4), 0, 4, 10] }), [2, 0]);
    const o: TO = { size: 80 * s, wt: 900, fam: 'clock' };
    return rot(pad(stack([
      off(text(ch, { ...o, c: al(BLACK, 0.3), st: 26 }), 0, 5),
      text(ch, { ...o, c: WHITE, st: 26 }),
      text(ch, { ...o, c: i < 2 ? C() : lerp(al(C(), 1), hex(0xff7c3aed), 0.45) }),
    ]), [1, 0]), tilts[i % tilts.length]);
  }), 0, 'c'), [10, 12]);
}

function doodle(): N {
  const s = fs();
  const time = behind(rot(text(hm(), { size: 84 * s, wt: 700, fam: 'clock', sh: [al(BLACK, 0.45), 0, 3, 8] }), -3), (g, w, h) => {
    const star = (cx: number, cy: number, r: number) => {
      for (let k = 0; k < 4; k++) {
        const a = (Math.PI / 4) * k;
        line(g, cx - Math.cos(a) * r, cy - Math.sin(a) * r, cx + Math.cos(a) * r, cy + Math.sin(a) * r, C(), 2.2, 'round');
      }
    };
    star(w + 6, h * 0.18, 7); star(-8, h * 0.72, 5);
  }, true);
  const under = canvas(190, 16, (g, w, h) => {
    g.strokeStyle = css(ca(0.85)); g.lineWidth = 3; g.lineCap = 'round';
    g.beginPath();
    g.moveTo(w * 0.04, h * 0.55); g.bezierCurveTo(w * 0.3, h * 0.15, w * 0.6, h * 0.95, w * 0.96, h * 0.35);
    g.moveTo(w * 0.1, h * 0.85); g.bezierCurveTo(w * 0.4, h * 0.45, w * 0.7, h * 1.05, w * 0.9, h * 0.7);
    g.stroke();
  });
  const day = (F.is24h ? fmt(F.now, 'EEEE') : `${amPm()} · ${fmt(F.now, 'EEEE')}`).toLowerCase();
  return pad(col([time, under, rot(pad(text(day, { size: 18, fam: 'clock', c: ca(0.8) }), [0, 2, 0, 0]), -2)], 0, 'c'), [18, 6]);
}

function vogue(): N {
  const s = fs();
  const big = text(hh(), { size: 132 * s, fam: 'clock', lh: 128 * s, sh: [al(BLACK, 0.35), 0, 3, 14] });
  const min = text(mm(), { size: 54 * s, wt: 300, fam: 'clock', it: true, sh: [al(BLACK, 0.5), 0, 2, 10] });
  return pad(col([
    text(fmt(F.now, 'EEEE · d MMMM').toUpperCase(), { size: 10, wt: 600, c: ca(0.75), ls: 3.5 }),
    stack([big, [off(min, 46, -10), 'br']]),
    rect(120, 1, ca(0.6)),
    !F.is24h && pad(text(amPm() === 'AM' ? 'the morning edition' : 'the evening edition', { size: 11, it: true, fam: SERIF, c: ca(0.7) }), [0, 4, 0, 0]),
  ]), [0, 4, 50, 4]);
}

const DOT: Record<string, string[]> = {
  0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'], 1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00010', '00100', '01000', '11111'], 3: ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'], 5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  6: ['00110', '01000', '10000', '11110', '10001', '10001', '01110'], 7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'], 9: ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ':': ['0', '0', '1', '0', '1', '0', '0'],
};
function dotMatrix(): N {
  const t = hm(), blink = F.now.getSeconds() % 2 === 0;
  const cols = t.split('').reduce((a, ch) => a + (DOT[ch]?.[0].length ?? 0) + 1, 0) - 1;
  const board = canvas(cols * 9, 63, (g, _w, h) => {
    const cell = h / 7, r = cell * 0.36;
    let x0 = 0;
    for (const ch of t) {
      const gl = DOT[ch]; if (!gl) continue;
      for (let ro = 0; ro < 7; ro++) for (let c = 0; c < gl[ro].length; c++) {
        const on = gl[ro][c] === '1' && (ch !== ':' || blink), x = x0 + c * cell + cell / 2, y = ro * cell + cell / 2;
        if (on) { circle(g, x, y, r * 1.9, ca(0.28)); circle(g, x, y, r, C()); } else circle(g, x, y, r * 0.8, ca(0.1));
      }
      x0 += (gl[0].length + 1) * cell;
    }
  });
  return col([
    boxed(board, { r: 14, bg: al(BLACK, 0.3), pad: [14, 12] }),
    !F.is24h && pad(text(amPm(), { size: 12, fam: 'clock', c: ca(0.7), ls: 4 }), [0, 6, 0, 0]),
  ], 0, 'c');
}

function tiltDuo(): N {
  const s = fs(), second = lerp(al(C(), 1), hex(0xffff7ab6), 0.55);
  return pad(col([
    rot(off(text(hh(), { size: 96 * s, wt: 900, fam: 'clock', lh: 90 * s, sh: [al(BLACK, 0.45), 0, 4, 14] }), -22, 0), -8),
    rot(off(text(mm(), { size: 96 * s, wt: 900, fam: 'clock', lh: 90 * s, c: second, st: 5 }), 22, -26), -8),
    !F.is24h && off(text(amPm(), { size: 13, wt: 700, fam: 'clock', c: ca(0.7), ls: 3 }), 0, -18),
  ], 0, 'c'), [28, 10]);
}

function bauhaus(): N {
  const hf = hueFollow(C(), hex(0xffe5533d));
  const red = hf(hex(0xffe5533d)), yellow = hf(hex(0xfff4c542)), blue = hf(hex(0xff3b73d9));
  return pad(canvas(170, 170, (g, w) => {
    const c = w / 2, r = w / 2;
    circle(g, c, c + 4, r, al(BLACK, 0.18));
    circle(g, c, c, r, al(lerp(al(C(), 1), BLACK, 0.82), 0.55));
    circle(g, c, c, r - 0.75, ca(0.35), 1.5);
    const m = r * 0.76, s = r * 0.11;
    circle(g, c, c - m, s, red);
    g.fillStyle = css(yellow); g.fillRect(c + m - s, c - s, 2 * s, 2 * s);
    g.fillStyle = css(blue); g.beginPath(); g.moveTo(c, c + m - s * 1.1); g.lineTo(c + s * 1.15, c + m + s); g.lineTo(c - s * 1.15, c + m + s); g.closePath(); g.fill();
    g.fillStyle = css(C()); g.beginPath(); g.roundRect(c - m - s * 1.2, c - s * 0.32, s * 2.4, s * 0.64, s * 0.32); g.fill();
    hand(g, c, c, hourAngle(), r * 0.46, r * 0.1, C());
    rotAt(g, minuteAngle(), c, c, () => line(g, c, c + r * 0.1, c, c - r * 0.7, red, r * 0.045, 'round'));
    circle(g, c, c, r * 0.075, yellow);
  }), 6);
}

function sunMoon(): N {
  const s = fs(), mins = F.now.getHours() * 60 + F.now.getMinutes(), day = mins >= 360 && mins < 1080;
  const t = (day ? mins - 360 : (mins - 1080 + 1440) % 1440) / 720;
  const sun = hex(0xffffc94a);
  const sky = canvas(220, 122, (g, w, h) => {
    const bx = w / 2, by = h - 4, r = Math.min(w / 2 - 24, by - 24);
    g.setLineDash([4, 6]); g.strokeStyle = css(ca(0.35)); g.lineWidth = 1.5;
    g.beginPath(); g.arc(bx, by, r, Math.PI, Math.PI * 2); g.stroke(); g.setLineDash([]);
    g.strokeStyle = css(ca(0.85)); g.lineWidth = 2.5; g.lineCap = 'round';
    g.beginPath(); g.arc(bx, by, r, Math.PI, Math.PI + Math.PI * t); g.stroke();
    line(g, bx - r - 12, by, bx + r + 12, by, ca(0.5), 1.5, 'round');
    const a = Math.PI * t, px = bx - r * Math.cos(a), py = by - r * Math.sin(a), rr = 10;
    if (day) {
      circle(g, px, py, rr * 2.1, al(sun, 0.22));
      for (let i = 0; i < 8; i++) rotAt(g, i * 45, px, py, () => line(g, px, py - rr * 1.35, px, py - rr * 1.75, sun, 2, 'round'));
      circle(g, px, py, rr, sun);
    } else {
      circle(g, px, py, rr * 2, ca(0.16));
      g.save(); g.beginPath(); g.arc(px, py, rr, 0, Math.PI * 2); g.arc(px + rr * 0.55, py - rr * 0.35, rr * 0.9, 0, Math.PI * 2, true);
      g.fillStyle = css(C()); g.fill('evenodd'); g.restore();
    }
  });
  return pad(col([
    sky,
    row([text(hm(), { size: 54 * s, wt: 600, fam: 'clock', sh: soft() }), amTag([6, 0, 0, 10])], 0, 'b'),
    text(fmt(F.now, 'EEEE, d MMMM'), { size: 13, fam: 'clock', c: ca(0.75), sh: soft(0.35) }),
  ], 0, 'c'), 6);
}

function station(): N {
  const red = hueFollow(C(), hex(0xffe23b2e))(hex(0xffe23b2e)), ink = inkOn(C());
  const n = F.now, sec = n.getSeconds(), min = n.getMinutes();
  return pad(canvas(170, 170, (g, w) => {
    const c = w / 2, r = w / 2;
    circle(g, c, c + 4, r, al(BLACK, 0.25));
    circle(g, c, c, r, C());
    circle(g, c, c, r * 0.97, al(ink, 0.15), r * 0.03);
    for (let i = 0; i < 60; i++) rotAt(g, i * 6, c, c, () => {
      const major = i % 5 === 0;
      line(g, c, c - r * 0.9, c, c - r * (major ? 0.7 : 0.83), ink, major ? r * 0.055 : r * 0.018);
    });
    rotAt(g, hourAngle(), c, c, () => line(g, c, c + r * 0.14, c, c - r * 0.52, ink, r * 0.085));
    rotAt(g, min * 6 + sec * 0.1, c, c, () => line(g, c, c + r * 0.18, c, c - r * 0.84, ink, r * 0.065));
    rotAt(g, sec * 6, c, c, () => { line(g, c, c + r * 0.26, c, c - r * 0.56, red, r * 0.022); circle(g, c, c - r * 0.6, r * 0.085, red); });
    circle(g, c, c, r * 0.035, red);
  }), 6);
}

function echo(): N {
  const o: TO = { size: 88 * fs(), wt: 900, fam: 'clock' }, t = hm();
  const copies: N[] = [];
  for (let i = 3; i >= 1; i--) copies.push(off(text(t, { ...o, c: ca(0.62 - i * 0.14), st: 3 }), i * 7, i * 7));
  return col([
    pad(stack([...copies, text(t, { ...o, sh: soft() })]), [6, 6, 30, 30]),
    (() => { const a = amTag(); return a && off(a, 0, -14); })(),
  ], 0, 'c');
}

function quad(): N {
  const s = fs(), ink = inkOn(C());
  const tile = (ch: string, filled: boolean) => boxed(sized(text(ch, { size: 56 * s, wt: 700, fam: 'clock', c: filled ? ink : C() }), 56, 88, true), {
    r: 22, bg: filled ? C() : al(BLACK, 0.22), border: [1.5, ca(filled ? 0 : 0.55)], pad: [10, 0],
  });
  const tiles = (v: string, filled: boolean) => row(v.split('').map((c) => sized(tile(c, filled), 76, 88, true)), 8);
  return pad(col([tiles(hh(), true), tiles(mm(), false), amTag()], 8, 'c'), 6);
}

function staircase(): N {
  const s = fs(), d = hh() + mm(), step = 26 * s;
  return pad(stack([
    row(d.split('').map((ch, i) => pad(text(ch, { size: 86 * s, wt: 900, fam: 'clock', lh: 84 * s, c: i < 2 ? C() : ca(0.7), sh: soft() }), [0, step * i, 0, 0])), 2),
    (() => { const a = amTag([4, 0, 0, 4]); return a && [a, 'bl'] as [N, Al]; })(),
  ]), 8);
}

function column(): N {
  const s = fs(), d = hh() + mm();
  const digits: N[] = [];
  d.split('').forEach((ch, i) => {
    digits.push(text(ch, { size: 62 * s, wt: 700, fam: 'clock', lh: 58 * s, c: i < 2 ? C() : ca(0.6), sh: soft() }));
    if (i === 1) digits.push(pad(rect(26, 3, C(), 1.5), [0, 4]));
  });
  const side = (fmt(F.now, 'EEEE  d MMM') + (F.is24h ? '' : `  ${amPm()}`)).toUpperCase();
  return pad(row([col(digits, 0, 'c'), sp(10), sideways(text(side, { size: 12, wt: 600, fam: 'clock', c: ca(0.75), ls: 5, sh: soft(0.35) }))], 0, 'c'), 8);
}

function sidebar(): N {
  const s = fs(), fam = F.clockFont === 'SYSTEM_SANS' ? F.fams.bebas : 'clock';
  const tint = lerp(al(C(), 1), hex(0xff4fa8f5), 0.8), big = 104 * s, small = 54 * s;
  const right = col([
    trim(text(fmt(F.now, 'EEE').toUpperCase(), { size: small, fam, lh: small * 0.95, sh: soft() }), 0.08),
    trim(text(String(F.now.getDate()), { size: small, fam, lh: small * 0.95, sh: soft() }), 0.08),
    trim(text(fmt(F.now, 'MMM').toUpperCase(), { size: small, fam, lh: small * 0.95, c: ca(0.55), sh: soft(0.3) }), 0.08),
  ]);
  const ruled = behind(pad(right, [36, 0, 0, 0]), (g, _w, h) => line(g, 18, -h * 0.06, 18, h * 1.06, ca(0.35), 2));
  return pad(row([
    col([
      trim(text(hh(), { size: big, fam, lh: big * 0.86, c: tint, sh: soft() }), 0.16),
      trim(text(mm(), { size: big, fam, lh: big * 0.86, sh: soft() }), 0.16),
    ], 0, 'c'),
    ruled,
  ], 0, 'c'), [10, 6]);
}

function diagonal(): N {
  const s = fs(), o: TO = { size: 90 * s, wt: 900, fam: 'clock', lh: 88 * s };
  const body = col([text(hh(), { ...o, sh: soft() }), pad(text(mm(), { ...o, st: 4 }), [92 * s, 0, 0, 0])]);
  const slash = behind(body, (g, w, h) => line(g, w * 0.12, h * 0.94, w * 0.9, h * 0.08, ca(0.8), 3, 'round'), true);
  const a = amTag([0, 10, 0, 0]);
  return pad(stack([slash, a && [a, 'tr'] as [N, Al]]), 8);
}

function week(): N {
  const s = fs(), ink = inkOn(C()), today = (F.now.getDay() + 6) % 7;
  return pad(col([
    row([text(hm(), { size: 78 * s, wt: 600, fam: 'clock', sh: soft() }), amTag([6, 0, 0, 14])], 0, 'b'),
    pad(row(['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((l, i) => {
      const on = i === today;
      return boxed(sized(text(l, { size: 12, wt: 700, fam: 'clock', c: on ? ink : ca(i < today ? 0.45 : 0.9) }), 28, 28), { r: 14, bg: on ? C() : al(BLACK, 0.16) });
    }), 6), [0, 4, 0, 0]),
  ], 0, 'c'), 8);
}

function hud(): N {
  const s = fs(), progress = F.now.getMinutes() / 60;
  const body = col([
    text(`LOCAL TIME  ·  ${fmt(F.now, 'EEE dd.MM').toUpperCase()}`, { size: 9, fam: MONO, c: ca(0.7), ls: 2 }),
    row([text(hm(), { size: 66 * s, wt: 500, fam: 'clock', sh: [ca(0.5), 0, 0, 18] }), amTag([6, 0, 0, 12])], 0, 'b'),
  ]);
  return pad(behind(pad(body, [22, 14, 22, 30]), (g, w, h) => {
    const l = 18, lw = 2, c = ca(0.85);
    const corner = (x: number, y: number, dx: number, dy: number) => { line(g, x, y, x + dx * l, y, c, lw, 'square'); line(g, x, y, x, y + dy * l, c, lw, 'square'); };
    corner(0, 0, 1, 1); corner(w, 0, -1, 1); corner(0, h, 1, -1); corner(w, h, -1, -1);
    const y = h - 14, x0 = 22, x1 = w - 22;
    line(g, x0, y, x1, y, ca(0.22), 3); line(g, x0, y, x0 + (x1 - x0) * progress, y, C(), 3);
    for (let i = 0; i <= 12; i++) { const x = x0 + ((x1 - x0) * i) / 12; line(g, x, y - 5, x, y - (i % 3 === 0 ? 9 : 7), ca(0.5), 1); }
  }), 6);
}

function marker(): N {
  const s = fs(), hl = lerp(al(C(), 1), hex(0xffffe04d), 0.6);
  const swipe = behind(pad(text(hm(), { size: 80 * s, wt: 900, fam: 'clock', c: hex(0xff1c1b1f) }), [18, 4]), (g, w, h) => {
    const j = 6;
    g.fillStyle = css(al(hl, 0.92)); g.beginPath();
    g.moveTo(j, j * 1.6); g.lineTo(w - j * 0.4, 0); g.lineTo(w, h - j * 1.2); g.lineTo(0, h); g.closePath(); g.fill();
  });
  return pad(col([
    rot(swipe, -3),
    pad(text((fmt(F.now, 'EEEE d MMM') + (F.is24h ? '' : ` · ${amPm()}`)).toUpperCase(), { size: 12, wt: 700, fam: 'clock', ls: 3, sh: soft(0.4) }), [0, 10, 0, 0]),
  ], 0, 'c'), 8);
}

function spelled(): N {
  const s = fs(), m = F.now.getMinutes();
  const mw = m === 0 ? "o'clock" : m < 10 ? `oh ${ONES[m]}` : m < 20 ? ONES[m] : m % 10 === 0 ? TENS[m / 10] : `${TENS[m / 10 | 0]}-${ONES[m % 10]}`;
  return pad(col([
    text(ONES[hour12()], { size: 74 * s, wt: 900, fam: 'clock', lh: 70 * s, sh: soft() }),
    text(mw, { size: 40 * s, wt: 300, fam: 'clock', lh: 42 * s, c: ca(0.85), sh: soft() }),
    pad(text(partOfDay(), { size: 14, fam: SERIF, it: true, c: ca(0.7), sh: soft(0.35) }), [0, 4, 0, 0]),
  ]), [10, 6]);
}

function dial(): N {
  const pink = hueFollow(C(), PINK)(PINK);
  return pad(canvas(170, 170, (g, w) => {
    const c = w / 2, r = w / 2;
    circle(g, c, c, r, al(BLACK, 0.3));
    circle(g, c, c, r - 0.75, ca(0.35), 1.5);
    for (let i = 0; i < 12; i++) if (i % 3) { const [x, y] = pointAt(c, c, r * 0.8, i * 30); circle(g, x, y, r * 0.03, ca(0.6)); }
    ([[12, 0], [3, 90], [6, 180], [9, 270]] as [number, number][]).forEach(([n, deg]) => {
      const [x, y] = pointAt(c, c, r * 0.74, deg);
      textAt(g, String(n), x, y, { size: r * 0.3, wt: 700, fam: 'clock' });
    });
    hand(g, c, c, hourAngle(), r * 0.42, r * 0.08, C());
    hand(g, c, c, minuteAngle(), r * 0.64, r * 0.045, pink, r * 0.1);
    circle(g, c, c, r * 0.06, pink);
  }), 6);
}

function atelier(): N {
  const ink = inkOn(C()), face = lerp(al(C(), 1), BLACK, 0.86);
  return pad(canvas(170, 170, (g, w) => {
    const c = w / 2, r = w / 2;
    circle(g, c, c + 3, r, al(BLACK, 0.22));
    circle(g, c, c, r, face);
    circle(g, c, c, r * 0.96, ca(0.5), 1);
    for (let i = 0; i < 60; i++) rotAt(g, i * 6, c, c, () => {
      const major = i % 5 === 0;
      line(g, c, c - r * 0.9, c, c - r * (major ? 0.78 : 0.86), ca(major ? 0.95 : 0.4), major ? r * 0.022 : r * 0.008);
    });
    const bw = r * 0.24, bh = r * 0.18, tx = c + r * 0.5, ty = c - bh / 2;
    g.fillStyle = css(C()); g.beginPath(); g.roundRect(tx, ty, bw, bh, r * 0.03); g.fill();
    textAt(g, String(F.now.getDate()), tx + bw / 2, ty + bh / 2, { size: r * 0.13, wt: 600, c: ink });
    hand(g, c, c, hourAngle(), r * 0.5, r * 0.035, C());
    hand(g, c, c, minuteAngle(), r * 0.76, r * 0.022, C(), r * 0.14);
    circle(g, c, c, r * 0.04, C()); circle(g, c, c, r * 0.015, face);
  }), 6);
}

function minimalDial(): N {
  return pad(canvas(160, 160, (g, w) => {
    const c = w / 2, r = w / 2;
    circle(g, c, c, r, ca(0.14));
    const [x, y] = pointAt(c, c, r * 0.84, 0); circle(g, x, y, r * 0.04, C());
    hand(g, c, c, hourAngle(), r * 0.45, r * 0.075, C());
    hand(g, c, c, minuteAngle(), r * 0.7, r * 0.075, ca(0.55));
    circle(g, c, c, r * 0.07, C());
  }), 6);
}

function roman(): N {
  const nums = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  return pad(canvas(176, 176, (g, w) => {
    const c = w / 2, r = w / 2;
    circle(g, c, c, r, al(BLACK, 0.28));
    circle(g, c, c, r * 0.97, ca(0.7), 1.5);
    circle(g, c, c, r * 0.6, ca(0.3), 0.8);
    nums.forEach((s, i) => { const [x, y] = pointAt(c, c, r * 0.78, i * 30); textAt(g, s, x, y, { size: r * 0.15, fam: SERIF }); });
    hand(g, c, c, hourAngle(), r * 0.45, r * 0.045, C());
    hand(g, c, c, minuteAngle(), r * 0.66, r * 0.025, C(), r * 0.12);
    circle(g, c, c, r * 0.045, C());
  }), 6);
}

function pearl(): N {
  const gold = lerp(al(C(), 1), hex(0xffe8c77a), 0.6);
  return pad(canvas(170, 170, (g, w) => {
    const c = w / 2, r = w / 2;
    circle(g, c, c + 4, r, al(BLACK, 0.25));
    circle(g, c, c, r, lerp(al(C(), 1), BLACK, 0.88));
    for (let i = 0; i < 12; i++) {
      const [x, y] = pointAt(c, c, r * 0.8, i * 30), pr = i % 3 === 0 ? r * 0.085 : r * 0.055;
      circle(g, x, y + pr * 0.35, pr, al(BLACK, 0.35));
      const gr = g.createRadialGradient(x - pr * 0.35, y - pr * 0.35, 0, x - pr * 0.35, y - pr * 0.35, pr * 1.4);
      gr.addColorStop(0, '#fff'); gr.addColorStop(0.5, '#F1E9E1'); gr.addColorStop(1, '#B8AEA6');
      circle(g, x, y, pr, gr);
    }
    hand(g, c, c, hourAngle(), r * 0.46, r * 0.06, gold);
    hand(g, c, c, minuteAngle(), r * 0.66, r * 0.035, gold, r * 0.1);
    const gr = g.createRadialGradient(c - r * 0.02, c - r * 0.02, 0, c - r * 0.02, c - r * 0.02, r * 0.08);
    gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#CFC6BE');
    circle(g, c, c, r * 0.07, gr);
  }), 6);
}

function swash(): N {
  const s = fs(), second = lerp(al(C(), 1), PINK, 0.65);
  return pad(col([
    text(hh(), { size: 100 * s, wt: 900, fam: 'clock', lh: 90 * s, sh: soft() }),
    pad(text(mm(), { size: 100 * s, wt: 900, fam: 'clock', lh: 90 * s, c: second, sh: soft() }), [40 * s, 0, 0, 0]),
    canvas(180 * s, 24, (g, w, h) => {
      g.strokeStyle = css(second); g.lineWidth = 4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(0, h * 0.75); g.bezierCurveTo(w * 0.3, h * 0.05, w * 0.6, h * 1.1, w, h * 0.2); g.stroke();
    }),
    amTag(),
  ]), [12, 8]);
}

function masthead(): N {
  const s = fs(), n = F.now;
  const doy = Math.floor((Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) - Date.UTC(n.getFullYear(), 0, 0)) / 86400000);
  const body = col([
    text(`NO. ${doy}  ·  ${fmt(n, 'EEEE').toUpperCase()} EDITION`, { size: 10, wt: 600, c: ca(0.8), ls: 2.5 }),
    row([
      text(hh(), { size: 136 * s, wt: 900, fam: 'clock', lh: 124 * s, sh: soft() }),
      pad(col([
        text(mm(), { size: 52 * s, wt: 700, fam: 'clock', sh: soft() }),
        text(fmt(n, 'd MMM').toUpperCase(), { size: 13, wt: 700, ls: 2 }),
        text(F.is24h ? fmt(n, 'yyyy') : amPm(), { size: 11, c: ca(0.7), ls: 2 }),
      ]), [8, 18 * s, 0, 0]),
    ]),
  ]);
  return pad(behind(pad(body, [4, 10]), (g, w, h) => {
    line(g, 0, 0, w, 0, C(), 3); line(g, 0, 4, w, 4, C(), 0.75); line(g, 0, h, w, h, C(), 1.5);
  }), 6);
}

function candy(): N {
  const hf = hueFollow(C(), hex(0xffff9ec0)), s = fs();
  const sweets = [0xffff9ec0, 0xff9ee8cb, 0xffffe27a, 0xffc6b3ff, 0xff8fd3ff].map((v) => hf(hex(v)));
  const o: TO = { size: 88 * s, wt: 900, fam: 'clock' };
  return pad(col([
    row(hm().split('').map((ch, i) => stack([
      text(ch, { ...o, c: WHITE, st: 14, sh: soft(0.35) }),
      text(ch, { ...o, c: ch === ':' ? WHITE : sweets[i % sweets.length] }),
      text(ch, { ...o, c: vgrad([[0, al(WHITE, 0.55)], [0.4, al(WHITE, 0)]]) }),
    ]))),
    amTag(),
  ], 0, 'c'), 10);
}

function dieCut(): N {
  const s = fs(), o: TO = { size: 92 * s, wt: 900, fam: 'clock', lh: 84 * s, c: BLACK };
  const card = layer(pad(col([text(hh(), o), text(mm(), o)], 0, 'c'), [22, 10]), (g, w, h) => {
    g.globalCompositeOperation = 'source-out';
    g.fillStyle = css(C()); g.beginPath(); g.roundRect(0, 0, w, h, 28); g.fill();
  });
  return pad(col([card, amTag([0, 6, 0, 0])], 0, 'c'), 8);
}

function hello(): N {
  const s = fs(), pink = hueFollow(C(), PINK)(PINK);
  return pad(col([
    text('hello,', { size: 34, wt: 700, fam: F.fams.cursive, c: lerp(al(C(), 1), pink, 0.6), sh: soft(0.3) }),
    row([text(hm(), { size: 78 * s, wt: 700, fam: 'clock', lh: 76 * s, sh: soft() }), amTag([6, 0, 0, 12])], 0, 'b'),
    text(`it's ${fmt(F.now, 'EEEE, d MMMM')}`.toLowerCase(), { size: 14, fam: 'clock', c: ca(0.8), sh: soft(0.35) }),
  ]), [10, 6]);
}

function zine(): N {
  const hf = hueFollow(C(), hex(0xffff5a5f)), s = fs(), min = F.now.getMinutes();
  const papers = [0xfff4efe4, 0xffff5a5f, 0xff1c1c1c, 0xffffd23f, 0xff7cc6fe].map((v) => hf(hex(v)));
  const faces = ['clock', SERIF, MONO, 'clock', UI], tilts = [-6, 4, -2, 7, -5];
  const chars = hm().split('').map((ch, i) => {
    if (ch === ':') return text(':', { size: 54 * s, wt: 900, sh: soft() });
    const paper = papers[(i + min) % papers.length];
    const scrap = behind(pad(boxed(text(ch, { size: 62 * s, wt: i % 2 === 0 ? 900 : 400, it: i === 3, fam: faces[i % faces.length], c: inkOn(paper) }), { bg: paper, pad: [8, 0] }), [0, 0, 2, 3]),
      (g, w, h) => { g.fillStyle = css(al(BLACK, 0.25)); g.fillRect(0, 0, w, h); });
    return off(rot(scrap, tilts[i % tilts.length]), 0, i % 2 === 0 ? -4 : 5);
  });
  const label = (fmt(F.now, 'EEE d MMM') + (F.is24h ? '' : ` ${amPm()}`)).toUpperCase();
  return pad(col([
    row(chars, 4, 'c'),
    pad(rot(boxed(text(label, { size: 11, wt: 700, fam: MONO, c: hf(hex(0xff1c1c1c)) }), { bg: hf(hex(0xfff4efe4)), pad: [6, 2] }), 2), [0, 12, 0, 0]),
  ], 0, 'c'), 12);
}

function garden(): N {
  const hf = hueFollow(C(), hex(0xffff9ec0)), s = fs(), green = hf(hex(0xff7bcb7a));
  const body = col([
    text(hm(), { size: 80 * s, wt: 700, fam: 'clock', sh: soft() }),
    off(text((fmt(F.now, 'EEEE') + (F.is24h ? '' : ` · ${amPm()}`)).toLowerCase(), { size: 14, fam: 'clock', c: ca(0.8), sh: soft(0.35) }), 0, -6),
  ], 0, 'c');
  return pad(behind(body, (g, w, h) => {
    const u = 10;
    const flower = (cx: number, cy: number, r: number, petal: Col, mid: Col) => {
      for (let i = 0; i < 5; i++) { const [x, y] = pointAt(cx, cy, r * 0.55, i * 72); circle(g, x, y, r * 0.5, petal); }
      circle(g, cx, cy, r * 0.36, mid);
    };
    const leaf = (cx: number, cy: number, len: number, deg: number) => rotAt(g, deg, cx, cy, () => {
      g.fillStyle = css(green); g.beginPath(); g.ellipse(cx, cy - len / 2, len * 0.22, len / 2, 0, 0, Math.PI * 2); g.fill();
    });
    g.strokeStyle = css(green); g.lineWidth = 2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-u, h + u * 0.6); g.quadraticCurveTo(w * 0.5, h - u * 0.4, w + u, h + u * 0.2); g.stroke();
    leaf(w * 0.18, h + u * 0.2, u * 1.6, -40); leaf(w * 0.55, h, u * 1.4, 35); leaf(w * 0.8, h + u * 0.1, u * 1.5, -30);
    flower(-u * 0.4, h - u * 0.2, u * 1.3, hf(hex(0xffff9ec0)), hf(hex(0xffffe27a)));
    flower(w + u * 0.3, h * 0.05, u * 1.1, hf(hex(0xffffe27a)), hf(hex(0xffff9e5e)));
    flower(w * 0.92, h + u * 0.1, u * 0.8, hf(hex(0xffc6b3ff)), WHITE);
    leaf(w + u * 0.3, h * 0.05 + u, u * 1.3, 150);
  }), [26, 22]);
}

function kitty(): N {
  const s = fs(), pink = hueFollow(C(), PINK)(PINK), ink = inkOn(C());
  const face = behind(boxed(text(hm(), { size: 70 * s, wt: 900, fam: 'clock', c: ink }), { r: 36, bg: C(), pad: [22, 6] }), (g, w, h) => {
    const e = h * 0.42;
    const ear = (x: number, dir: number) => {
      g.fillStyle = css(C()); g.beginPath(); g.moveTo(x, e * 0.55); g.lineTo(x + dir * e * 0.35, -e * 0.6); g.lineTo(x + dir * e * 1.05, e * 0.2); g.closePath(); g.fill();
      g.fillStyle = css(pink); g.beginPath(); g.moveTo(x + dir * e * 0.25, e * 0.25); g.lineTo(x + dir * e * 0.38, -e * 0.3); g.lineTo(x + dir * e * 0.78, e * 0.15); g.closePath(); g.fill();
    };
    ear(w * 0.12, 1); ear(w * 0.88, -1);
    const wy = h * 0.62;
    for (let k = -1; k <= 1; k++) { line(g, -4, wy, -26, wy + k * 7, C(), 2, 'round'); line(g, w + 4, wy, w + 26, wy + k * 7, C(), 2, 'round'); }
  });
  return pad(col([
    face,
    pad(text((fmt(F.now, 'EEEE') + (F.is24h ? '' : ` · ${amPm()}`)).toLowerCase() + '  =^.^=', { size: 13, fam: 'clock', c: ca(0.85), sh: soft(0.35) }), [0, 8, 0, 0]),
  ], 0, 'c'), [34, 30, 34, 8]);
}

function party(): N {
  const hf = hueFollow(C(), hex(0xffff5a8a)), s = fs();
  const colors = [0xffff5a8a, 0xffffc93c, 0xff4cd4b0, 0xff6c8cff, 0xffb66dff].map((v) => hf(hex(v)));
  const body = pad(col([
    row(hm().split('').map((ch, i) => rot(text(ch, { size: 82 * s, wt: 900, fam: 'clock', c: ch === ':' ? C() : colors[i % colors.length], sh: soft(0.45) }), i % 2 === 0 ? -5 : 5))),
    amTag(),
  ], 0, 'c'), [0, 18]);
  return pad(behind(body, (g, w, h) => {
    const rnd = kRandom(7);
    for (let i = 0; i < 30; i++) {
      const x = rnd() * w, y = i % 2 === 0 ? rnd() * h * 0.25 : h * (0.78 + rnd() * 0.22), c = colors[i % colors.length];
      if (i % 3 === 0) circle(g, x, y, 3, c);
      else { const a = rnd() * 180; rotAt(g, a, x, y, () => { g.fillStyle = css(c); g.beginPath(); g.roundRect(x - 5, y - 2, 10, 4, 2); g.fill(); }); }
    }
  }), [18, 16]);
}

function daydream(): N {
  const hf = hueFollow(C(), hex(0xffffb7d5)), s = fs();
  const body = col([
    text(hm(), { size: 84 * s, wt: 700, fam: 'clock', c: dgrad([hf(hex(0xffffb7d5)), hf(hex(0xffd7c2ff)), hf(hex(0xffa9dcff))]), sh: [al(hf(hex(0xff6b5ca5)), 0.45), 0, 3, 16] }),
    text(`daydreaming · ${fmt(F.now, 'EEEE')}`.toLowerCase(), { size: 13, it: true, fam: 'clock', c: al(WHITE, 0.85), sh: soft(0.35) }),
  ], 0, 'c');
  return pad(behind(body, (g, w, h) => {
    const cloud = (cx: number, cy: number, cw: number, a: number) => {
      const c = al(WHITE, a);
      circle(g, cx - cw * 0.28, cy + cw * 0.04, cw * 0.22, c); circle(g, cx, cy - cw * 0.08, cw * 0.3, c); circle(g, cx + cw * 0.3, cy + cw * 0.05, cw * 0.22, c);
      g.fillStyle = css(c); g.beginPath(); g.roundRect(cx - cw * 0.5, cy, cw, cw * 0.24, cw * 0.12); g.fill();
    };
    cloud(w * 0.2, h * 0.3, w * 0.42, 0.22); cloud(w * 0.8, h * 0.68, w * 0.38, 0.18);
  }), [16, 14]);
}

function heart(g: G, cx: number, cy: number, s: number, c: Col) {
  g.fillStyle = css(c); g.beginPath();
  g.moveTo(cx, cy + s * 0.42);
  g.bezierCurveTo(cx - s * 1.05, cy - s * 0.2, cx - s * 0.5, cy - s * 0.95, cx, cy - s * 0.38);
  g.bezierCurveTo(cx + s * 0.5, cy - s * 0.95, cx + s * 1.05, cy - s * 0.2, cx, cy + s * 0.42);
  g.closePath(); g.fill();
}
function loveNote(): N {
  const s = fs(), rose = hueFollow(C(), hex(0xffff6b9a))(hex(0xffff6b9a));
  const body = col([
    text(hm(), { size: 80 * s, wt: 700, it: true, fam: 'clock', sh: soft() }),
    text(`xo, ${fmt(F.now, 'EEEE')}` + (F.is24h ? '' : ` ${amPm().toLowerCase()}`), { size: 20, wt: 700, fam: F.fams.cursive, c: lerp(al(C(), 1), rose, 0.5), sh: soft(0.3) }),
  ], 0, 'c');
  return pad(behind(body, (g, w, h) => {
    heart(g, w / 2, h / 2, Math.min(w, h) * 0.55, al(rose, 0.2));
    heart(g, w * 0.02, h * 0.12, 9, rose); heart(g, w * 0.97, h * 0.82, 7, rose); heart(g, w * 0.9, h * 0.08, 5, al(rose, 0.7));
  }), [22, 14]);
}

function gilded(): N {
  const s = fs(), gold = dgrad([0xfffff1c1, 0xffd9a93b, 0xff8e6a1e, 0xfff6d77c, 0xffb8892c].map(hex));
  const inner = col([
    text(`✦  ${fmt(F.now, 'EEEE').toUpperCase()}  ✦`, { size: 10, ls: 3, fam: SERIF, c: gold }),
    text(hm(), { size: 80 * s, wt: 700, fam: 'clock', c: gold, sh: [al(BLACK, 0.5), 0, 3, 10] }),
    text((fmt(F.now, 'd MMMM') + (F.is24h ? '' : ` · ${amPm()}`)).toUpperCase(), { size: 10, ls: 3, fam: SERIF, c: gold }),
  ], 0, 'c');
  return pad(boxed(pad(boxed(inner, { border: [0.6, gold], r: 2, pad: [20, 8] }), 4), { border: [1, gold], r: 4 }), 6);
}

function playbill(): N {
  const s = fs(), n = F.now;
  const bill = (n.getHours() >= 17 ? 'TONIGHT' : 'TODAY') + ' · ' + fmt(n, 'EEE d MMM').toUpperCase() + (F.is24h ? '' : ` · ${amPm()}`);
  const inner = col([
    text('★  NOW SHOWING  ★', { size: 11, wt: 700, c: hex(0xffffc93c), ls: 3 }),
    text(hm(), { size: 84 * s, wt: 900, fam: 'clock', sh: soft() }),
    rect(120, 1, ca(0.6)),
    pad(text(bill, { size: 11, wt: 600, c: ca(0.85), ls: 2 }), [0, 6, 0, 0]),
  ], 0, 'c');
  return pad(boxed(pad(boxed(inner, { border: [0.8, ca(0.6)], r: 3, pad: [18, 10] }), 5), { bg: al(BLACK, 0.35), border: [2, C()], r: 6 }), 6);
}

function weekday(): N {
  const s = fs(), pink = hueFollow(C(), PINK)(PINK);
  return pad(col([
    text(fmt(F.now, 'EEEE'), { size: 64 * s, wt: 700, it: true, fam: 'clock', lh: 64 * s, sh: soft() }),
    row([
      rect(26, 2, lerp(al(C(), 1), pink, 0.6)), sp(10),
      text(hm(), { size: 30 * s, wt: 600, fam: 'clock', sh: soft() }),
      text((F.is24h ? '' : ` ${amPm()}`) + '  ·  ' + fmt(F.now, 'd MMMM'), { size: 15, fam: 'clock', c: ca(0.75), sh: soft(0.35) }),
    ], 0, 'c'),
  ]), [10, 6]);
}

function layerCake(): N {
  const hf = hueFollow(C(), hex(0xffffc7dc)), s = fs();
  const icing = hf(hex(0xffffc7dc)), icingInk = hf(hex(0xff7a2e4d)), ink = inkOn(C()), W = 210 * s;
  const sprinkles = [0xffff5a8a, 0xff4cd4b0, 0xffffc93c, 0xff6c8cff].map((v) => hf(hex(v)));
  const top = text(hh(), { size: 70 * s, wt: 900, fam: 'clock', c: icingInk });
  const bottom = text(mm(), { size: 70 * s, wt: 900, fam: 'clock', c: ink });
  const upper = canvas(W, top.h, (g, w, h) => {
    g.save(); g.beginPath(); g.roundRect(0, 0, w, h, [26, 26, 6, 6]); g.clip();
    g.fillStyle = css(icing); g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) {
      const px = w * (0.08 + i * 0.105), py = h * (i % 2 === 0 ? 0.12 : 0.2);
      rotAt(g, i * 47, px, py, () => { g.fillStyle = css(sprinkles[i % 4]); g.beginPath(); g.roundRect(px - 4, py - 1.2, 8, 2.4, 1.2); g.fill(); });
    }
    g.restore();
    top.d(g, (w - top.w) / 2, 0);
  });
  const lower = canvas(W, bottom.h, (g, w, h) => {
    g.save(); g.beginPath(); g.roundRect(0, 0, w, h, [6, 6, 26, 26]); g.clip();
    g.fillStyle = css(C()); g.fillRect(0, 0, w, h);
    g.fillStyle = css(icing); g.fillRect(0, 0, w, 4);
    for (const [x, len] of [[0.1, 0.5], [0.27, 0.25], [0.45, 0.6], [0.68, 0.3], [0.86, 0.5]]) {
      g.beginPath(); g.roundRect(w * x - 5, 0, 10, 18 * len + 4, 5); g.fill();
    }
    g.restore();
    bottom.d(g, (w - bottom.w) / 2, 0);
  });
  return pad(col([upper, lower, amTag([0, 6, 0, 0])], 0, 'c'), 8);
}

function sentence(): N {
  const s = fs(), h = hour12(), next = (h % 12) + 1, m = F.now.getMinutes();
  const [lead, main] = m === 0 ? ["it's exactly", `${ONES[h]} o'clock`] : m === 15 ? ["it's quarter past", ONES[h]] : m === 30 ? ["it's half past", ONES[h]]
    : m === 45 ? ["it's quarter to", ONES[next]] : m < 30 ? [`it's ${words(m)} past`, ONES[h]] : [`it's ${words(60 - m)} to`, ONES[next]];
  return pad(col([
    text(lead, { size: 28 * s, wt: 300, fam: 'clock', c: ca(0.85), sh: soft() }),
    text(`${main}.`, { size: 64 * s, wt: 900, fam: 'clock', lh: 64 * s, sh: soft() }),
    text(`${partOfDay()}, ${fmt(F.now, 'EEEE').toLowerCase()}`, { size: 14, it: true, fam: SERIF, c: ca(0.65), sh: soft(0.35) }),
  ]), [10, 6]);
}

function typed(): N {
  const s = fs(), m = F.now.getMinutes(), paper = hex(0xfff5f0e5);
  const ink = colorful(C()) ? lerp(al(C(), 1), BLACK, 0.45) : hex(0xff2b2a28);
  const line_ = (t: string, size: number, bold: boolean) => row(t.split('').map((ch, i) =>
    off(text(ch, { size, wt: bold ? 700 : 400, fam: MONO, c: al(ink, 0.7 + ((i * 37 + m) % 5) * 0.07) }), 0, (((i * 53) % 3) - 1) * 0.7)));
  const body = col([
    line_(ONES[hour12()], 36 * s, true),
    line_(m === 0 ? "o'clock" : m < 10 ? `oh ${ONES[m]}` : words(m), 28 * s, false),
    pad(rect(36, 1, al(ink, 0.5)), [0, 6]),
    line_(fmt(F.now, 'EEE d MMM').toLowerCase() + (F.is24h ? '' : ` ${amPm().toLowerCase()}`), 13, false),
  ]);
  const slip = behind(boxed(body, { bg: paper, pad: [18, 14] }), (g, w, h) => { g.fillStyle = css(al(BLACK, 0.3)); g.fillRect(3, 5, w, h); });
  return pad(rot(slip, -1.5), 8);
}

function note(): N {
  const s = fs(), n = F.now;
  const total = n.getHours() * 60 + n.getMinutes(), r = ((Math.floor((total + 2) / 5) * 5) % 1440), m = r % 60;
  const h = Math.floor(r / 60) % 12 || 12, next = (h % 12) + 1;
  const t = m === 0 ? `${ONES[h]} o'clock` : m === 15 ? `quarter past ${ONES[h]}` : m === 30 ? `half past ${ONES[h]}` : m === 45 ? `quarter to ${ONES[next]}`
    : m >= 5 && m <= 25 ? `${words(m)} past ${ONES[h]}` : `${words(60 - m)} to ${ONES[next]}`;
  return pad(rot(col([
    text(t, { size: 60 * s, wt: 600, fam: F.fams.caveat, lh: 58 * s, sh: soft() }),
    off(pad(text(fmt(n, 'EEEE'), { size: 24 * s, fam: F.fams.caveat, lh: 24 * s, c: ca(0.72), sh: soft(0.35) }), [4, 0, 0, 0]), 0, -4),
  ]), -3), [12, 22]);
}

const FACES: Record<string, () => N> = {
  DIGITAL: digital, ANALOG: analog, FLIP: flip, WORD: word, STACKED: stacked, NEON_GLOW: neon, FUZZY: fuzzy,
  MINIMAL_RING: () => pad(canvas(160, 160, (g, w) => {
    const c = w / 2, R = w / 2, n = F.now;
    const sf = n.getSeconds() / 60, mf = (n.getMinutes() + sf) / 60, hf = ((n.getHours() % 12) + mf) / 12;
    const acc = C(), isWhite = acc[0] > 250 && acc[1] > 250 && acc[2] > 250;
    for (let i = 0; i <= 2; i++) circle(g, c, c, R - i * R * 0.22, al(WHITE, 0.08), 3 / PX);
    ([[hf, R, WHITE], [mf, R - R * 0.22, isWhite ? al(WHITE, 0.7) : al(acc, 0.85)], [sf, R - R * 0.44, acc]] as [number, number, Col][]).forEach(([f, r, cl]) => {
      g.strokeStyle = css(cl); g.lineWidth = 4.5 / PX; g.lineCap = 'round';
      g.beginPath(); g.arc(c, c, r, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); g.stroke();
    });
    circle(g, c, c, 3.5 / PX, acc);
  }), [0, 6]),
  BINARY: () => pad(binary(), [0, 6]), RETRO_LCD: retroLcd, ARCHITECTURAL_DAY: architectural, BUBBLE_PUFFY: bubble,
  SERIF_DUO: serifDuo, CALLIGRAPHY_SCRIPT: calligraphy, MINUTES_SUBSCRIPT: minutesSub, DUO_WEIGHT: duoWeight, CAPSULE: capsule,
  OUTLINE: outline, AURORA_GRADIENT: aurora, TERMINAL: terminal, DAY_PROGRESS: dayProgress, ORBIT_ARCS: orbitArcs,
  EDITORIAL: editorial, GLASS: glass, COMIC: comic, STICKER: sticker, DOODLE: doodle, VOGUE: vogue, DOT_MATRIX: dotMatrix,
  TILT_DUO: tiltDuo, BAUHAUS: bauhaus, SUN_MOON: sunMoon, STATION: station, ECHO: echo, QUAD: quad, STAIRCASE: staircase,
  COLUMN: column, SIDEBAR: sidebar, DIAGONAL: diagonal, WEEK: week, HUD: hud, MARKER: marker, SPELLED: spelled, SWASH: swash,
  MASTHEAD: masthead, CANDY: candy, DIE_CUT: dieCut, HELLO: hello, ZINE: zine, GARDEN: garden, KITTY: kitty, PARTY: party,
  DAYDREAM: daydream, LOVE_NOTE: loveNote, DIAL: dial, ATELIER: atelier, MINIMAL_DIAL: minimalDial, ROMAN: roman, PEARL: pearl,
  GILDED: gilded, PLAYBILL: playbill, WEEKDAY: weekday, LAYER_CAKE: layerCake, SENTENCE: sentence, TYPED: typed, NOTE: note,
};

export const hasFace = (style: string) => style in FACES;

/** DateRow under a home clock: the date pattern in the clock font. */
export function dateRow(o: FaceOpts, pattern: string): N {
  F = o;
  let t: string;
  try { t = fmt(o.now, pattern || 'EEE, MMM d'); } catch { t = fmt(o.now, 'EEE, MMM d'); }
  return text(t, { size: 15, wt: 500, fam: 'clock', c: al(o.color, 0.85), ls: 0.5, sh: [al(BLACK, 0.8), 0, 1.5, 5] });
}

/** A face laid out at its natural size (dp). */
export function face(style: string, o: FaceOpts): N {
  F = o;
  return (FACES[style] ?? digital)();
}

/**
 * Draws [n] trimmed to what it actually paints (FitClockBox's trimInk), scaled by [k] dp→px of
 * [g]'s units: returns the ink's size in dp and a function that draws it at (x, y) with scale z.
 */
export function inked(n: N, devScale: number): { w: number; h: number; draw: (g: CanvasRenderingContext2D, x: number, y: number, z: number) => void } {
  const m = 60; // room for strokes, shadows and tilts that reach outside the layout
  const probe = (res: number) => {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil((n.w + m * 2) * res)); c.height = Math.max(1, Math.ceil((n.h + m * 2) * res));
    const g = c.getContext('2d', { willReadFrequently: true }) as G;
    g.scale(res, res);
    n.d(g, m, m);
    return c;
  };
  const lo = probe(1);
  const d = lo.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, lo.width, lo.height).data;
  let x0 = lo.width, y0 = lo.height, x1 = -1, y1 = -1;
  for (let y = 0; y < lo.height; y++) for (let x = 0; x < lo.width; x++) {
    if (d[(y * lo.width + x) * 4 + 3] > 6) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) { x0 = m; y0 = m; x1 = m + n.w; y1 = m + n.h; } else { x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 += 2; y1 += 2; }
  const w = x1 - x0, h = y1 - y0;
  return {
    w, h,
    draw(g, x, y, z) {
      const res = Math.min(8, Math.max(1, devScale * z));
      const hi = probe(res);
      g.drawImage(hi, x0 * res, y0 * res, w * res, h * res, x, y, w * z, h * z);
    },
  };
}
