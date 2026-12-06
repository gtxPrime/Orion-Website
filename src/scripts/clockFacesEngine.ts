/**
 * Shared live Clock Faces metadata & ticking / morphText / scale-to-fit engine.
 * Used identically by homepage 05-time.astro and /docs DocPlayground.
 */
import { setMorph } from './morphText';

export interface OrionFaceDef {
  id: 'rings' | 'editorial' | 'flip' | 'neon' | 'hand' | 'masthead' | 'sunmoon' | 'sentence';
  name: string;
  group: string;
  size?: '' | 'tall' | 'wide';
}

export const ORION_CLOCK_FACES: OrionFaceDef[] = [
  { id: 'rings', name: 'Minimal rings', group: 'H · M · S', size: 'tall' },
  { id: 'editorial', name: 'Editorial', group: 'Words', size: '' },
  { id: 'flip', name: 'Flip', group: 'Mechanical', size: 'wide' },
  { id: 'neon', name: 'Neon', group: 'Glow', size: '' },
  { id: 'hand', name: 'Handwritten', group: 'Words', size: '' },
  { id: 'masthead', name: 'Masthead', group: 'Elegant', size: '' },
  { id: 'sunmoon', name: 'Sun & Moon', group: 'Sky', size: 'wide' },
  { id: 'sentence', name: 'Sentence', group: 'Words', size: '' },
];

export const CURATED_FACE_INDICES = [0, 2, 3, 5, 6, 7, 8, 14, 15, 16, 17, 18, 19, 20, 21, 23, 24, 25] as const;
export const CURATED_FACE_RENDERS = CURATED_FACE_INDICES.map((i) => `/faces/face-${String(i).padStart(2, '0')}.webp`);

const ONES = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const TEENS = ['ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty'];
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

const words = (n: number): string => {
  if (n < 10) return ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][n];
  if (n < 20) return TEENS[n - 10];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o ? `${TENS[t]}-${words(o)}` : TENS[t];
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const two = (n: number) => String(n).padStart(2, '0');

function sentence(now: Date): [string, string] {
  const h = now.getHours() % 12 || 12;
  const next = (h % 12) + 1;
  const m = now.getMinutes();
  if (m === 0) return ["it's exactly", `${ONES[h]} o'clock`];
  if (m === 15) return ["it's quarter past", ONES[h]];
  if (m === 30) return ["it's half past", ONES[h]];
  if (m === 45) return ["it's quarter to", ONES[next]];
  if (m < 30) return [`it's ${words(m)} past`, ONES[h]];
  return [`it's ${words(60 - m)} to`, ONES[next]];
}

function phrase(now: Date): string {
  const h = now.getHours() % 12 || 12;
  const next = (h % 12) + 1;
  const m = now.getMinutes();
  if (m === 0) return `${ONES[h]} o'clock`;
  if (m === 15) return `quarter past ${ONES[h]}`;
  if (m === 30) return `half past ${ONES[h]}`;
  if (m === 45) return `quarter to ${ONES[next]}`;
  if (m < 30) return `${words(m)} past ${ONES[h]}`;
  return `${words(60 - m)} to ${ONES[next]}`;
}

function partOfDay(now: Date): string {
  const h = now.getHours();
  if (h >= 5 && h <= 11) return 'in the morning';
  if (h >= 12 && h <= 16) return 'in the afternoon';
  if (h >= 17 && h <= 20) return 'in the evening';
  return 'at night';
}

