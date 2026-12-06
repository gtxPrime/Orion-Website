/**
 * Extracts crisp foreground subject WebP mattes (with alpha) from the bundled curated setup
 * wallpapers using sharp raw RGBA flood-fill + Sobel edge barrier + connected component cleanup
 * + soft alpha feathering.
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const rootDir = process.cwd();
const outDir = path.join(rootDir, 'public', 'wallpapers');
fs.mkdirSync(outDir, { recursive: true });

const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
const colorDist = (r1, g1, b1, r2, g2, b2) => Math.hypot(r1 - r2, g1 - g2, b1 - b2);

/** Keep only foreground connected components anchored near the bottom half (removes floating sky specks). */
function keepBottomAnchoredComponents(fgMask, W, H, minAnchorYNorm = 0.75) {
  const visited = new Uint8Array(W * H);
  const kept = new Uint8Array(W * H);
  const q = new Int32Array(W * H);
  const anchorMinY = Math.floor(H * minAnchorYNorm);

  for (let y = anchorMinY; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const start = y * W + x;
      if (!fgMask[start] || visited[start]) continue;
      let head = 0;
      let tail = 0;
      visited[start] = 1;
      kept[start] = 1;
      q[tail++] = start;
      while (head < tail) {
        const idx = q[head++];
        const cx = idx % W;
        const cy = (idx - cx) / W;
        const nbrs = [
          cx > 0 ? idx - 1 : -1,
          cx + 1 < W ? idx + 1 : -1,
          cy > 0 ? idx - W : -1,
          cy + 1 < H ? idx + W : -1,
        ];
        for (const n of nbrs) {
          if (n >= 0 && fgMask[n] && !visited[n]) {
            visited[n] = 1;
            kept[n] = 1;
            q[tail++] = n;
          }
        }
      }
    }
  }
  return kept;
}

/** 3x3 morphological dilate or erode on binary mask. */
function morph(mask, W, H, erode = false) {
  const out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let ok = erode ? 1 : 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = Math.min(H - 1, Math.max(0, y + dy));
        for (let dx = -1; dx <= 1; dx++) {
          const xx = Math.min(W - 1, Math.max(0, x + dx));
          const v = mask[yy * W + xx];
          if (erode && !v) { ok = 0; break; }
          if (!erode && v) { ok = 1; break; }
        }
        if ((erode && !ok) || (!erode && ok)) break;
      }
      out[y * W + x] = ok;
    }
  }
  return out;
}

/** Smooth 3x3 separable feather on binary alpha mask. */
function featherAlpha(alpha, W, H, passes = 2) {
  let cur = Float32Array.from(alpha);
  let nxt = new Float32Array(alpha.length);
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let sum = 0;
        let cnt = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= H) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx;
            if (xx < 0 || xx >= W) continue;
            const wt = dx === 0 && dy === 0 ? 4 : dx === 0 || dy === 0 ? 2 : 1;
            sum += cur[yy * W + xx] * wt;
            cnt += wt;
          }
        }
        nxt[y * W + x] = sum / cnt;
      }
    }
    const tmp = cur;
    cur = nxt;
    nxt = tmp;
  }
  const out = new Uint8ClampedArray(alpha.length);
  for (let i = 0; i < alpha.length; i++) {
    out[i] = alpha[i] === 0 && cur[i] < 16 ? 0 : Math.min(255, Math.max(0, Math.round(cur[i])));
  }
  return out;
}

/** Fill enclosed interior pinholes (e.g. Spider-Man eyes, highlight shirts) while preserving explicit holes. */
function fillEnclosedHoles(isBg, W, H, extraSkySeeds = []) {
  const outer = new Uint8Array(W * H);
  const q = new Int32Array(W * H);
  let head = 0;
  let tail = 0;
  const push = (idx) => {
    if (idx >= 0 && idx < W * H && isBg[idx] && !outer[idx]) {
      outer[idx] = 1;
      q[tail++] = idx;
    }
  };
  for (let x = 0; x < W; x++) push(x);
  for (let y = 0; y < Math.floor(H * 0.72); y++) {
    push(y * W);
    push(y * W + (W - 1));
  }
  for (const [sxNorm, syNorm] of extraSkySeeds) {
    push(Math.floor(syNorm * H) * W + Math.floor(sxNorm * W));
  }
  while (head < tail) {
    const idx = q[head++];
    const x = idx % W;
    const y = (idx - x) / W;
    if (x > 0) push(idx - 1);
    if (x + 1 < W) push(idx + 1);
    if (y > 0) push(idx - W);
    if (y + 1 < H) push(idx + W);
  }
  return outer;
}

function buildSobel(rgb, W, H, ch) {
  const g = new Float32Array(W * H);
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const idx = (yy, xx) => (yy * W + xx) * ch;
      const l = (yy, xx) => {
        const k = idx(yy, xx);
        return lum(rgb[k], rgb[k + 1], rgb[k + 2]);
      };
      const gx = -l(y - 1, x - 1) + l(y - 1, x + 1) - 2 * l(y, x - 1) + 2 * l(y, x + 1) - l(y + 1, x - 1) + l(y + 1, x + 1);
      const gy = -l(y - 1, x - 1) - 2 * l(y - 1, x) - l(y - 1, x + 1) + l(y + 1, x - 1) + 2 * l(y + 1, x) + l(y + 1, x + 1);
      g[y * W + x] = Math.hypot(gx, gy) * 0.25;
    }
  }
  return g;
}

