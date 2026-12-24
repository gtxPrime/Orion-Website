/**
 * Halcyon "Noir" wallpaper: black and white, drawn as vector art from the real Halcyon mark (a silver
 * monolith under a single spotlight, on a glossy black floor).
 * A plain phone wallpaper (1440×3200): open sky above the mark leaves room for Halcyon's
 * Immersive clock in "Fit around", and the mark stands tall enough for "Behind" (layered).
 *
 * Run: node scripts/make-wallpaper.mjs [output folder]   (default: ./wallpapers)
 *      node scripts/make-wallpaper.mjs --web            also writes the site's clock-studio layers
 *        (public/wallpapers/orion-noir-bg.webp, -subject.webp with alpha, .json layout)
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const W = 1080;
const H = 2400;
const args = process.argv.slice(2);
const WEB = args.includes('--web');
const OUT = path.resolve(args.find((a) => !a.startsWith('--')) ?? 'wallpapers');
fs.mkdirSync(OUT, { recursive: true });

// ── Halcyon mark geometry (OrionMark.astro: ring 12..88, inner 30..70, slashed by two clip polygons) ──
const MARK = { x0: 12, x1: 88 };
const MARK_W = 700; // px on the wallpaper
const k = MARK_W / (MARK.x1 - MARK.x0);
const markLeft = W / 2 - MARK_W / 2;
const markTop = 1180;
const horizon = markTop + MARK_W + 34; // floor line just under the extrusion

const tx = (u) => +(markLeft + (u - MARK.x0) * k).toFixed(2);
const ty = (u) => +(markTop + (u - MARK.x0) * k).toFixed(2);

function rr(x0, y0, x1, y1, r) {
  const X0 = tx(x0), Y0 = ty(y0), X1 = tx(x1), Y1 = ty(y1), R = +(r * k).toFixed(2);
  return `M${X0 + R} ${Y0}H${X1 - R}A${R} ${R} 0 0 1 ${X1} ${Y0 + R}V${Y1 - R}A${R} ${R} 0 0 1 ${X1 - R} ${Y1}H${X0 + R}A${R} ${R} 0 0 1 ${X0} ${Y1 - R}V${Y0 + R}A${R} ${R} 0 0 1 ${X0 + R} ${Y0}Z`;
}
const ring = `${rr(12, 12, 88, 88, 29)} ${rr(30, 30, 70, 70, 11)}`;
const poly = (pts) => pts.map(([x, y]) => `${tx(x)},${ty(y)}`).join(' ');
const clipA = poly([[-10, -10], [56, -10], [32, 110], [-10, 110]]);
const clipB = poly([[68, -10], [110, -10], [110, 110], [44, 110]]);

// ── deterministic randomness for stars ──
let seed = 0x0a1e5;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

function stars() {
  let out = '';
  for (let i = 0; i < 170; i++) {
    const x = rand() * W;
    const y = 40 + Math.pow(rand(), 1.25) * 1120;
    const r = 0.6 + Math.pow(rand(), 3) * 1.9;
    const o = 0.18 + rand() * 0.6;
    out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" fill="#FFFFFF" opacity="${(o * 0.8).toFixed(2)}"/>`;
  }
  return out;
}

// The real constellation, small, top right: Betelgeuse, Bellatrix, belt (Alnitak, Alnilam, Mintaka), Saiph, Rigel
function orion() {
  const ox = 690, oy = 170, s = 1.45;
  const st = {
    betelgeuse: [0, 0, 4.2, '#FFFFFF'],
    bellatrix: [150, 22, 2.8, '#FFFFFF'],
    alnitak: [58, 150, 2.6, '#FFFFFF'],
    alnilam: [80, 140, 2.8, '#FFFFFF'],
    mintaka: [102, 128, 2.5, '#FFFFFF'],
    saiph: [30, 278, 2.6, '#FFFFFF'],
    rigel: [168, 262, 4, '#FFFFFF'],
  };
  const p = (n) => [ox + st[n][0] * s, oy + st[n][1] * s];
  const lines = [
    ['betelgeuse', 'alnitak'], ['bellatrix', 'mintaka'], ['alnitak', 'alnilam'], ['alnilam', 'mintaka'],
    ['alnitak', 'saiph'], ['mintaka', 'rigel'], ['betelgeuse', 'bellatrix'],
  ];
  let out = '<g opacity="0.9">';
  for (const [a, b] of lines) {
    const [x1, y1] = p(a), [x2, y2] = p(b);
    out += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#FFFFFF" stroke-opacity="0.13" stroke-width="1.4"/>`;
  }
  for (const n of Object.keys(st)) {
    const [x, y] = p(n);
    const [, , r, c] = st[n];
    out += `<circle cx="${x}" cy="${y}" r="${r * 3.2}" fill="${c}" opacity="0.12" filter="url(#soft)"/>`;
    out += `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
  }
  return out + '</g>';
}

// Faux-3D extrusion: stacked copies of the ring, falling back and down, darkening with depth
const DEPTH = 46;
function extrusion() {
  let out = '';
  for (let d = DEPTH; d >= 1; d--) {
    const t = d / DEPTH;
    const v = Math.round(58 - 50 * t);
    out += `<path d="${ring}" fill-rule="evenodd" fill="rgb(${v},${v},${v})" transform="translate(${(d * 0.22).toFixed(2)} ${(d * 0.78).toFixed(2)})"/>`;
  }
  return out;
}

function markHalves(fill, extra = '') {
  return `
    <g clip-path="url(#clipA)">${fill}</g>
    <g clip-path="url(#clipB)">${fill}</g>${extra}`;
}

const subject = (withShadow) => `
  ${withShadow ? `<ellipse cx="${W / 2 + 10}" cy="${horizon + 6}" rx="${MARK_W * 0.52}" ry="26" fill="#000" opacity="0.7" filter="url(#blur18)"/>` : ''}
  ${markHalves(`${extrusion()}
    <path d="${ring}" fill-rule="evenodd" fill="url(#face)"/>
    <path d="${ring}" fill-rule="evenodd" fill="url(#sheen)"/>
    <path d="${ring}" fill-rule="evenodd" fill="none" stroke="url(#rim)" stroke-width="3"/>`)}
`;

const defs = `
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#000000"/>
    <stop offset="0.5" stop-color="#050505"/>
    <stop offset="${(horizon / H).toFixed(3)}" stop-color="#121212"/>
    <stop offset="${(horizon / H + 0.002).toFixed(3)}" stop-color="#070707"/>
    <stop offset="1" stop-color="#000000"/>
  </linearGradient>
  <radialGradient id="aura" cx="${W / 2}" cy="${markTop + MARK_W * 0.4}" r="720" gradientUnits="userSpaceOnUse">
    <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.13"/>
    <stop offset="0.5" stop-color="#FFFFFF" stop-opacity="0.03"/>
    <stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="haze" cx="${W * 0.2}" cy="380" r="900" gradientUnits="userSpaceOnUse">
    <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.05"/>
    <stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#FFFFFF" stop-opacity="0"/>
    <stop offset="0.55" stop-color="#FFFFFF" stop-opacity="0.05"/>
    <stop offset="1" stop-color="#FFFFFF" stop-opacity="0.11"/>
  </linearGradient>
  <radialGradient id="pool" cx="0.5" cy="0.5" r="0.5">
    <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.16"/>
    <stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="face" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#FFFFFF"/>
    <stop offset="0.3" stop-color="#ECECEC"/>
    <stop offset="0.62" stop-color="#B9B9B9"/>
    <stop offset="1" stop-color="#5E5E5E"/>
  </linearGradient>
  <linearGradient id="sheen" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.38"/>
    <stop offset="0.35" stop-color="#FFFFFF" stop-opacity="0.04"/>
    <stop offset="1" stop-color="#000000" stop-opacity="0.18"/>
  </linearGradient>
  <linearGradient id="rim" x1="0" y1="0" x2="0.4" y2="1">
    <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.85"/>
    <stop offset="0.45" stop-color="#FFFFFF" stop-opacity="0.12"/>
    <stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
  </linearGradient>
  <linearGradient id="reflFade" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#fff" stop-opacity="0.55"/>
    <stop offset="0.5" stop-color="#fff" stop-opacity="0"/>
  </linearGradient>
  <mask id="reflMask" maskUnits="userSpaceOnUse" x="0" y="${horizon}" width="${W}" height="${H - horizon}">
    <rect x="0" y="${horizon}" width="${W}" height="${MARK_W}" fill="url(#reflFade)"/>
  </mask>
  <clipPath id="clipA"><polygon points="${clipA}"/></clipPath>
  <clipPath id="clipB"><polygon points="${clipB}"/></clipPath>
  <filter id="soft" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="3"/></filter>
  <filter id="blur18" x="-0.5" y="-2" width="2" height="5"><feGaussianBlur stdDeviation="18"/></filter>
  <filter id="blur6"><feGaussianBlur stdDeviation="6"/></filter>
  <filter id="glow" x="-0.5" y="-2" width="2" height="5"><feGaussianBlur stdDeviation="26"/></filter>
</defs>`;

const beamTop = 0;
const background = `
  <rect width="${W}" height="${H}" fill="url(#sky)"/>
  <rect width="${W}" height="${H}" fill="url(#haze)"/>
  ${stars()}
  ${orion()}
  <polygon points="${W / 2 - 70},${beamTop} ${W / 2 + 70},${beamTop} ${W / 2 + MARK_W * 0.78},${horizon} ${W / 2 - MARK_W * 0.78},${horizon}" fill="url(#beam)" filter="url(#blur18)"/>
  <rect width="${W}" height="${H}" fill="url(#aura)"/>
  <ellipse cx="${W / 2}" cy="${horizon + 40}" rx="${MARK_W * 0.95}" ry="120" fill="url(#pool)"/>
  <ellipse cx="${W / 2}" cy="${horizon}" rx="${W * 0.55}" ry="16" fill="#FFFFFF" opacity="0.22" filter="url(#glow)"/>
  <line x1="0" y1="${horizon}" x2="${W}" y2="${horizon}" stroke="#FFFFFF" stroke-opacity="0.16" stroke-width="1.2"/>
  <g mask="url(#reflMask)" opacity="0.42">
    <g transform="translate(0 ${2 * horizon}) scale(1 -1)" filter="url(#blur6)">${subject(false)}</g>
  </g>`;

const svg = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${defs}${body}</svg>`;

/** ±2 levels of noise so the long gradients don't band on 8-bit screens. */
async function dither(buf, width, height) {
  const { data, info } = await sharp(buf).raw().toBuffer({ resolveWithObject: true });
  let s = 0x2f6e2b1;
  for (let i = 0; i < data.length; i += info.channels) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const n = ((s >>> 24) % 7) - 3;
    for (let c = 0; c < 3; c++) data[i + c] = Math.max(0, Math.min(255, data[i + c] + n));
  }
  return sharp(data, { raw: { width, height, channels: info.channels } });
}

