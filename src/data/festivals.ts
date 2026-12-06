export type FestivalId =
  | 'christmas'
  | 'newyear'
  | 'sankranti'
  | 'freedom'
  | 'valentine'
  | 'holi'
  | 'spring'
  | 'baisakhi'
  | 'eid'
  | 'solstice'
  | 'lantern'
  | 'navratri'
  | 'halloween'
  | 'diwali';

export type ParticleMode =
  | 'ambient-snow'
  | 'fireworks'
  | 'kites'
  | 'edge-splashes'
  | 'clean-tricolor'
  | 'minimal-stars'
  | 'sky-lanterns'
  | 'petals'
  | 'harvest-blossoms'
  | 'garba-embers'
  | 'sun-motes'
  | 'halloween-wisps';

export interface FestivalSpec {
  id: FestivalId;
  label: string;
  shortLabel: string;
  tagline: string;
  colors: [string, string, string];
  moteColors: string[];
  pointHex: number;
  direction: 'down' | 'up';
  particleMode: ParticleMode;
  showPhoneMotes: boolean;
  chimeNotes: [number, number, number];
  chimeWave: OscillatorType;
}

/**
 * Automatic calendar-only & admin-controlled mode (`false` hides manual multi-festival picker UI).
 * Use `?festival=<id>` or `?festiveDate=YYYY-MM-DD` in the URL for non-persistent QA previewing.
 */
export const ENABLE_FESTIVAL_PICKER = false;

