// Bundles src/scripts/adminRender.ts for the admin panel, with the clock fonts beside it, into
// server/setups-api/render/ (not in git: the hosting branch build makes it).
import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync } from 'node:fs';

const out = 'server/setups-api/render';
rmSync(out, { recursive: true, force: true });
mkdirSync(`${out}/fonts`, { recursive: true });
await build({
  entryPoints: ['src/scripts/adminRender.ts'],
  outfile: `${out}/admin-render.js`,
  bundle: true,
  format: 'iife',
  target: 'es2020',
  minify: true,
  legalComments: 'none',
});
cpSync('public/fonts/orion-clock', `${out}/fonts/orion-clock`, { recursive: true });
console.log('admin renderer built');
