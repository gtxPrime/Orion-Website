/**
 * Halcyon Scribe Gesture Recognizer (~2KB gzipped)
 * Adapted from the $1 Unistroke Recognizer (Wobbrock, Wilson, Li)
 * Bounded rotation search preserves orientation for letter/symbol gestures.
 */

export interface Point {
  x: number;
  y: number;
}

export type GestureId = 'y' | 's' | 'circle' | 'triangle' | 'zigzag' | 'check' | 'star';

export interface GestureResult {
  id: GestureId;
  app: string;
  action: string;
  glyph: string;
  iconKey: string;
  videoSrc: string;
  score: number;
  center: Point;
}

interface Template {
  id: GestureId;
  points: Point[];
}

const NUM_POINTS = 48;
const SQUARE_SIZE = 200;
const ANGLE_RANGE = (38 * Math.PI) / 180;
const ANGLE_PRECISION = (2 * Math.PI) / 180;
const PHI = 0.5 * (-1 + Math.sqrt(5));

export const GESTURE_META: Record<
  GestureId,
  { app: string; action: string; glyph: string; iconKey: string; videoSrc: string; label: string }
> = {
  y: { app: 'YouTube', action: 'Scribe · "Y" matched', glyph: 'Y', iconKey: 'youtube', videoSrc: '/video/scribe-hero.mp4', label: 'Draw Y' },
  s: { app: 'Spotify', action: 'Scribe · "S" matched', glyph: 'S', iconKey: 'spotify', videoSrc: '/video/scribe-spotify.mp4', label: 'Draw S' },
  circle: { app: 'Camera', action: 'Scribe · Circle matched', glyph: 'O', iconKey: 'camera', videoSrc: '/video/scribe-camera.mp4', label: 'Draw ○' },
  triangle: { app: 'Maps', action: 'Scribe · Triangle matched', glyph: '△', iconKey: 'maps', videoSrc: '/video/scribe-maps.mp4', label: 'Draw △' },
  zigzag: { app: 'Flashlight', action: 'Scribe · Zigzag matched', glyph: 'Z', iconKey: 'flashlight', videoSrc: '/video/scribe-flashlight.mp4', label: 'Draw Z' },
  check: { app: 'Reminders', action: 'Scribe · Check matched', glyph: '✓', iconKey: 'reminders', videoSrc: '/video/scribe-reminders.mp4', label: 'Draw ✓' },
  star: { app: 'Flip Clock', action: 'Scribe · Star matched', glyph: '★', iconKey: 'star', videoSrc: '/video/scribe-clock.mp4', label: 'Draw ★' },
};

/**Normalized 0..1 reference strokes (also used by ghost hand & keyboard triggers) */
export const DEMO_STROKES: Record<GestureId, Point[]> = {
  y: [
    { x: 0.24, y: 0.16 }, { x: 0.36, y: 0.34 }, { x: 0.50, y: 0.50 },
    { x: 0.64, y: 0.34 }, { x: 0.76, y: 0.16 }, { x: 0.64, y: 0.34 },
    { x: 0.50, y: 0.50 }, { x: 0.49, y: 0.70 }, { x: 0.48, y: 0.88 },
  ],
  s: [
    { x: 0.74, y: 0.20 }, { x: 0.54, y: 0.14 }, { x: 0.32, y: 0.20 },
    { x: 0.26, y: 0.35 }, { x: 0.44, y: 0.48 }, { x: 0.66, y: 0.58 },
    { x: 0.74, y: 0.74 }, { x: 0.56, y: 0.86 }, { x: 0.30, y: 0.82 },
  ],
  circle: Array.from({ length: 17 }, (_, i) => {
    const a = -Math.PI / 2 + (i / 16) * Math.PI * 2;
    return { x: 0.5 + 0.32 * Math.cos(a), y: 0.5 + 0.32 * Math.sin(a) };
  }),
  triangle: [
    { x: 0.50, y: 0.16 }, { x: 0.82, y: 0.80 }, { x: 0.18, y: 0.80 }, { x: 0.50, y: 0.16 },
  ],
  zigzag: [
    { x: 0.20, y: 0.24 }, { x: 0.76, y: 0.24 }, { x: 0.24, y: 0.62 }, { x: 0.80, y: 0.78 },
  ],
  check: [
    { x: 0.18, y: 0.54 }, { x: 0.40, y: 0.78 }, { x: 0.84, y: 0.24 },
  ],
  star: [
    { x: 0.50, y: 0.12 }, { x: 0.61, y: 0.40 }, { x: 0.88, y: 0.42 },
    { x: 0.66, y: 0.60 }, { x: 0.74, y: 0.88 }, { x: 0.50, y: 0.71 },
    { x: 0.26, y: 0.88 }, { x: 0.34, y: 0.60 }, { x: 0.12, y: 0.42 },
    { x: 0.39, y: 0.40 }, { x: 0.50, y: 0.12 },
  ],
};