export const FESTIVALS: Record<FestivalId, FestivalSpec> = {
  christmas: {
    id: 'christmas',
    label: 'Christmas & Winter',
    shortLabel: 'Winter',
    tagline: 'Dec · Frost & Evergreen',
    colors: ['#C21E3A', '#F3D38C', '#2E7D4F'],
    moteColors: ['#F7FAFF', '#F3D38C', '#D8E8F8'],
    pointHex: 0xf3d38c,
    direction: 'down',
    particleMode: 'ambient-snow',
    showPhoneMotes: true,
    chimeNotes: [880, 1174.66, 1318.51],
    chimeWave: 'sine',
  },
  newyear: {
    id: 'newyear',
    label: 'New Year Fireworks',
    shortLabel: 'New Year',
    tagline: 'Dec 31–Jan 3 · Champagne Fireworks',
    colors: ['#F5D061', '#60A5FA', '#E2E8F0'],
    moteColors: ['#F5D061', '#60A5FA', '#F8FAFC', '#FDE047'],
    pointHex: 0xf5d061,
    direction: 'up',
    particleMode: 'fireworks',
    showPhoneMotes: false,
    chimeNotes: [523.25, 659.25, 1046.5],
    chimeWave: 'triangle',
  },
  sankranti: {
    id: 'sankranti',
    label: 'Makar Sankranti & Pongal',
    shortLabel: 'Sankranti',
    tagline: 'Jan 13–16 · Kites, Lohri & Pongal',
    colors: ['#F97316', '#FBBF24', '#38BDF8'],
    moteColors: ['#F97316', '#FBBF24', '#38BDF8', '#FB7185'],
    pointHex: 0xf97316,
    direction: 'up',
    particleMode: 'kites',
    showPhoneMotes: true,
    chimeNotes: [587.33, 783.99, 1046.5],
    chimeWave: 'triangle',
  },
  freedom: {
    id: 'freedom',
    label: 'Tricolor Spark',
    shortLabel: 'Tricolor',
    tagline: 'Republic, Independence & Gandhi Jayanti',
    colors: ['#FF9933', '#F8FAFC', '#138808'],
    moteColors: ['#FF9933', '#FFFFFF', '#138808'],
    pointHex: 0xff9933,
    direction: 'up',
    particleMode: 'clean-tricolor',
    showPhoneMotes: false,
    chimeNotes: [440, 554.37, 659.25],
    chimeWave: 'triangle',
  },
  valentine: {
    id: 'valentine',
    label: "Valentine's Botanical",
    shortLabel: 'Rose',
    tagline: 'Feb 13–14 · Rose, Ink & Petals',
    colors: ['#E11D48', '#FDA4AF', '#FDE047'],
    moteColors: ['#FB7185', '#FDA4AF', '#FECDD3'],
    pointHex: 0xfb7185,
    direction: 'down',
    particleMode: 'petals',
    showPhoneMotes: true,
    chimeNotes: [523.25, 659.25, 783.99],
    chimeWave: 'sine',
  },
  holi: {
    id: 'holi',
    label: 'Holi Gulal',
    shortLabel: 'Holi',
    tagline: 'Mar · Pichkari & Gulal',
    colors: ['#F43F5E', '#FACC15', '#38BDF8'],
    moteColors: ['#F43F5E', '#FACC15', '#38BDF8', '#34D399', '#A855F7'],
    pointHex: 0xf43f5e,
    direction: 'up',
    particleMode: 'edge-splashes',
    showPhoneMotes: false,
    chimeNotes: [587.33, 739.99, 987.77],
    chimeWave: 'sine',
  },
  spring: {
    id: 'spring',
    label: 'Basant & Sakura Blossom',
    shortLabel: 'Blossom',
    tagline: 'Spring · Basant, Ugadi, Sakura & Easter',
    colors: ['#FB7185', '#FDE047', '#F9A8D4'],
    moteColors: ['#FDA4AF', '#FDE68A', '#FBCFE8'],
    pointHex: 0xfb7185,
    direction: 'down',
    particleMode: 'petals',
    showPhoneMotes: true,
    chimeNotes: [659.25, 830.61, 987.77],
    chimeWave: 'sine',
  },
  baisakhi: {
    id: 'baisakhi',
    label: 'Baisakhi & Solar New Year',
    shortLabel: 'Baisakhi',
    tagline: 'Apr 13–15 · Baisakhi, Vishu & Boishakh',
    colors: ['#F59E0B', '#FDE047', '#10B981'],
    moteColors: ['#FDE047', '#F59E0B', '#34D399', '#FDBA74'],
    pointHex: 0xf59e0b,
    direction: 'down',
    particleMode: 'harvest-blossoms',
    showPhoneMotes: true,
    chimeNotes: [493.88, 659.25, 880],
    chimeWave: 'triangle',
  },
  eid: {
    id: 'eid',
    label: 'Eid Crescent',
    shortLabel: 'Eid',
    tagline: 'Crescent · Fanoos & Starlight',
    colors: ['#34D399', '#FBBF24', '#A7F3D0'],
    moteColors: ['#FBBF24', '#34D399', '#FEF3C7'],
    pointHex: 0x34d399,
    direction: 'down',
    particleMode: 'minimal-stars',
    showPhoneMotes: true,
    chimeNotes: [523.25, 698.46, 987.77],
    chimeWave: 'sine',
  },
  solstice: {
    id: 'solstice',
    label: 'Sun & Solstice',
    shortLabel: 'Solstice',
    tagline: 'Summer · Solstice & Earth Glow',
    colors: ['#FBBF24', '#FB923C', '#2DD4BF'],
    moteColors: ['#FDE047', '#FBBF24', '#99F6E4'],
    pointHex: 0xfbbf24,
    direction: 'up',
    particleMode: 'sun-motes',
    showPhoneMotes: true,
    chimeNotes: [440, 587.33, 880],
    chimeWave: 'sine',
  },
  lantern: {
    id: 'lantern',
    label: 'Sky Lanterns & Kandeel',
    shortLabel: 'Lanterns',
    tagline: 'Lunar New Year · Mid-Autumn · Ganesh & Onam',
    colors: ['#FB923C', '#FDE047', '#F97316'],
    moteColors: ['#FDBA74', '#FEF08A', '#FB923C'],
    pointHex: 0xfb923c,
    direction: 'up',
    particleMode: 'sky-lanterns',
    showPhoneMotes: true,
    chimeNotes: [392, 587.33, 783.99],
    chimeWave: 'sine',
  },
  navratri: {
    id: 'navratri',
    label: 'Navratri & Dussehra',
    shortLabel: 'Navratri',
    tagline: 'Sep–Oct · Garba & Vijayadashami',
    colors: ['#EC4899', '#FBBF24', '#A855F7'],
    moteColors: ['#FBBF24', '#EC4899', '#F97316', '#E879F9'],
    pointHex: 0xec4899,
    direction: 'up',
    particleMode: 'garba-embers',
    showPhoneMotes: true,
    chimeNotes: [523.25, 659.25, 987.77],
    chimeWave: 'triangle',
  },
  halloween: {
    id: 'halloween',
    label: 'All Hallows Eve',
    shortLabel: 'Halloween',
    tagline: 'Oct 29–31 · Moon & Lantern',
    colors: ['#F97316', '#A855F7', '#E2E8F0'],
    moteColors: ['#FB923C', '#C084FC', '#FDE68A'],
    pointHex: 0xf97316,
    direction: 'up',
    particleMode: 'halloween-wisps',
    showPhoneMotes: true,
    chimeNotes: [392, 466.16, 587.33],
    chimeWave: 'triangle',
  },
  diwali: {
    id: 'diwali',
    label: 'Diwali Lights',
    shortLabel: 'Diwali',
    tagline: 'Oct–Nov · Diyas, Fireworks & Chhath',
    colors: ['#FF8A2B', '#FFD166', '#FB7185'],
    moteColors: ['#FFD166', '#FF8A2B', '#FFF3B0', '#FB7185'],
    pointHex: 0xffb347,
    direction: 'up',
    particleMode: 'fireworks',
    showPhoneMotes: true,
    chimeNotes: [440, 659.25, 880],
    chimeWave: 'sine',
  },
};

