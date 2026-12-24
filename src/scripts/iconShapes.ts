/**
 * Halcyon's real icon shapes (same geometry as IconPackHelper.createPathForShape in the app),
 * as SVG paths in a 1×1 box, plus a radial resampler so any two shapes can morph smoothly:
 * every shape becomes N points at the same angles around the centre, and a morph is a
 * per-point lerp. Used by the 3D phone's canvas screen and by the CSS fallback's clip-paths.
 */

export interface IconShapeDef {
  id: string;
  label: string;
  path: string;
}

const f = (n: number) => +n.toFixed(4);

function roundRect(r: number): string {
  const a = f(r);
  const b = f(1 - r);
  return `M${a} 0H${b}A${a} ${a} 0 0 1 1 ${a}V${b}A${a} ${a} 0 0 1 ${b} 1H${a}A${a} ${a} 0 0 1 0 ${b}V${a}A${a} ${a} 0 0 1 ${a} 0Z`;
}

function regular(sides: number, startDeg: number, r = 0.48): string {
  let d = '';
  for (let i = 0; i < sides; i++) {
    const a = ((startDeg + (i * 360) / sides) * Math.PI) / 180;
    d += `${i === 0 ? 'M' : 'L'}${f(0.5 + r * Math.cos(a))} ${f(0.5 + r * Math.sin(a))}`;
  }
  return d + 'Z';
}

/** Eight rounded petals: r(θ) swells to the tip of each petal and pinches gently between them. */
function flower(): string {
  const n = 160;
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    const r = 0.37 + 0.11 * Math.pow(Math.abs(Math.cos(4 * a)), 0.7);
    d += `${i === 0 ? 'M' : 'L'}${f(0.5 + r * Math.cos(a))} ${f(0.5 + r * Math.sin(a))}`;
  }
  return d + 'Z';
}

function stamp(): string {
  const outer = 0.48;
  const inner = outer * 0.88;
  const n = 24;
  let d = '';
  for (let i = 0; i < n; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i * Math.PI * 2) / n;
    d += `${i === 0 ? 'M' : 'L'}${f(0.5 + r * Math.cos(a))} ${f(0.5 + r * Math.sin(a))}`;
  }
  return d + 'Z';
}

export const ICON_SHAPES: IconShapeDef[] = [
  { id: 'squircle', label: 'Squircle', path: roundRect(0.26) },
  { id: 'circle', label: 'Circle', path: 'M0.99 0.5A0.49 0.49 0 1 1 0.01 0.5A0.49 0.49 0 1 1 0.99 0.5Z' },
  { id: 'teardrop', label: 'Teardrop', path: 'M0.5 0C0.88 0 1 0.2 1 0.5C1 0.8 0.88 1 0.5 1C0.12 1 0 0.8 0 0.5C0 0.2 0.12 0 0.5 0Z' },
  { id: 'pebble', label: 'Pebble', path: 'M0.35 0C0.85 0 1 0.15 1 0.65C1 0.95 0.8 1 0.45 1C0.1 1 0 0.85 0 0.45C0 0.1 0.1 0 0.35 0Z' },
  { id: 'hexagon', label: 'Hexagon', path: regular(6, 30) },
  { id: 'octagon', label: 'Octagon', path: regular(8, 22.5) },
  { id: 'flower', label: 'Flower', path: flower() },
  { id: 'diamond', label: 'Diamond', path: 'M0.5 0.02L0.98 0.5L0.5 0.98L0.02 0.5Z' },
  { id: 'shield', label: 'Shield', path: 'M0.1 0.1L0.9 0.1L0.9 0.55C0.9 0.8 0.5 0.96 0.5 0.96C0.5 0.96 0.1 0.8 0.1 0.55Z' },
  { id: 'heart', label: 'Heart', path: 'M0.5 0.28C0.45 0.1 0.02 0.1 0.02 0.42C0.02 0.62 0.3 0.78 0.5 0.94C0.7 0.78 0.98 0.62 0.98 0.42C0.98 0.1 0.55 0.1 0.5 0.28Z' },
  { id: 'stamp', label: 'Stamp', path: stamp() },
  { id: 'square', label: 'Square', path: roundRect(0.18) },
];