const SCALE = 1440 / W; // render at 1440×3200 so it is crisp on QHD phones
const full = svg(background + subject(true));

const fullPng = await sharp(Buffer.from(full), { density: 72 * SCALE }).png().toBuffer();
const meta = await sharp(fullPng).metadata();
const dithered = await dither(fullPng, meta.width, meta.height);
const ditheredPng = await dithered.png().toBuffer();

await sharp(ditheredPng).jpeg({ quality: 92, mozjpeg: true, chromaSubsampling: '4:4:4' })
  .toFile(path.join(OUT, 'orion-noir.jpg'));
await sharp(ditheredPng).png({ compressionLevel: 9 }).toFile(path.join(OUT, 'orion-noir.png'));

if (WEB) {
  const webOut = path.join(process.cwd(), 'public', 'wallpapers');
  fs.mkdirSync(webOut, { recursive: true });
  await sharp(ditheredPng).resize({ width: 720 }).webp({ quality: 80, effort: 6 })
    .toFile(path.join(webOut, 'orion-noir-bg.webp'));
  await sharp(Buffer.from(svg(subject(false))), { density: 72 * SCALE }).resize({ width: 720 })
    .webp({ quality: 84, alphaQuality: 92, effort: 6 })
    .toFile(path.join(webOut, 'orion-noir-subject.webp'));
  const layout = { width: W, height: H, markTop, markBottom: markTop + MARK_W, markLeft, markRight: markLeft + MARK_W, horizon };
  fs.writeFileSync(path.join(webOut, 'orion-noir.json'), JSON.stringify(layout));
  for (const f of fs.readdirSync(webOut)) console.log('web', f, fs.statSync(path.join(webOut, f)).size);
}

for (const f of ['orion-noir.jpg', 'orion-noir.png']) {
  console.log(f, fs.statSync(path.join(OUT, f)).size);
}