export const FESTIVAL_LIST: FestivalSpec[] = [
  FESTIVALS.christmas,
  FESTIVALS.newyear,
  FESTIVALS.sankranti,
  FESTIVALS.freedom,
  FESTIVALS.valentine,
  FESTIVALS.holi,
  FESTIVALS.spring,
  FESTIVALS.baisakhi,
  FESTIVALS.eid,
  FESTIVALS.solstice,
  FESTIVALS.lantern,
  FESTIVALS.navratri,
  FESTIVALS.halloween,
  FESTIVALS.diwali,
];

interface LunarEventEntry {
  year: number;
  month: number;
  day: number;
  before: number;
  after: number;
  id: FestivalId;
  tagline: string;
}

/**
 * Exact 2025–2030 lunar/lunisolar calendar entries ordered by priority.
 * Checked before overlapping global peaks (e.g. Diwali 2027 Oct 29 beats Halloween).
 */
const LUNAR_HIGH_PRIORITY: LunarEventEntry[] = [
  // Eid-ul-Fitr & Eid al-Adha (±2 days)
  { year: 2025, month: 3, day: 30, before: 2, after: 2, id: 'eid', tagline: 'Mar · Eid-ul-Fitr' },
  { year: 2026, month: 3, day: 21, before: 2, after: 2, id: 'eid', tagline: 'Mar · Eid-ul-Fitr' },
  { year: 2027, month: 3, day: 10, before: 2, after: 2, id: 'eid', tagline: 'Mar · Eid-ul-Fitr' },
  { year: 2028, month: 2, day: 27, before: 2, after: 2, id: 'eid', tagline: 'Feb · Eid-ul-Fitr' },
  { year: 2029, month: 2, day: 15, before: 2, after: 2, id: 'eid', tagline: 'Feb · Eid-ul-Fitr' },
  { year: 2030, month: 2, day: 5, before: 2, after: 2, id: 'eid', tagline: 'Feb · Eid-ul-Fitr' },

  { year: 2025, month: 6, day: 6, before: 2, after: 2, id: 'eid', tagline: 'Jun · Eid al-Adha' },
  { year: 2026, month: 5, day: 28, before: 2, after: 2, id: 'eid', tagline: 'May · Eid al-Adha' },
  { year: 2027, month: 5, day: 17, before: 2, after: 2, id: 'eid', tagline: 'May · Eid al-Adha' },
  { year: 2028, month: 5, day: 5, before: 2, after: 2, id: 'eid', tagline: 'May · Eid al-Adha' },
  { year: 2029, month: 4, day: 24, before: 2, after: 2, id: 'eid', tagline: 'Apr · Eid al-Adha' },
  { year: 2030, month: 4, day: 14, before: 2, after: 2, id: 'eid', tagline: 'Apr · Eid al-Adha' },

  // Diwali 5-day stretch (Dhanteras -2d through Bhai Dooj +2d)
  { year: 2025, month: 10, day: 20, before: 2, after: 2, id: 'diwali', tagline: 'Oct · Diwali & Bhai Dooj' },
  { year: 2026, month: 11, day: 8, before: 2, after: 2, id: 'diwali', tagline: 'Nov · Diwali & Bhai Dooj' },
  { year: 2027, month: 10, day: 29, before: 2, after: 2, id: 'diwali', tagline: 'Oct · Diwali & Bhai Dooj' },
  { year: 2028, month: 10, day: 17, before: 2, after: 2, id: 'diwali', tagline: 'Oct · Diwali & Bhai Dooj' },
  { year: 2029, month: 11, day: 5, before: 2, after: 2, id: 'diwali', tagline: 'Nov · Diwali & Bhai Dooj' },
  { year: 2030, month: 10, day: 26, before: 2, after: 2, id: 'diwali', tagline: 'Oct · Diwali & Bhai Dooj' },

  // Holi (Holika Dahan -2d through +1d)
  { year: 2025, month: 3, day: 14, before: 2, after: 1, id: 'holi', tagline: 'Mar · Holika & Rangwali Holi' },
  { year: 2026, month: 3, day: 4, before: 2, after: 1, id: 'holi', tagline: 'Mar · Holika & Rangwali Holi' },
  { year: 2027, month: 3, day: 22, before: 2, after: 1, id: 'holi', tagline: 'Mar · Holika & Rangwali Holi' },
  { year: 2028, month: 3, day: 11, before: 2, after: 1, id: 'holi', tagline: 'Mar · Holika & Rangwali Holi' },
  { year: 2029, month: 3, day: 1, before: 2, after: 1, id: 'holi', tagline: 'Mar · Holika & Rangwali Holi' },
  { year: 2030, month: 3, day: 20, before: 2, after: 1, id: 'holi', tagline: 'Mar · Holika & Rangwali Holi' },

  // Sharad Navratri through Dussehra / Vijayadashami
  { year: 2025, month: 9, day: 22, before: 0, after: 10, id: 'navratri', tagline: 'Sep–Oct · Navratri & Dussehra' },
  { year: 2026, month: 10, day: 11, before: 0, after: 9, id: 'navratri', tagline: 'Oct · Navratri & Dussehra' },
  { year: 2027, month: 9, day: 30, before: 0, after: 9, id: 'navratri', tagline: 'Oct · Navratri & Dussehra' },
  { year: 2028, month: 9, day: 19, before: 0, after: 8, id: 'navratri', tagline: 'Sep · Navratri & Dussehra' },
  { year: 2029, month: 10, day: 8, before: 0, after: 8, id: 'navratri', tagline: 'Oct · Navratri & Dussehra' },
  { year: 2030, month: 9, day: 28, before: 0, after: 8, id: 'navratri', tagline: 'Oct · Navratri & Dussehra' },
];