export const SHAPE_INDEX: Record<string, number> = Object.fromEntries(ICON_SHAPES.map((s, i) => [s.id, i]));

/** Points per shape. Enough for smooth curves; cheap enough for 144 tiles a frame. */
export const SHAPE_POINTS = 96;

const cache = new Map<string, Float32Array>();

/** Radially resampled outline: SHAPE_POINTS (x, y) pairs in 0..1, starting at 12 o'clock, clockwise. */
export function shapePoints(id: string): Float32Array {
  const hit = cache.get(id);
  if (hit) return hit;
  const def = ICON_SHAPES[SHAPE_INDEX[id] ?? 0];

  let dense: number[] = [];
  let M: number;
  if (/^[MLZ0-9.\s-]+$/.test(def.path)) {
    // Straight-line outline (polygons, the flower): its corners are the outline, no SVG measuring
    const nums = def.path.match(/-?\d*\.?\d+/g)!.map(Number);
    for (let i = 0; i + 1 < nums.length; i += 2) dense.push(nums[i], nums[i + 1]);
    dense.push(nums[0], nums[1]); // close
    M = dense.length / 2 - 1;
  } else {
    // Curves: sample along the path (getPointAtLength is slow, so only for the few curved shapes)
    const svgNs = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNs, 'svg');
    const pathEl = document.createElementNS(svgNs, 'path');
    pathEl.setAttribute('d', def.path);
    svg.appendChild(pathEl);
    svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    document.body.appendChild(svg);
    const len = pathEl.getTotalLength();
    M = 240;
    for (let i = 0; i <= M; i++) {
      const p = pathEl.getPointAtLength((i / M) * len);
      dense.push(p.x, p.y);
    }
    svg.remove();
  }

  const out = new Float32Array(SHAPE_POINTS * 2);
  for (let k = 0; k < SHAPE_POINTS; k++) {
    const ang = -Math.PI / 2 + (k / SHAPE_POINTS) * Math.PI * 2;
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    let best = 0;
    for (let i = 0; i < M; i++) {
      const ax = dense[i * 2] - 0.5;
      const ay = dense[i * 2 + 1] - 0.5;
      const bx = dense[i * 2 + 2] - 0.5;
      const by = dense[i * 2 + 3] - 0.5;
      // Ray (0,0)+s*(dx,dy) vs segment a + u*(b-a)
      const ex = bx - ax;
      const ey = by - ay;
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-9) continue;
      const s = (ax * ey - ay * ex) / den;
      const u = (ax * dy - ay * dx) / den;
      if (s > 0 && u >= 0 && u <= 1 && s > best) best = s;
    }
    out[k * 2] = 0.5 + dx * best;
    out[k * 2 + 1] = 0.5 + dy * best;
  }
  cache.set(id, out);
  return out;
}

/** Lerp two outlines into `into` (t may overshoot slightly for a springy settle). */
export function lerpShape(a: Float32Array, b: Float32Array, t: number, into: Float32Array): Float32Array {
  for (let i = 0; i < into.length; i++) into[i] = a[i] + (b[i] - a[i]) * t;
  return into;
}

/** Trace an outline onto a canvas at (x, y) with size s. */
export function traceShapePoints(ctx: CanvasRenderingContext2D, pts: Float32Array, x: number, y: number, s: number): void {
  ctx.beginPath();
  ctx.moveTo(x + pts[0] * s, y + pts[1] * s);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(x + pts[i] * s, y + pts[i + 1] * s);
  ctx.closePath();
}

/** CSS clip-path with the same point count for every shape, so CSS can transition between them. */
export function shapeClipPath(id: string): string {
  const pts = shapePoints(id);
  const parts: string[] = [];
  for (let i = 0; i < pts.length; i += 2) {
    parts.push(`${(pts[i] * 100).toFixed(2)}% ${(pts[i + 1] * 100).toFixed(2)}%`);
  }
  return `polygon(${parts.join(',')})`;
}