export function initClockFaces(container: HTMLElement, observeEl?: HTMLElement | null) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const is24h = (() => {
    try {
      return !new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hour12;
    } catch {
      return false;
    }
  })();

  const morphs = Array.from(container.querySelectorAll<HTMLElement>('[data-morph]'));
  const texts = Array.from(container.querySelectorAll<HTMLElement>('[data-text]'));
  const sunOrbs = Array.from(container.querySelectorAll<SVGGElement>('[data-sun-orb]'));
  const sunBodies = Array.from(container.querySelectorAll<SVGGElement>('[data-sun-body]'));
  const moonBodies = Array.from(container.querySelectorAll<SVGGElement>('[data-moon-body]'));
  const sunProgresses = Array.from(container.querySelectorAll<SVGPathElement>('[data-sun-progress]'));
  const rings = Array.from(container.querySelectorAll<SVGCircleElement>('[data-ring]'));
  const flips = Array.from(container.querySelectorAll<HTMLElement>('[data-flip]'));
  const fits = Array.from(container.querySelectorAll<HTMLElement>('[data-face-fit]'));
  let flipsReady = false;

  function render(now: Date) {
    const H = now.getHours();
    const M = now.getMinutes();
    const h12 = H % 12 || 12;
    const hh = is24h ? two(H) : two(h12);
    const hm = `${hh}:${two(M)}`;
    const ampm = H < 12 ? 'AM' : 'PM';
    const day = DAYS[now.getDay()];
    const month = MONTHS[now.getMonth()];
    const [lead, main] = sentence(now);
    const start = new Date(now.getFullYear(), 0, 0);
    const dayOfYear = Math.floor((now.getTime() - start.getTime()) / 86400000);

    const values: Record<string, string> = {
      hm,
      hh,
      mm: two(M),
      'sent-main': `${main}.`,
      hand: phrase(now),
      ss: `:${two(now.getSeconds())}`,
    };
    morphs.forEach((el) => {
      const v = values[el.dataset.morph || ''];
      if (v !== undefined) setMorph(el, v);
    });

    const textValues: Record<string, string> = {
      'ed-day': cap(day),
      'hand-day': cap(day),
      'neon-sub': `${is24h ? '' : `${ampm.toLowerCase()} · `}${day}`,
      'flip-date': `${day.slice(0, 3).toUpperCase()} ${now.getDate()} ${month.slice(0, 3).toUpperCase()}`,
      'ed-meta': `${is24h ? '' : `${ampm} · `}${now.getDate()} ${cap(month)}`,
      ampm: is24h ? '' : ampm,
      'long-date': `${cap(day)}, ${now.getDate()} ${cap(month)}`,
      'mast-kicker': `NO. ${dayOfYear}  ·  ${day.toUpperCase()} EDITION`,
      'short-date': `${now.getDate()} ${month.slice(0, 3).toUpperCase()}`,
      'sent-lead': lead,
      'sent-tail': `${partOfDay(now)}, ${day}`,
    };
    texts.forEach((el) => {
      const v = textValues[el.dataset.text || ''];
      if (v !== undefined && el.textContent !== v) el.textContent = v;
    });

    if (rings.length) {
      const S = now.getSeconds();
      const fr: Record<string, number> = { s: S / 60, m: (M + S / 60) / 60, h: ((H % 12) + M / 60) / 12 };
      rings.forEach((r) => {
        const f = Math.max(0.004, fr[r.dataset.ring || 's']);
        const prev = parseFloat(r.dataset.f || '0');
        r.style.transition = f < prev ? 'none' : '';
        r.dataset.f = String(f);
        r.setAttribute('stroke-dasharray', `${(f * 100).toFixed(2)} 100`);
      });
    }

    if (flips.length) {
      const digits: Record<string, string> = {
        h0: hh[0], h1: hh[1], m0: two(M)[0], m1: two(M)[1],
        s0: two(now.getSeconds())[0], s1: two(now.getSeconds())[1],
      };
      flips.forEach((c) => {
        const v = digits[c.dataset.flip || ''];
        if (v === undefined || c.textContent === v) return;
        c.textContent = v;
        if (!flipsReady || reduced) return;
        c.classList.remove('is-flipping');
        void c.offsetWidth;
        c.classList.add('is-flipping');
        if (!c.dataset.flip!.startsWith('s')) {
          c.classList.add('is-hot');
          window.setTimeout(() => c.classList.remove('is-hot'), 1600);
        }
      });
      flipsReady = true;
    }

    if (sunOrbs.length && sunProgresses.length) {
      const mins = H * 60 + M;
      const isDay = mins >= 360 && mins < 1080;
      const t = (isDay ? mins - 360 : (mins - 1080 + 1440) % 1440) / 720;
      const a = Math.PI * t;
      const x = 110 - 82 * Math.cos(a);
      const y = 106 - 82 * Math.sin(a);
      sunOrbs.forEach((orb) => orb.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})`));
      sunProgresses.forEach((pr) => pr.setAttribute('stroke-dasharray', `${(t * 100).toFixed(2)} 100`));
      sunBodies.forEach((b) => (b.style.display = isDay ? '' : 'none'));
      moonBodies.forEach((b) => (b.style.display = isDay ? 'none' : ''));
    }
  }

  function fitAll() {
    fits.forEach((el) => {
      const stage = el.parentElement;
      if (!stage) return;
      const cs = getComputedStyle(stage);
      const sw = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const sh = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (!w || !h || sw <= 0 || sh <= 0) return;
      const k = Math.max(0.4, Math.min(sw / w, sh / h, 1.7));
      el.style.setProperty('--fit', k.toFixed(3));
    });
  }

  const fitRo = new ResizeObserver(() => fitAll());
  fits.forEach((el) => el.parentElement && fitRo.observe(el.parentElement));
  document.fonts?.ready.then(fitAll);
  fitAll();

  let timer = 0;
  let running = false;
  function tick() {
    render(new Date());
    timer = window.setTimeout(tick, 1000 - (Date.now() % 1000) + 8);
  }
  function startClocks() {
    if (running || document.hidden) return;
    running = true;
    tick();
  }
  function stopClocks() {
    running = false;
    window.clearTimeout(timer);
  }

  render(new Date());
  let visible = false;
  const io = new IntersectionObserver(
    (entries) => {
      visible = entries.some((e) => e.isIntersecting);
      if (visible) startClocks();
      else stopClocks();
    },
    { rootMargin: '200px 0px' }
  );
  io.observe(observeEl || container);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopClocks();
    else if (visible) startClocks();
  });

  if (!reduced && window.matchMedia('(pointer: fine)').matches) {
    container.querySelectorAll<HTMLElement>('[data-tilt-card]').forEach((card) => {
      let raf = 0;
      card.addEventListener('pointermove', (e) => {
        if (raf) return;
        raf = requestAnimationFrame(() => {
          raf = 0;
          const r = card.getBoundingClientRect();
          const nx = (e.clientX - r.left) / r.width - 0.5;
          const ny = (e.clientY - r.top) / r.height - 0.5;
          card.style.setProperty('--ry', `${(nx * 9).toFixed(2)}deg`);
          card.style.setProperty('--rx', `${(-ny * 7).toFixed(2)}deg`);
        });
      });
      card.addEventListener('pointerleave', () => {
        card.style.setProperty('--ry', '0deg');
        card.style.setProperty('--rx', '0deg');
      });
    });
  }

  return { fitAll, renderNow: () => render(new Date()) };
}