const LUNAR_SECONDARY: LunarEventEntry[] = [
  // Chhath Puja & Guru Nanak Jayanti
  { year: 2026, month: 11, day: 15, before: 1, after: 1, id: 'diwali', tagline: 'Nov · Chhath Puja' },
  { year: 2027, month: 11, day: 4, before: 1, after: 1, id: 'diwali', tagline: 'Nov · Chhath Puja' },
  { year: 2028, month: 10, day: 23, before: 1, after: 1, id: 'diwali', tagline: 'Oct · Chhath Puja' },
  { year: 2029, month: 11, day: 11, before: 1, after: 1, id: 'diwali', tagline: 'Nov · Chhath Puja' },
  { year: 2030, month: 11, day: 1, before: 1, after: 1, id: 'diwali', tagline: 'Nov · Chhath Puja' },

  { year: 2026, month: 11, day: 24, before: 1, after: 1, id: 'diwali', tagline: 'Nov · Gurpurab' },
  { year: 2027, month: 11, day: 14, before: 1, after: 1, id: 'diwali', tagline: 'Nov · Gurpurab' },
  { year: 2028, month: 11, day: 2, before: 1, after: 1, id: 'diwali', tagline: 'Nov · Gurpurab' },
  { year: 2029, month: 11, day: 21, before: 1, after: 1, id: 'diwali', tagline: 'Nov · Gurpurab' },

  // Lunar New Year (Chinese / East Asian Spring Festival)
  { year: 2026, month: 2, day: 17, before: 1, after: 3, id: 'lantern', tagline: 'Feb · Lunar New Year' },
  { year: 2027, month: 2, day: 6, before: 1, after: 3, id: 'lantern', tagline: 'Feb · Lunar New Year' },
  { year: 2028, month: 1, day: 26, before: 1, after: 3, id: 'lantern', tagline: 'Jan · Lunar New Year' },
  { year: 2029, month: 2, day: 13, before: 1, after: 3, id: 'lantern', tagline: 'Feb · Lunar New Year' },
  { year: 2030, month: 2, day: 3, before: 1, after: 3, id: 'lantern', tagline: 'Feb · Lunar New Year' },

  // Basant Panchami
  { year: 2026, month: 1, day: 23, before: 0, after: 0, id: 'spring', tagline: 'Jan 23 · Basant Panchami' },
  { year: 2027, month: 2, day: 11, before: 0, after: 1, id: 'spring', tagline: 'Feb · Basant Panchami' },
  { year: 2028, month: 1, day: 31, before: 0, after: 1, id: 'spring', tagline: 'Jan · Basant Panchami' },
  { year: 2029, month: 1, day: 19, before: 0, after: 1, id: 'spring', tagline: 'Jan · Basant Panchami' },
  { year: 2030, month: 2, day: 7, before: 0, after: 1, id: 'spring', tagline: 'Feb · Basant Panchami' },

  // Ugadi / Gudi Padwa
  { year: 2026, month: 3, day: 19, before: 0, after: 1, id: 'spring', tagline: 'Mar · Ugadi & Gudi Padwa' },
  { year: 2027, month: 4, day: 7, before: 0, after: 1, id: 'spring', tagline: 'Apr · Ugadi & Gudi Padwa' },
  { year: 2028, month: 3, day: 27, before: 0, after: 1, id: 'spring', tagline: 'Mar · Ugadi & Gudi Padwa' },
  { year: 2029, month: 4, day: 14, before: 0, after: 1, id: 'spring', tagline: 'Apr · Ugadi & Gudi Padwa' },
  { year: 2030, month: 4, day: 3, before: 0, after: 1, id: 'spring', tagline: 'Apr · Ugadi & Gudi Padwa' },

  // Raksha Bandhan, Onam, Janmashtami, Ganesh Chaturthi, Mid-Autumn Festival
  { year: 2026, month: 8, day: 26, before: 0, after: 1, id: 'lantern', tagline: 'Aug · Onam Thiruvonam' },
  { year: 2027, month: 9, day: 12, before: 1, after: 1, id: 'lantern', tagline: 'Sep · Onam Thiruvonam' },
  { year: 2028, month: 9, day: 1, before: 1, after: 1, id: 'lantern', tagline: 'Sep · Onam Thiruvonam' },
  { year: 2029, month: 8, day: 22, before: 1, after: 1, id: 'lantern', tagline: 'Aug · Onam Thiruvonam' },
  { year: 2030, month: 9, day: 9, before: 1, after: 1, id: 'lantern', tagline: 'Sep · Onam Thiruvonam' },

  { year: 2026, month: 8, day: 28, before: 0, after: 1, id: 'lantern', tagline: 'Aug · Raksha Bandhan' },
  { year: 2027, month: 8, day: 17, before: 0, after: 1, id: 'lantern', tagline: 'Aug · Raksha Bandhan' },
  { year: 2028, month: 8, day: 5, before: 0, after: 1, id: 'lantern', tagline: 'Aug · Raksha Bandhan' },
  { year: 2029, month: 8, day: 23, before: 0, after: 1, id: 'lantern', tagline: 'Aug · Raksha Bandhan' },
  { year: 2030, month: 8, day: 13, before: 0, after: 1, id: 'lantern', tagline: 'Aug · Raksha Bandhan' },

  { year: 2026, month: 9, day: 4, before: 0, after: 1, id: 'lantern', tagline: 'Sep · Janmashtami' },
  { year: 2027, month: 8, day: 25, before: 0, after: 1, id: 'lantern', tagline: 'Aug · Janmashtami' },
  { year: 2028, month: 8, day: 13, before: 0, after: 1, id: 'lantern', tagline: 'Aug · Janmashtami' },
  { year: 2029, month: 9, day: 1, before: 0, after: 1, id: 'lantern', tagline: 'Sep · Janmashtami' },
  { year: 2030, month: 8, day: 21, before: 0, after: 1, id: 'lantern', tagline: 'Aug · Janmashtami' },

  { year: 2026, month: 9, day: 14, before: 0, after: 4, id: 'lantern', tagline: 'Sep · Ganesh Chaturthi' },
  { year: 2027, month: 9, day: 4, before: 0, after: 4, id: 'lantern', tagline: 'Sep · Ganesh Chaturthi' },
  { year: 2028, month: 8, day: 23, before: 0, after: 4, id: 'lantern', tagline: 'Aug · Ganesh Chaturthi' },
  { year: 2029, month: 9, day: 11, before: 0, after: 4, id: 'lantern', tagline: 'Sep · Ganesh Chaturthi' },
  { year: 2030, month: 9, day: 1, before: 0, after: 4, id: 'lantern', tagline: 'Sep · Ganesh Chaturthi' },

  { year: 2026, month: 9, day: 25, before: 1, after: 2, id: 'lantern', tagline: 'Sep · Mid-Autumn Festival' },
  { year: 2027, month: 9, day: 15, before: 1, after: 2, id: 'lantern', tagline: 'Sep · Mid-Autumn Festival' },
  { year: 2028, month: 10, day: 3, before: 1, after: 2, id: 'lantern', tagline: 'Oct · Mid-Autumn Festival' },
  { year: 2029, month: 9, day: 22, before: 1, after: 2, id: 'lantern', tagline: 'Sep · Mid-Autumn Festival' },
  { year: 2030, month: 9, day: 12, before: 1, after: 2, id: 'lantern', tagline: 'Sep · Mid-Autumn Festival' },
];