function dist(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function pathLength(pts: Point[]): number {
  let d = 0;
  for (let i = 1; i < pts.length; i++) d += dist(pts[i - 1], pts[i]);
  return d;
}

function centroid(pts: Point[]): Point {
  let x = 0;
  let y = 0;
  for (const p of pts) {
    x += p.x;
    y += p.y;
  }
  return { x: x / pts.length, y: y / pts.length };
}

function resample(input: Point[], n: number): Point[] {
  const pts = input.map((p) => ({ ...p }));
  const step = pathLength(pts) / (n - 1);
  if (step === 0) return Array.from({ length: n }, () => ({ ...pts[0] }));
  let D = 0;
  const out: Point[] = [{ ...pts[0] }];
  for (let i = 1; i < pts.length; i++) {
    const d = dist(pts[i - 1], pts[i]);
    if (D + d >= step) {
      const qx = pts[i - 1].x + ((step - D) / d) * (pts[i].x - pts[i - 1].x);
      const qy = pts[i - 1].y + ((step - D) / d) * (pts[i].y - pts[i - 1].y);
      const q = { x: qx, y: qy };
      out.push(q);
      pts.splice(i, 0, q);
      D = 0;
    } else {
      D += d;
    }
  }
  while (out.length < n) out.push({ ...pts[pts.length - 1] });
  return out;
}

function rotateBy(pts: Point[], angle: number): Point[] {
  const c = centroid(pts);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return pts.map((p) => ({
    x: (p.x - c.x) * cos - (p.y - c.y) * sin + c.x,
    y: (p.x - c.x) * sin + (p.y - c.y) * cos + c.y,
  }));
}

function scaleToSquare(pts: Point[], size: number): Point[] {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const w = Math.max(maxX - minX, 1e-4);
  const h = Math.max(maxY - minY, 1e-4);
  return pts.map((p) => ({
    x: ((p.x - minX) / w) * size,
    y: ((p.y - minY) / h) * size,
  }));
}

function translateToOrigin(pts: Point[]): Point[] {
  const c = centroid(pts);
  return pts.map((p) => ({ x: p.x - c.x, y: p.y - c.y }));
}

function normalize(pts: Point[]): Point[] {
  return translateToOrigin(scaleToSquare(resample(pts, NUM_POINTS), SQUARE_SIZE));
}

function pathDistance(a: Point[], b: Point[]): number {
  let d = 0;
  for (let i = 0; i < a.length; i++) d += dist(a[i], b[i]);
  return d / a.length;
}

function distanceAtBestAngle(pts: Point[], tmpl: Point[]): number {
  let a = -ANGLE_RANGE;
  let b = ANGLE_RANGE;
  let x1 = PHI * a + (1 - PHI) * b;
  let f1 = pathDistance(rotateBy(pts, x1), tmpl);
  let x2 = (1 - PHI) * a + PHI * b;
  let f2 = pathDistance(rotateBy(pts, x2), tmpl);
  while (Math.abs(b - a) > ANGLE_PRECISION) {
    if (f1 < f2) {
      b = x2;
      x2 = x1;
      f2 = f1;
      x1 = PHI * a + (1 - PHI) * b;
      f1 = pathDistance(rotateBy(pts, x1), tmpl);
    } else {
      a = x1;
      x1 = x2;
      f1 = f2;
      x2 = (1 - PHI) * a + PHI * b;
      f2 = pathDistance(rotateBy(pts, x2), tmpl);
    }
  }
  return Math.min(f1, f2);
}

const TEMPLATES: Template[] = [
  { id: 'y', points: normalize(DEMO_STROKES.y) },
  // Alternate Y stroke: left -> down -> back up -> right
  {
    id: 'y',
    points: normalize([
      { x: 0.24, y: 0.16 }, { x: 0.50, y: 0.50 }, { x: 0.49, y: 0.88 },
      { x: 0.50, y: 0.50 }, { x: 0.76, y: 0.16 },
    ]),
  },
  // Swooping single-stroke Y
  {
    id: 'y',
    points: normalize([
      { x: 0.25, y: 0.18 }, { x: 0.45, y: 0.46 }, { x: 0.52, y: 0.46 },
      { x: 0.74, y: 0.18 }, { x: 0.55, y: 0.52 }, { x: 0.42, y: 0.86 },
    ]),
  },
  { id: 's', points: normalize(DEMO_STROKES.s) },
  { id: 'circle', points: normalize(DEMO_STROKES.circle) },
  { id: 'circle', points: normalize([...DEMO_STROKES.circle].reverse()) },
  { id: 'triangle', points: normalize(DEMO_STROKES.triangle) },
  { id: 'triangle', points: normalize([...DEMO_STROKES.triangle].reverse()) },
  { id: 'zigzag', points: normalize(DEMO_STROKES.zigzag) },
  { id: 'check', points: normalize(DEMO_STROKES.check) },
  { id: 'star', points: normalize(DEMO_STROKES.star) },
  { id: 'star', points: normalize([...DEMO_STROKES.star].reverse()) },
];

export function recognizeGesture(rawPoints: Point[]): GestureResult | null {
  if (rawPoints.length < 3 || pathLength(rawPoints) < 52) return null;

  // Reject nearly flat horizontal/vertical single lines
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of rawPoints) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const spanW = maxX - minX;
  const spanH = maxY - minY;
  if (Math.max(spanW, spanH) < 36 || Math.min(spanW, spanH) < 12) return null;

  const candidate = normalize(rawPoints);
  const halfDiag = 0.5 * Math.hypot(SQUARE_SIZE, SQUARE_SIZE);

  let bestDist = Infinity;
  let bestId: GestureId | null = null;

  for (const tmpl of TEMPLATES) {
    const d = distanceAtBestAngle(candidate, tmpl.points);
    if (d < bestDist) {
      bestDist = d;
      bestId = tmpl.id;
    }
  }

  const score = 1 - bestDist / halfDiag;
  if (!bestId || score < 0.68) return null;

  const meta = GESTURE_META[bestId];
  return {
    id: bestId,
    app: meta.app,
    action: meta.action,
    glyph: meta.glyph,
    iconKey: meta.iconKey,
    videoSrc: meta.videoSrc,
    score,
    center: centroid(rawPoints),
  };
}
