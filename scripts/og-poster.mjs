/**
 * Share posters (1200×630 JPEG) for link previews: WhatsApp, Telegram, X, Discord, Slack…
 *
 * A poster is the wallpaper(s) blurred behind, the wallpaper(s) in phones on the right, and
 * the text on the left in the site's own fonts. sharp does the pictures (it reads WebP/PNG/JPEG
 * and writes a small JPEG); resvg draws the text, so the fonts are exactly the site's.
 * The PHP server draws the same layout for community setups (server/setups-api/lib.php).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { Resvg } from '@resvg/resvg-js';

const here = path.dirname(fileURLToPath(import.meta.url));
const FONT_DIR = path.join(here, '..', 'server', 'setups-api', 'fonts');
const FONT_FILES = ['display.ttf', 'text.ttf', 'mono.ttf'].map((f) => path.join(FONT_DIR, f));
const DISPLAY = 'Bricolage Grotesque 96pt ExtraBold';
const TEXT = 'Geist';
const MONO = 'Geist Mono';

export const W = 1200;
export const H = 630;

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const safeHex = (h) => (/^#[0-9a-f]{6}$/i.test(String(h)) ? h : '#F56A36');

/** Rough width of a line in the display font (good enough to wrap a title). */
function wrap(text, size, maxW, maxLines) {
  const per = size * 0.45; // Bricolage ExtraBold runs ~0.41 em a character; a little slack
  const words = String(text).trim().split(/\s+/);
  const lines = [];
  while (words.length && lines.length < maxLines) {
    let line = words.shift();
    while (words.length && (line.length + 1 + words[0].length) * per <= maxW) line += ' ' + words.shift();
    lines.push(line);
  }
  if (words.length) {
    let last = lines[lines.length - 1] + ' ' + words.join(' ');
    while (last.length * per > maxW - per) last = last.slice(0, -1);
    lines[lines.length - 1] = last.trimEnd() + '…';
  }
  return lines;
}

/** One phone with [img] inside, as a PNG buffer with rounded corners. */
async function phone(img, w, h) {
  const r = Math.round(w * 0.15);
  const bezel = Math.max(6, Math.round(w * 0.035));
  const screen = await sharp(img)
    .resize(w - 2 * bezel, h - 2 * bezel, { fit: 'cover', position: 'attention' })
    .composite([{
      input: Buffer.from(`<svg width="${w - 2 * bezel}" height="${h - 2 * bezel}"><rect width="100%" height="100%" rx="${r - bezel}" fill="#fff"/></svg>`),
      blend: 'dest-in',
    }])
    .png()
    .toBuffer();
  return sharp({ create: { width: w, height: h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([
      { input: Buffer.from(`<svg width="${w}" height="${h}"><rect width="100%" height="100%" rx="${r}" fill="#050506"/></svg>`) },
      { input: screen, left: bezel, top: bezel },
    ])
    .png()
    .toBuffer();
}

/**
 * Renders a poster.
 *   kicker   small line on top ("HALCYON SETUP · .HALCYON")
 *   title    big text, wrapped to 2 lines
 *   byline   accent line under it (e.g. "@gxdevs"), optional
 *   bullets  up to 4 short facts, optional
 *   footer   small line at the bottom
 *   images   0-3 wallpapers/screenshots (paths or buffers, any of WebP/PNG/JPEG)
 *   accent   #RRGGBB
 * Returns a JPEG buffer.
 */
export async function renderPoster({ kicker, title, byline = '', bullets = [], footer = 'HALCYON LAUNCHER FOR ANDROID', images = [], accent = '#F56A36' }) {
  const hex = safeHex(accent);
  const imgs = images.filter(Boolean).slice(0, 3).map((i) => (Buffer.isBuffer(i) ? i : fs.readFileSync(i)));
  const layers = [];

  let base;
  if (imgs.length) {
    base = sharp(imgs[0]).resize(W, H, { fit: 'cover' }).blur(40).modulate({ brightness: 0.42, saturation: 1.15 });
  } else {
    base = sharp({ create: { width: W, height: H, channels: 3, background: '#0B0B0C' } });
  }

  // Phones on the right: one big, or a fanned stack of up to three.
  const textMaxW = imgs.length ? 620 : 1040;
  if (imgs.length === 1) {
    layers.push({ input: await phone(imgs[0], 290, 620), left: 840, top: 70 });
  } else if (imgs.length > 1) {
    const spots = [[700, 110, 230, 500], [950, 110, 230, 500], [815, 50, 260, 560]];
    for (let i = imgs.length - 1; i >= 0; i--) {
      const [x, y, w, h] = imgs.length === 2 ? [[700, 80, 240, 520], [935, 80, 240, 520]][i] : spots[i];
      layers.push({ input: await phone(imgs[i], w, h), left: x, top: y });
    }
  }

  // Text, with a dark wash behind it so it reads on any wallpaper.
  const lines = wrap(title, 68, textMaxW, 2);
  let y = 205;
  const titleSvg = lines.map((l) => { const t = `<text x="72" y="${y}" font-family="${DISPLAY}" font-size="68" fill="#F4F2ED">${esc(l)}</text>`; y += 80; return t; }).join('');
  const bylineSvg = byline ? `<text x="74" y="${y - 22}" font-family="${MONO}" font-size="24" fill="${hex}">${esc(byline)}</text>` : '';
  if (byline) y += 26;
  const bulletSvg = bullets.slice(0, 4).map((b, i) =>
    `<circle cx="80" cy="${y + i * 40 - 7}" r="4" fill="${hex}"/><text x="98" y="${y + i * 40}" font-family="${TEXT}" font-size="23" fill="#D5D2CA">${esc(String(b).slice(0, 52))}</text>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <defs>
      <linearGradient id="wash" x1="0" x2="1">
        <stop offset="0" stop-color="#0B0B0C" stop-opacity="0.82"/>
        <stop offset="0.62" stop-color="#0B0B0C" stop-opacity="0.45"/>
        <stop offset="1" stop-color="#0B0B0C" stop-opacity="0"/>
      </linearGradient>
      <radialGradient id="glow" cx="0.85" cy="0.5" r="0.6">
        <stop offset="0" stop-color="${hex}" stop-opacity="0.28"/>
        <stop offset="1" stop-color="${hex}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#glow)"/>
    <rect width="${Math.min(W, textMaxW + 160)}" height="${H}" fill="url(#wash)"/>
    <circle cx="78" cy="93" r="6" fill="${hex}"/>
    <text x="96" y="99" font-family="${MONO}" font-size="17" letter-spacing="2.5" fill="#B9B6AE">${esc(kicker)}</text>
    ${titleSvg}${bylineSvg}${bulletSvg}
    <text x="72" y="572" font-family="${MONO}" font-size="16" letter-spacing="2" fill="#8E8B84">${esc(footer)}</text>
  </svg>`;
  const textPng = new Resvg(svg, {
    font: { fontFiles: FONT_FILES, loadSystemFonts: false, defaultFontFamily: TEXT },
    fitTo: { mode: 'width', value: W },
  }).render().asPng();

  // Text goes under the phones so a long title never covers them.
  return base
    .composite([{ input: textPng }, ...layers])
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
}