/** Exact Anonymous Gregorian Computus for Western Easter Sunday (works for any year). */
export function getEasterMonthDay(year: number): [number, number] {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return [month, day];
}

function isEasterWindow(now: Date): boolean {
  const y = now.getFullYear();
  const [em, ed] = getEasterMonthDay(y);
  const todayUtc = Date.UTC(y, now.getMonth(), now.getDate());
  const easterUtc = Date.UTC(y, em - 1, ed);
  const diff = Math.round((todayUtc - easterUtc) / 86400_000);
  return diff >= -1 && diff <= 1;
}

function matchLunarList(now: Date, list: LunarEventEntry[]): { id: FestivalId; tagline: string } | null {
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const d = now.getDate();
  const todayUtc = Date.UTC(y, m - 1, d);
  for (const e of list) {
    if (e.year !== y) continue;
    const targetUtc = Date.UTC(e.year, e.month - 1, e.day);
    const diffDays = Math.round((todayUtc - targetUtc) / 86400_000);
    if (diffDays >= -e.before && diffDays <= e.after) {
      return { id: e.id, tagline: e.tagline };
    }
  }
  return null;
}

function isUsThanksgivingWindow(now: Date): boolean {
  if (now.getMonth() + 1 !== 11) return false;
  const firstOfNov = new Date(now.getFullYear(), 10, 1);
  const firstThuOffset = (4 - firstOfNov.getDay() + 7) % 7;
  const fourthThu = 1 + firstThuOffset + 21;
  const d = now.getDate();
  return d >= fourthThu - 1 && d <= fourthThu + 1;
}