async function extractCutout(srcPath, dstName, classifier, opts = {}) {
  const { data: rgb, info } = await sharp(srcPath)
    .resize({ width: 720 })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const W = info.width;
  const H = info.height;
  const sobel = buildSobel(rgb, W, H, 4);

  const isBg = classifier(rgb, sobel, W, H);
  const outerBg = fillEnclosedHoles(isBg, W, H, opts.extraSkySeeds || []);

  let fg = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) fg[i] = outerBg[i] ? 0 : 1;

  if (opts.anchorCleanup !== false) {
    // Open once lightly then close so hairline detached clouds/buildings disappear before bottom anchor
    fg = keepBottomAnchoredComponents(fg, W, H, opts.minAnchorYNorm ?? 0.72);
  }
  if (opts.morphClose) {
    fg = morph(morph(fg, W, H, false), W, H, true);
  }

  const rawAlpha = new Uint8ClampedArray(W * H);
  for (let i = 0; i < W * H; i++) rawAlpha[i] = fg[i] ? 255 : 0;
  const smoothAlpha = featherAlpha(rawAlpha, W, H, 2);

  const outBuf = Buffer.from(rgb);
  let markTopPx = H;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const a = smoothAlpha[i];
      outBuf[i * 4 + 3] = a;
      if (a > 128 && y < markTopPx) markTopPx = y;
    }
  }

  const outPath = path.join(outDir, dstName);
  await sharp(outBuf, { raw: { width: W, height: H, channels: 4 } })
    .webp({ quality: 86, alphaQuality: 92, effort: 6 })
    .toFile(outPath);

  console.log(`[cutout] ${dstName}: ${W}x${H}, markTop=${(markTopPx / H).toFixed(3)} (${fs.statSync(outPath).size} bytes)`);
  return { file: dstName, width: W, height: H, markTopRatio: +(markTopPx / H).toFixed(3) };
}

function batmanClassifier(rgb, sobel, W, H) {
  const isBg = new Uint8Array(W * H);
  const q = new Int32Array(W * H);
  let head = 0;
  let tail = 0;
  const tryPush = (x, y) => {
    const i = y * W + x;
    if (isBg[i]) return;
    const k = i * 4;
    const r = rgb[k], g = rgb[k + 1], b = rgb[k + 2];
    const L = lum(r, g, b);
    const yNorm = y / H;
    const skyCutoff = yNorm < 0.56 ? 56 : yNorm < 0.72 ? 48 : 42;
    const isWarmSky = r > 98 && r - b > 44 && L > skyCutoff;
    if (isWarmSky && (L > 72 || sobel[i] < 24)) {
      isBg[i] = 1;
      q[tail++] = i;
    }
  };
  for (let x = 0; x < W; x++) tryPush(x, 0);
  for (let y = 0; y < Math.floor(H * 0.75); y++) tryPush(0, y);
  for (let y = 0; y < Math.floor(H * 0.45); y++) tryPush(W - 1, y);

  while (head < tail) {
    const idx = q[head++];
    const x = idx % W;
    const y = (idx - x) / W;
    if (x > 0) tryPush(x - 1, y);
    if (x + 1 < W) tryPush(x + 1, y);
    if (y > 0) tryPush(x, y - 1);
    if (y + 1 < H) tryPush(x, y + 1);
  }
  return isBg;
}

