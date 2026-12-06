import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const bundled = await build({
  entryPoints: [path.join(ROOT, 'src/data/festivals.ts')],
  bundle: true,
  write: false,
  format: 'esm',
});

const mod = await import(
  'data:text/javascript;base64,' + Buffer.from(bundled.outputFiles[0].text).toString('base64')
);

// 1. Verify all 14 festivals have all 5 SVG assets
const slots = ['garland', 'left', 'right', 'panel', 'footer'];
for (const spec of mod.FESTIVAL_LIST) {
  for (const slot of slots) {
    const p = path.join(ROOT, 'public/festive', `${spec.id}-${slot}.svg`);
    assert.ok(fs.existsSync(p), `Missing SVG asset: ${p}`);
    const content = fs.readFileSync(p, 'utf8');
    assert.ok(content.includes('<svg') && content.includes('</svg>'), `Invalid SVG content: ${p}`);
  }
}

// 2. Verify Computus Easter (2026–2035)
const expectedEaster = [
  [2026, 4, 5],
  [2027, 3, 28],
  [2028, 4, 16],
  [2029, 4, 1],
  [2030, 4, 21],
  [2031, 4, 13],
  [2032, 3, 28],
  [2035, 3, 25],
];
for (const [y, m, d] of expectedEaster) {
  assert.deepEqual(mod.getEasterMonthDay(y), [m, d], `Easter mismatch for ${y}`);
}

// 3. Replicate BaseLayout pre-paint resolver to ensure 100% parity
const prepaintCal = mod.getPrepaintCalendarData();
function resolvePrepaint(now) {
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const d = now.getDate();
  const todayUtc = Date.UTC(y, m - 1, d);
  const matchLunar = (list) => {
    for (const e of list) {
      if (e[0] !== y) continue;
      const diff = Math.round((todayUtc - Date.UTC(e[0], e[1] - 1, e[2])) / 86400000);
      if (diff >= -e[3] && diff <= e[4]) return e[5];
    }
    return '';
  };
  let fest = '';
  if ((m === 12 && d === 31) || (m === 1 && d <= 3)) fest = 'newyear';
  else if (m === 1 && d >= 13 && d <= 16) fest = 'sankranti';
  else if (m === 1 && d >= 24 && d <= 27) fest = 'freedom';
  else if (m === 2 && (d === 13 || d === 14)) fest = 'valentine';
  else if (m === 4 && d >= 13 && d <= 15) fest = 'baisakhi';
  else if (m === 4 && d === 22) fest = 'solstice';
  else if (m === 6 && d >= 20 && d <= 22) fest = 'solstice';
  else if (m === 8 && d >= 13 && d <= 17) fest = 'freedom';
  else if (m === 10 && d === 2) fest = 'freedom';
  else if (m === 12 && d >= 20 && d <= 26) fest = 'christmas';
  if (!fest) fest = matchLunar(prepaintCal.lunarHigh);
  if (!fest && m === 10 && d >= 29 && d <= 31) fest = 'halloween';
  if (!fest) fest = matchLunar(prepaintCal.lunarSecondary);
  if (!fest) {
    const [em, ed] = mod.getEasterMonthDay(y);
    const eDiff = Math.round((todayUtc - Date.UTC(y, em - 1, ed)) / 86400000);
    if (eDiff >= -1 && eDiff <= 1) fest = 'spring';
  }
  if (!fest) {
    fest = m === 12 || m === 1 ? 'christmas' : m >= 2 && m <= 4 ? 'spring' : m === 5 || m === 6 ? 'solstice' : 'lantern';
  }
  return fest;
}

// 4. Verify key dates & parity
const cases = [
  ['2026-01-01', 'newyear'],
  ['2026-01-12', 'christmas'], // Winter baseline
  ['2026-01-13', 'sankranti'], // Lohri
  ['2026-01-14', 'sankranti'], // Makar Sankranti & Pongal
  ['2026-01-15', 'sankranti'],
  ['2026-01-16', 'sankranti'],
  ['2026-01-23', 'spring'], // Basant Panchami
  ['2026-01-26', 'freedom'], // Republic Day
  ['2026-02-14', 'valentine'],
  ['2026-02-17', 'lantern'], // Lunar New Year
  ['2026-03-04', 'holi'],
  ['2026-03-21', 'eid'], // Eid-ul-Fitr (previously shadowed by Holi!)
  ['2026-04-05', 'spring'], // Easter
  ['2026-04-13', 'baisakhi'],
  ['2026-04-14', 'baisakhi'],
  ['2026-04-15', 'baisakhi'],
  ['2026-04-22', 'solstice'], // Earth Day
  ['2026-05-28', 'eid'], // Eid al-Adha
  ['2026-06-21', 'solstice'],
  ['2026-08-15', 'freedom'],
  ['2026-08-26', 'lantern'], // Onam
  ['2026-09-14', 'lantern'], // Ganesh Chaturthi
  ['2026-09-25', 'lantern'], // Mid-Autumn
  ['2026-10-02', 'freedom'], // Gandhi Jayanti
  ['2026-10-11', 'navratri'],
  ['2026-10-20', 'navratri'], // Dussehra
  ['2026-10-31', 'halloween'],
  ['2026-11-08', 'diwali'],
  ['2026-11-15', 'diwali'], // Chhath
  ['2026-11-24', 'diwali'], // Gurpurab
  ['2026-11-26', 'lantern'], // Thanksgiving
  ['2026-12-05', 'christmas'],
  ['2026-12-25', 'christmas'],
  ['2026-12-31', 'newyear'],
  ['2027-10-29', 'diwali'], // Diwali overrides Halloween
  ['2028-01-26', 'freedom'], // Republic Day overrides Lunar New Year
  ['2028-01-28', 'lantern'], // Lunar New Year continues after Jan 27
  ['2033-04-17', 'spring'], // Algorithmic Easter beyond 2030!
];

for (const [iso, expected] of cases) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const actual = mod.resolveAutoFestival(dt);
  const prepaint = resolvePrepaint(dt);
  assert.equal(actual, expected, `${iso}: expected ${expected}, got ${actual}`);
  assert.equal(prepaint, actual, `${iso}: prepaint (${prepaint}) != runtime (${actual})`);
}

// 5. Verify QA URL query hooks
assert.equal(mod.resolveActiveFestivalContext('?festival=sankranti').id, 'sankranti');
assert.equal(mod.resolveActiveFestivalContext('?festiveDate=2026-01-14').id, 'sankranti');
assert.equal(mod.resolveActiveFestivalContext('?festiveDate=2026-10-31').id, 'halloween');
assert.equal(mod.ENABLE_FESTIVAL_PICKER, false);

console.log(`PASS: Verified ${mod.FESTIVAL_LIST.length} festivals, 70 SVG assets, 8 Easter years, ${cases.length} calendar dates + prepaint parity, and QA URL hooks.`);