function resolveFixedPeak(now: Date): { id: FestivalId; tagline: string } | null {
  const m = now.getMonth() + 1;
  const d = now.getDate();

  if ((m === 12 && d === 31) || (m === 1 && d <= 3)) {
    return { id: 'newyear', tagline: 'Dec 31–Jan 3 · New Year Fireworks' };
  }
  if (m === 1 && d === 13) {
    return { id: 'sankranti', tagline: 'Jan 13 · Lohri Bonfire' };
  }
  if (m === 1 && (d === 14 || d === 15)) {
    return { id: 'sankranti', tagline: 'Jan 14–15 · Makar Sankranti & Pongal' };
  }
  if (m === 1 && d === 16) {
    return { id: 'sankranti', tagline: 'Jan 16 · Mattu & Kaanum Pongal' };
  }
  if (m === 1 && d >= 24 && d <= 27) {
    return { id: 'freedom', tagline: 'Jan 26 · Republic Day' };
  }
  if (m === 2 && (d === 13 || d === 14)) {
    return { id: 'valentine', tagline: "Feb 14 · Valentine's Rose" };
  }
  if (m === 4 && (d === 13 || d === 14)) {
    return { id: 'baisakhi', tagline: 'Apr 13–14 · Baisakhi, Vishu & Puthandu' };
  }
  if (m === 4 && d === 15) {
    return { id: 'baisakhi', tagline: 'Apr 15 · Pohela Boishakh & Bohag Bihu' };
  }
  if (m === 4 && d === 22) {
    return { id: 'solstice', tagline: 'Apr 22 · Earth Day' };
  }
  if (m === 6 && d >= 20 && d <= 22) {
    return { id: 'solstice', tagline: 'Jun 21 · Summer Solstice' };
  }
  if (m === 8 && d >= 13 && d <= 17) {
    return { id: 'freedom', tagline: 'Aug 15 · Independence Day' };
  }
  if (m === 10 && d === 2) {
    return { id: 'freedom', tagline: 'Oct 2 · Gandhi Jayanti' };
  }
  if (m === 12 && d >= 20 && d <= 26) {
    return { id: 'christmas', tagline: 'Dec 25 · Christmas & Frost' };
  }
  return null;
}