function milesClassifier(rgb, sobel, W, H) {
  const isBg = new Uint8Array(W * H);
  const q = new Int32Array(W * H);
  let head = 0;
  let tail = 0;

  // Cobalt sky has B > G + 26 and B > R + 52 with smooth gradient; jacket is teal-cyan (G close to B) with black outline!
  const tryPush = (x, y, pr, pg, pb) => {
    const i = y * W + x;
    if (isBg[i]) return;
    const k = i * 4;
    const r = rgb[k], g = rgb[k + 1], b = rgb[k + 2];
    const L = lum(r, g, b);
    const yNorm = y / H;
    const xNorm = x / W;

    const isCobaltSky = b > r + 38 && b > g + 20 && L > 76 && !(xNorm > 0.30 && xNorm < 0.74 && yNorm > 0.27 && yNorm < 0.49 && sobel[i] > 10);
    const isPocketMist = xNorm > 0.22 && xNorm < 0.65 && yNorm > 0.54 && yNorm < 0.78 && b > r + 18 && b >= g + 6 && L > 88;
    const isHazyCity = L > 112 && b >= r - 2 && (xNorm < 0.25 || xNorm > 0.77 || yNorm < 0.18);
    const dist = colorDist(r, g, b, pr, pg, pb);
    if ((isCobaltSky || isPocketMist || isHazyCity) && dist < 54 && (sobel[i] < 15 || yNorm < 0.175)) {
      isBg[i] = 1;
      q[tail++] = i;
    }
  };

  for (let x = 0; x < W; x++) {
    const k = x * 4;
    tryPush(x, 0, rgb[k], rgb[k + 1], rgb[k + 2]);
  }
  for (let y = 0; y < Math.floor(H * 0.78); y++) {
    const kL = (y * W) * 4;
    tryPush(0, y, rgb[kL], rgb[kL + 1], rgb[kL + 2]);
    const kR = (y * W + W - 1) * 4;
    tryPush(W - 1, y, rgb[kR], rgb[kR + 1], rgb[kR + 2]);
  }
  // Seed sky pockets between Miles's legs, between leg & web, and under hip web
  for (const [sx, sy] of [[0.47, 0.65], [0.58, 0.62], [0.27, 0.50], [0.35, 0.36], [0.68, 0.35]]) {
    const ix = Math.floor(sx * W);
    const iy = Math.floor(sy * H);
    const k = (iy * W + ix) * 4;
    tryPush(ix, iy, rgb[k], rgb[k + 1], rgb[k + 2]);
  }

  while (head < tail) {
    const idx = q[head++];
    const x = idx % W;
    const y = (idx - x) / W;
    const k = idx * 4;
    const pr = rgb[k], pg = rgb[k + 1], pb = rgb[k + 2];
    if (x > 0) tryPush(x - 1, y, pr, pg, pb);
    if (x + 1 < W) tryPush(x + 1, y, pr, pg, pb);
    if (y > 0) tryPush(x, y - 1, pr, pg, pb);
    if (y + 1 < H) tryPush(x, y + 1, pr, pg, pb);
  }
  return isBg;
}

function viceClassifier(rgb, sobel, W, H) {
  const isBg = new Uint8Array(W * H);
  const q = new Int32Array(W * H);
  let head = 0;
  let tail = 0;

  // Smooth continuous sunset cloud flood without horizontal seam lines: stop strictly on figure edges & dark contours.
  const tryPush = (x, y, pr, pg, pb) => {
    const i = y * W + x;
    if (isBg[i]) return;
    const yNorm = y / H;
    if (yNorm > 0.65) return;
    const k = i * 4;
    const r = rgb[k], g = rgb[k + 1], b = rgb[k + 2];
    const L = lum(r, g, b);
    const dist = colorDist(r, g, b, pr, pg, pb);

    const isHotPinkShirt = r > 175 && b > 95 && g < 120;
    const isDarkChar = L < 82 || sobel[i] >= 16;
    const isSunsetCloud = !isHotPinkShirt && !isDarkChar && r > 105 && L > 78 && dist < 48;
    if (yNorm < 0.275 || (yNorm < 0.32 && x / W > 0.62) || (yNorm < 0.315 && x / W < 0.35) || isSunsetCloud) {
      isBg[i] = 1;
      q[tail++] = i;
    }
  };

  for (let x = 0; x < W; x++) {
    const k = x * 4;
    tryPush(x, 0, rgb[k], rgb[k + 1], rgb[k + 2]);
  }
  for (let y = 0; y < Math.floor(H * 0.56); y++) {
    const kL = (y * W) * 4;
    tryPush(0, y, rgb[kL], rgb[kL + 1], rgb[kL + 2]);
    const kR = (y * W + W - 1) * 4;
    tryPush(W - 1, y, rgb[kR], rgb[kR + 1], rgb[kR + 2]);
  }

  while (head < tail) {
    const idx = q[head++];
    const x = idx % W;
    const y = (idx - x) / W;
    const k = idx * 4;
    const pr = rgb[k], pg = rgb[k + 1], pb = rgb[k + 2];
    if (x > 0) tryPush(x - 1, y, pr, pg, pb);
    if (x + 1 < W) tryPush(x + 1, y, pr, pg, pb);
    if (y > 0) tryPush(x, y - 1, pr, pg, pb);
    if (y + 1 < H) tryPush(x, y + 1, pr, pg, pb);
  }
  return isBg;
}

const findSrc = (slug) => {
  const map = {
    'the-batman': 'batman-bg.webp',
    'miles-morales-depth': 'miles-bg.webp',
    'vice-city-depth': 'vice-bg.webp',
  };
  return path.join(outDir, map[slug] || `${slug}.webp`);
};

const meta = {};
meta.batman = await extractCutout(findSrc('the-batman'), 'batman-subject.webp', batmanClassifier, {
  minAnchorYNorm: 0.85,
  morphClose: false,
});
meta.miles = await extractCutout(findSrc('miles-morales-depth'), 'miles-subject.webp', milesClassifier, {
  extraSkySeeds: [[0.47, 0.65], [0.58, 0.62], [0.27, 0.50], [0.35, 0.36], [0.68, 0.35]],
  minAnchorYNorm: 0.88,
  morphClose: true,
});
meta.vice = await extractCutout(findSrc('vice-city-depth'), 'vice-subject.webp', viceClassifier, {
  minAnchorYNorm: 0.72,
  morphClose: true,
});
fs.writeFileSync(path.join(outDir, 'cutouts-meta.json'), JSON.stringify(meta, null, 2));
console.log('[cutout] Wrote cutouts-meta.json cleanly.');
