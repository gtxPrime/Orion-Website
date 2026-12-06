/**
 * Share posters for the site's pages (public/og/*.jpg), made at build time from the showcase
 * wallpapers and app screenshots.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderPoster } from './og-poster.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const pub = (...p) => path.join(root, 'public', ...p);
const outDir = pub('og');
fs.mkdirSync(outDir, { recursive: true });

const existing = (...files) => files.map((f) => pub(f)).filter((p) => fs.existsSync(p));
const showcasePics = existing('wallpapers/vice-home.webp', 'wallpapers/batman-bg.webp', 'wallpapers/miles-bg.webp');

const posters = {
  setups: {
    kicker: 'ORION SETUPS',
    title: 'Real setups. One .orion away.',
    bullets: ['Whole setups or just the look', 'Depth clocks, icon packs, wallpapers', 'Free, opens straight in Orion'],
    images: showcasePics,
  },
  submit: {
    kicker: 'SHARE YOUR SETUP',
    title: 'Show off your home screen.',
    bullets: ['Drop your .orion or .odock', 'Hidden apps and personal details stay out', 'Get a share link with its own preview'],
    images: showcasePics.slice(0, 1),
  },
  docs: {
    kicker: 'ORION USER GUIDE',
    title: 'Every Orion feature, explained.',
    bullets: ['Home, drawer and search', 'Depth clock and Fit Around', 'Privacy, focus and every setting'],
    images: existing('docs-screens/home-vertical.jpg', 'docs-screens/studio-vertical.jpg', 'docs-screens/drawer-text.jpg'),
  },
};

for (const [name, p] of Object.entries(posters)) {
  try {
    const jpg = await renderPoster({ ...p, footer: 'ORION LAUNCHER FOR ANDROID  ·  BY GXDEVS' });
    fs.writeFileSync(path.join(outDir, `${name}.jpg`), jpg);
    console.log(`[og] ${name}.jpg ${Math.round(jpg.length / 1024)} KB`);
  } catch (e) {
    console.warn(`[og] ${name}: ${e.message}`);
  }
}