function resolveSeasonalBaseline(now: Date): { id: FestivalId; tagline: string } {
  const m = now.getMonth() + 1;
  const d = now.getDate();
  if (m === 12 || m === 1) {
    if (m === 12 && d === 21) return { id: 'christmas', tagline: 'Dec 21 · Winter Solstice' };
    return { id: 'christmas', tagline: m === 12 ? 'Dec · Frost & Evergreen' : 'Jan · Winter Frost' };
  }
  if (m >= 2 && m <= 4) {
    return { id: 'spring', tagline: 'Spring · Petals & Warm Sun' };
  }
  if (m === 5 || m === 6) {
    return { id: 'solstice', tagline: 'Summer · Sunlit Gold' };
  }
  if (m >= 7 && m <= 9) {
    return { id: 'lantern', tagline: 'Monsoon · Sky Lanterns' };
  }
  if (isUsThanksgivingWindow(now)) {
    return { id: 'lantern', tagline: 'Nov · Harvest & Gratitude' };
  }
  return { id: 'lantern', tagline: 'Autumn · Warm Kandeel' };
}

export function resolveAutoFestivalDetail(now: Date = new Date()): { id: FestivalId; tagline: string } {
  const fixed = resolveFixedPeak(now);
  if (fixed) return fixed;

  const lunarPrimary = matchLunarList(now, LUNAR_HIGH_PRIORITY);
  if (lunarPrimary) return lunarPrimary;

  const m = now.getMonth() + 1;
  const d = now.getDate();
  if (m === 10 && d >= 29 && d <= 31) {
    return { id: 'halloween', tagline: 'Oct 31 · All Hallows Eve' };
  }

  const lunarSecondary = matchLunarList(now, LUNAR_SECONDARY);
  if (lunarSecondary) return lunarSecondary;

  if (isEasterWindow(now)) {
    return { id: 'spring', tagline: 'Spring · Easter & Blossoms' };
  }

  return resolveSeasonalBaseline(now);
}

export function resolveAutoFestival(now: Date = new Date()): FestivalId {
  return resolveAutoFestivalDetail(now).id;
}

export function getFestivalSpec(id?: string | null): FestivalSpec {
  if (id && id in FESTIVALS) return FESTIVALS[id as FestivalId];
  return FESTIVALS[resolveAutoFestival()];
}

export function getFestivalTagline(id: FestivalId, now: Date = new Date()): string {
  const auto = resolveAutoFestivalDetail(now);
  if (auto.id === id) return auto.tagline;

  if (id === 'freedom') {
    const m = now.getMonth() + 1;
    if (m === 1) return 'Jan 26 · Republic Day';
    if (m === 8) return 'Aug 15 · Independence Day';
    if (m === 10) return 'Oct 2 · Gandhi Jayanti';
  }
  return FESTIVALS[id].tagline;
}

/**
 * Resolves the effective active festival on the client, supporting non-persistent
 * QA URL parameters (`?festival=<id>` or `?festiveDate=YYYY-MM-DD`).
 */
export function resolveActiveFestivalContext(
  search: string = typeof window !== 'undefined' ? window.location.search : '',
  now: Date = new Date()
): { id: FestivalId; tagline: string; date: Date; isPreview: boolean } {
  if (search) {
    const params = new URLSearchParams(search);
    const fParam = params.get('festival');
    if (fParam && fParam in FESTIVALS) {
      const id = fParam as FestivalId;
      return { id, tagline: getFestivalTagline(id, now), date: now, isPreview: true };
    }
    const dParam = params.get('festiveDate');
    if (dParam && /^\d{4}-\d{2}-\d{2}$/.test(dParam)) {
      const [yy, mm, dd] = dParam.split('-').map(Number);
      const dt = new Date(yy, mm - 1, dd);
      if (!Number.isNaN(dt.getTime())) {
        const res = resolveAutoFestivalDetail(dt);
        return { id: res.id, tagline: res.tagline, date: dt, isPreview: true };
      }
    }
  }
  const res = resolveAutoFestivalDetail(now);
  return { id: res.id, tagline: res.tagline, date: now, isPreview: false };
}

/**
 * Compact serialized payload embedded in BaseLayout.astro <head> so pre-paint resolution
 * matches resolveAutoFestival() with zero code duplication.
 */
export function getPrepaintCalendarData() {
  const toCompact = (e: LunarEventEntry) => [e.year, e.month, e.day, e.before, e.after, e.id];
  return {
    pickerEnabled: ENABLE_FESTIVAL_PICKER,
    validIds: Object.keys(FESTIVALS) as FestivalId[],
    lunarHigh: LUNAR_HIGH_PRIORITY.map(toCompact),
    lunarSecondary: LUNAR_SECONDARY.map(toCompact),
  };
}
