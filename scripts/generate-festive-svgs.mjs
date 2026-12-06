import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../public/festive');

fs.mkdirSync(OUT_DIR, { recursive: true });

function svgDoc(vb, body, defs = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" fill="none">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
}

const ASSETS = {
  // 1. MAKAR SANKRANTI / LOHRI / PONGAL
  sankranti: {
    garland: svgDoc(
      '0 0 84 14',
      `<path d="M0 3 Q21 8 42 3 Q63 8 84 3" stroke="#E2E8F0" stroke-opacity="0.55" stroke-width="1" stroke-dasharray="3 2"/>
       <circle cx="21" cy="5.5" r="1.4" fill="#FBBF24"/>
       <circle cx="63" cy="5.5" r="1.4" fill="#FBBF24"/>
       <g transform="translate(42,7) rotate(-14)">
         <polygon points="0,-5 4.5,0 0,5 -4.5,0" fill="#F97316" stroke="#FDE68A" stroke-width="0.7"/>
         <polygon points="0,5 -2,8 2,8" fill="#38BDF8"/>
       </g>
       <g transform="translate(8,6) rotate(12)">
         <polygon points="0,-4 3.6,0 0,4 -3.6,0" fill="#38BDF8" stroke="#F8FAFC" stroke-width="0.6"/>
       </g>`
    ),
    left: svgDoc(
      '0 0 64 48',
      `<path d="M4 46 C14 38, 16 29, 25 23" stroke="#F8FAFC" stroke-opacity="0.7" stroke-width="1.1" stroke-dasharray="2.5 2"/>
       <circle cx="9" cy="41" r="1.4" fill="#FBBF24"/>
       <circle cx="16" cy="32" r="1.2" fill="#FB7185"/>
       <g transform="translate(34,20) rotate(-18)">
         <polygon points="0,-16 14,-1 0,15 -14,-1" fill="url(#sk-k1)" stroke="#FEF3C7" stroke-width="1"/>
         <polygon points="0,-16 14,-1 0,15" fill="#FBBF24" fill-opacity="0.22"/>
         <path d="M0,-15 L0,14 M-13,-1 Q0,-6 13,-1" stroke="#FFFBEB" stroke-opacity="0.65" stroke-width="0.9"/>
         <polygon points="0,15 -4.5,21 4.5,21" fill="#38BDF8" stroke="#FEF3C7" stroke-width="0.7"/>
       </g>`,
      `<linearGradient id="sk-k1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FB7185"/><stop offset="55%" stop-color="#F97316"/><stop offset="100%" stop-color="#FBBF24"/></linearGradient>`
    ),
    right: svgDoc(
      '0 0 64 48',
      `<path d="M12 44 A22 22 0 0 1 56 44 Z" fill="url(#sk-sun)" fill-opacity="0.88"/>
       <g stroke="#FBBF24" stroke-width="1.2" stroke-linecap="round">
         <line x1="34" y1="14" x2="34" y2="8"/><line x1="20" y1="19" x2="16" y2="14"/>
         <line x1="48" y1="19" x2="52" y2="14"/><line x1="11" y1="30" x2="5" y2="28"/>
         <line x1="57" y1="30" x2="62" y2="28"/>
       </g>
       <g transform="translate(45,28) rotate(14)">
         <rect x="-8" y="-9" width="16" height="18" rx="2.5" fill="#38BDF8" fill-opacity="0.9" stroke="#F8FAFC" stroke-width="1"/>
         <line x1="-8" y1="-4" x2="8" y2="-2" stroke="#FDE047" stroke-width="1.2"/>
         <line x1="-8" y1="1" x2="8" y2="3" stroke="#F8FAFC" stroke-width="1.2"/>
         <line x1="-8" y1="5" x2="8" y2="7" stroke="#FB7185" stroke-width="1.2"/>
         <line x1="0" y1="-13" x2="0" y2="13" stroke="#B45309" stroke-width="2"/>
       </g>`,
      `<radialGradient id="sk-sun" cx="50%" cy="95%" r="80%"><stop offset="0%" stop-color="#FEF08A"/><stop offset="55%" stop-color="#F97316"/><stop offset="100%" stop-color="#EA580C" stop-opacity="0.15"/></radialGradient>`
    ),
    panel: svgDoc(
      '0 0 260 56',
      `<path d="M74 52 A56 56 0 0 1 186 52 Z" fill="url(#sk-psun)" fill-opacity="0.35"/>
       <path d="M84 52 A46 46 0 0 1 176 52" stroke="#FBBF24" stroke-opacity="0.55" stroke-width="1.1" stroke-dasharray="3 3"/>
       <path d="M18 52 C48 44, 62 31, 78 24" stroke="#F8FAFC" stroke-opacity="0.5" stroke-width="1" stroke-dasharray="2.5 2.5"/>
       <g transform="translate(82,22) rotate(-18)">
         <polygon points="0,-16 13,-1 0,14 -13,-1" fill="url(#sk-pk1)" stroke="#FEF3C7" stroke-width="1"/>
         <path d="M0,-15 L0,13 M-12,-1 Q0,-6 12,-1" stroke="#FFFBEB" stroke-opacity="0.6" stroke-width="0.9"/>
         <polygon points="0,14 -4,20 4,20" fill="#38BDF8"/>
       </g>
       <g transform="translate(154,19) rotate(16)">
         <polygon points="0,-12 10,-1 0,11 -10,-1" fill="url(#sk-pk2)" stroke="#F8FAFC" stroke-width="0.9"/>
         <path d="M0,-11 L0,10 M-9,-1 Q0,-5 9,-1" stroke="#F8FAFC" stroke-opacity="0.55" stroke-width="0.8"/>
         <polygon points="0,11 -3,16 3,16" fill="#FBBF24"/>
       </g>
       <g transform="translate(216,32)">
         <path d="M-12 6 C-16 14, -10 20, 0 20 C10 20, 16 14, 12 6 L9 1 L-9 1 Z" fill="#C2410C" stroke="#FDBA74" stroke-width="1.1"/>
         <ellipse cx="0" cy="1" rx="9.5" ry="2.6" fill="#FEF3C7"/>
         <path d="M-4 2 C-5 7, -2 9, -1 5 C2 10, 5 7, 4 2" fill="#FFFBEB"/>
         <line x1="16" y1="20" x2="22" y2="-10" stroke="#4ADE80" stroke-width="1.8" stroke-linecap="round"/>
         <path d="M21 -4 Q28 -9 31 -4 M20 2 Q28 -2 32 3" stroke="#22C55E" stroke-width="1.2" stroke-linecap="round"/>
       </g>`,
      `<radialGradient id="sk-psun" cx="50%" cy="100%" r="85%"><stop offset="0%" stop-color="#FDE047"/><stop offset="100%" stop-color="#F97316" stop-opacity="0"/></radialGradient>
       <linearGradient id="sk-pk1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FB7185"/><stop offset="100%" stop-color="#F97316"/></linearGradient>
       <linearGradient id="sk-pk2" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#38BDF8"/><stop offset="100%" stop-color="#6366F1"/></linearGradient>`
    ),
    footer: svgDoc(
      '0 0 220 64',
      `<path d="M38 60 A72 72 0 0 1 182 60" stroke="#FBBF24" stroke-opacity="0.45" stroke-width="1.2" stroke-dasharray="4 3"/>
       <path d="M62 60 A48 48 0 0 1 158 60 Z" fill="url(#sk-fsun)" fill-opacity="0.32"/>
       <g transform="translate(70,26) rotate(-16)">
         <polygon points="0,-16 13,-1 0,14 -13,-1" fill="#F97316" stroke="#FEF3C7" stroke-width="1"/>
         <path d="M0,-15 L0,13 M-12,-1 Q0,-6 12,-1" stroke="#FFFBEB" stroke-opacity="0.6" stroke-width="0.9"/>
         <polygon points="0,14 -4,20 4,20" fill="#FBBF24"/>
       </g>
       <g transform="translate(118,17) rotate(8)">
         <polygon points="0,-13 11,-1 0,12 -11,-1" fill="#38BDF8" stroke="#F8FAFC" stroke-width="1"/>
         <polygon points="0,12 -3.5,17 3.5,17" fill="#FB7185"/>
       </g>
       <g transform="translate(160,30) rotate(20)">
         <polygon points="0,-11 9,-1 0,10 -9,-1" fill="#FBBF24" stroke="#FFFBEB" stroke-width="0.9"/>
         <polygon points="0,10 -3,14 3,14" fill="#F97316"/>
       </g>`,
      `<radialGradient id="sk-fsun" cx="50%" cy="100%" r="90%"><stop offset="0%" stop-color="#FDE047"/><stop offset="100%" stop-color="#F97316" stop-opacity="0"/></radialGradient>`
    ),
  },

  // 2. BAISAKHI / VISHU / PUTHANDU / POHELA BOISHAKH / BOHAG BIHU
  baisakhi: {
    garland: svgDoc(
      '0 0 72 14',
      `<path d="M0 2 L72 2" stroke="#F59E0B" stroke-opacity="0.45" stroke-width="1"/>
       <polygon points="18,2 25,7 18,12 11,7" fill="#F59E0B" fill-opacity="0.88" stroke="#FEF08A" stroke-width="0.7"/>
       <circle cx="18" cy="7" r="1.5" fill="#BE123C"/>
       <polygon points="54,2 61,7 54,12 47,7" fill="#10B981" fill-opacity="0.85" stroke="#FEF08A" stroke-width="0.7"/>
       <circle cx="54" cy="7" r="1.5" fill="#FDE047"/>
       <circle cx="36" cy="5" r="1.4" fill="#FBBF24"/>`
    ),
    left: svgDoc(
      '0 0 64 48',
      `<g stroke="#FBBF24" stroke-width="1.1" stroke-linecap="round">
         <path d="M16 44 Q28 24 44 8"/>
         <path d="M22 44 Q34 28 50 16"/>
         <line x1="44" y1="8" x2="48" y2="3"/><line x1="39" y1="13" x2="42" y2="7"/>
       </g>
       <g fill="url(#bk-w)">
         <ellipse cx="41" cy="12" rx="4.2" ry="2.2" transform="rotate(-48 41 12)"/>
         <ellipse cx="36" cy="18" rx="4.4" ry="2.2" transform="rotate(-48 36 18)"/>
         <ellipse cx="31" cy="24" rx="4.4" ry="2.2" transform="rotate(-48 31 24)"/>
         <ellipse cx="45" cy="16" rx="4.2" ry="2.2" transform="rotate(-12 45 16)"/>
         <ellipse cx="40" cy="22" rx="4.4" ry="2.2" transform="rotate(-12 40 22)"/>
         <ellipse cx="35" cy="28" rx="4.4" ry="2.2" transform="rotate(-12 35 28)"/>
       </g>
       <path d="M16 32 C10 24, 14 14, 22 10 C24 19, 21 28, 16 32 Z" fill="#10B981" fill-opacity="0.88" stroke="#A7F3D0" stroke-width="0.8"/>`,
      `<linearGradient id="bk-w" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FEF08A"/><stop offset="100%" stop-color="#D97706"/></linearGradient>`
    ),
    right: svgDoc(
      '0 0 64 48',
      `<g transform="translate(34,26) rotate(-14)">
         <rect x="-15" y="-9" width="30" height="18" rx="5" fill="url(#bk-d)" stroke="#FEF08A" stroke-width="1"/>
         <ellipse cx="-14" cy="0" rx="3" ry="8.5" fill="#FEF3C7"/>
         <ellipse cx="14" cy="0" rx="3" ry="8.5" fill="#FEF3C7"/>
         <path d="M-11 -8 L-5 8 L1 -8 L7 8 L11 -8" stroke="#FEF08A" stroke-width="1" stroke-linejoin="round"/>
       </g>
       <circle cx="14" cy="14" r="3.2" fill="#FDE047"/>
       <circle cx="20" cy="18" r="2.6" fill="#FBBF24"/>
       <circle cx="13" cy="21" r="2.2" fill="#FEF08A"/>`,
      `<linearGradient id="bk-d" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#F59E0B"/><stop offset="100%" stop-color="#9A3412"/></linearGradient>`
    ),
    panel: svgDoc(
      '0 0 260 56',
      `<path d="M88 52 A42 42 0 0 1 172 52" stroke="#FDE047" stroke-opacity="0.55" stroke-width="1.2" stroke-dasharray="3 3"/>
       <circle cx="130" cy="36" r="14" stroke="#FBBF24" stroke-width="1.2" stroke-dasharray="2 3"/>
       <path d="M130 22 C134 29, 134 33, 130 36 C126 33, 126 29, 130 22 Z M130 50 C134 43, 134 39, 130 36 C126 39, 126 43, 130 50 Z M116 36 C123 32, 127 32, 130 36 C127 40, 123 40, 116 36 Z M144 36 C137 32, 133 32, 130 36 C133 40, 137 40, 144 36 Z" fill="#FB7185" fill-opacity="0.9" stroke="#FEF08A" stroke-width="0.7"/>
       <circle cx="130" cy="36" r="3" fill="#FDE047"/>
       <g stroke="#FBBF24" stroke-width="1.1" stroke-linecap="round">
         <path d="M22 50 Q42 28 70 16"/>
         <path d="M238 50 Q218 28 190 16"/>
       </g>
       <g fill="#FDE047">
         <ellipse cx="60" cy="20" rx="4" ry="2" transform="rotate(-24 60 20)"/>
         <ellipse cx="52" cy="25" rx="4" ry="2" transform="rotate(-24 52 25)"/>
         <ellipse cx="200" cy="20" rx="4" ry="2" transform="rotate(24 200 20)"/>
         <ellipse cx="208" cy="25" rx="4" ry="2" transform="rotate(24 208 25)"/>
       </g>`
    ),
    footer: svgDoc(
      '0 0 220 64',
      `<circle cx="110" cy="32" r="24" stroke="#FBBF24" stroke-opacity="0.65" stroke-width="1.2" stroke-dasharray="3 3"/>
       <circle cx="110" cy="32" r="16" stroke="#10B981" stroke-opacity="0.65" stroke-width="1.1"/>
       <path d="M110 12 L114 26 L128 32 L114 38 L110 52 L106 38 L92 32 L106 26 Z" fill="#F59E0B" fill-opacity="0.88" stroke="#FEF08A" stroke-width="0.9"/>
       <circle cx="110" cy="32" r="4" fill="#FEF08A"/>
       <path d="M56 50 Q76 30 88 22 M164 50 Q144 30 132 22" stroke="#FDE047" stroke-width="1.3" stroke-linecap="round"/>
       <circle cx="74" cy="28" r="3" fill="#FBBF24"/><circle cx="146" cy="28" r="3" fill="#FBBF24"/>`
    ),
  },

  // 3. NAVRATRI / DURGA PUJA / DUSSEHRA
  navratri: {
    garland: svgDoc(
      '0 0 64 14',
      `<path d="M0 1 Q16 13 32 1 Q48 13 64 1" fill="#EC4899" fill-opacity="0.22" stroke="#FBBF24" stroke-width="1.1"/>
       <polygon points="16,3 20,7 16,11 12,7" fill="#E0F2FE" stroke="#FBBF24" stroke-width="0.8"/>
       <polygon points="48,3 52,7 48,11 44,7" fill="#E0F2FE" stroke="#FBBF24" stroke-width="0.8"/>
       <circle cx="32" cy="4" r="1.5" fill="#FBBF24"/>`
    ),
    left: svgDoc(
      '0 0 64 48',
      `<g transform="translate(32,26)">
         <rect x="-18" y="-2.4" width="36" height="4.8" rx="2.4" transform="rotate(-32)" fill="url(#nv-st1)" stroke="#FEF08A" stroke-width="0.8"/>
         <rect x="-18" y="-2.4" width="36" height="4.8" rx="2.4" transform="rotate(32)" fill="url(#nv-st2)" stroke="#FEF08A" stroke-width="0.8"/>
         <circle cx="-12" cy="10" r="2.2" fill="#FBBF24"/>
         <circle cx="12" cy="10" r="2.2" fill="#FBBF24"/>
         <circle cx="0" cy="0" r="2" fill="#FFFBEB"/>
       </g>`,
      `<linearGradient id="nv-st1" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#EC4899"/><stop offset="50%" stop-color="#FBBF24"/><stop offset="100%" stop-color="#A855F7"/></linearGradient>
       <linearGradient id="nv-st2" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#F97316"/><stop offset="50%" stop-color="#FDE047"/><stop offset="100%" stop-color="#EC4899"/></linearGradient>`
    ),
    right: svgDoc(
      '0 0 64 48',
      `<circle cx="34" cy="24" r="14" fill="#FBBF24" fill-opacity="0.16"/>
       <path d="M22 22 C16 32, 20 43, 34 43 C48 43, 52 32, 46 22 L43 16 L25 16 Z" fill="url(#nv-pot)" stroke="#FDE047" stroke-width="1.1"/>
       <ellipse cx="34" cy="16" rx="9" ry="2.4" fill="#FEF08A"/>
       <polygon points="28,28 31,24 34,28 31,32" fill="#FEF08A"/>
       <polygon points="34,34 37,30 40,34 37,38" fill="#FEF08A"/>
       <polygon points="39,27 42,23 45,27 42,31" fill="#FEF08A"/>
       <path d="M34 6 C31 11, 31 14, 34 16 C37 14, 37 11, 34 6 Z" fill="#FFFBEB"/>`,
      `<linearGradient id="nv-pot" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#F97316"/><stop offset="100%" stop-color="#9D174D"/></linearGradient>`
    ),
    panel: svgDoc(
      '0 0 260 56',
      `<path d="M92 52 A38 38 0 0 1 168 52" fill="#A855F7" fill-opacity="0.14" stroke="#FBBF24" stroke-opacity="0.55" stroke-width="1.2"/>
       <g transform="translate(130,34)">
         <path d="M-12 -8 C-17 0, -14 14, 0 14 C14 14, 17 0, 12 -8 L9 -13 L-9 -13 Z" fill="url(#nv-pp)" stroke="#FDE047" stroke-width="1.1"/>
         <polygon points="-5,-1 0,-5 5,-1 0,3" fill="#FEF08A"/>
         <path d="M0 -22 C-3 -17, -3 -14, 0 -12 C3 -14, 3 -17, 0 -22 Z" fill="#FFFBEB"/>
       </g>
       <g transform="translate(54,32)">
         <rect x="-15" y="-2" width="30" height="4" rx="2" transform="rotate(-28)" fill="#EC4899" stroke="#FDE047" stroke-width="0.7"/>
         <rect x="-15" y="-2" width="30" height="4" rx="2" transform="rotate(28)" fill="#F97316" stroke="#FDE047" stroke-width="0.7"/>
       </g>
       <polygon points="204,24 209,31 204,38 199,31" fill="#E0F2FE" stroke="#FBBF24" stroke-width="1"/>
       <circle cx="186" cy="26" r="2" fill="#FBBF24"/><circle cx="76" cy="22" r="2" fill="#FBBF24"/>`,
      `<linearGradient id="nv-pp" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#F97316"/><stop offset="100%" stop-color="#BE185D"/></linearGradient>`
    ),
    footer: svgDoc(
      '0 0 220 64',
      `<path d="M68 56 C68 24, 152 24, 152 56" stroke="#FBBF24" stroke-opacity="0.5" stroke-width="1.2"/>
       <path d="M110 14 C118 24, 118 36, 110 46 C102 36, 102 24, 110 14 Z" fill="#EC4899" fill-opacity="0.88" stroke="#FDE047" stroke-width="1"/>
       <path d="M96 22 C104 28, 108 38, 110 46 C100 42, 92 34, 96 22 Z" fill="#A855F7" fill-opacity="0.75" stroke="#FDE047" stroke-width="0.9"/>
       <path d="M124 22 C116 28, 112 38, 110 46 C120 42, 128 34, 124 22 Z" fill="#A855F7" fill-opacity="0.75" stroke="#FDE047" stroke-width="0.9"/>
       <circle cx="110" cy="48" r="3" fill="#FBBF24"/>`
    ),
  },

  // 4. VALENTINE'S BOTANICAL (GLOBAL)
  valentine: {
    garland: svgDoc(
      '0 0 72 14',
      `<path d="M0 4 Q18 10 36 4 Q54 10 72 4" stroke="#FDA4AF" stroke-opacity="0.65" stroke-width="1"/>
       <circle cx="18" cy="7" r="2.2" fill="#E11D48" stroke="#FECDD3" stroke-width="0.7"/>
       <circle cx="54" cy="7" r="2.2" fill="#FB7185" stroke="#FECDD3" stroke-width="0.7"/>
       <circle cx="36" cy="4" r="1.2" fill="#FDE047"/>`
    ),
    left: svgDoc(
      '0 0 64 48',
      `<path d="M14 44 C20 30, 28 24, 34 15" stroke="#FDA4AF" stroke-width="1.2" stroke-linecap="round"/>
       <path d="M22 32 C16 28, 16 22, 22 22 C24 26, 24 29, 22 32 Z" fill="#4ADE80" fill-opacity="0.72"/>
       <path d="M28 25 C34 23, 37 26, 33 30 C30 29, 28 27, 28 25 Z" fill="#4ADE80" fill-opacity="0.65"/>
       <circle cx="36" cy="14" r="7.5" fill="url(#vl-r)" stroke="#FFE4E6" stroke-width="0.9"/>
       <path d="M33 13 C35 10, 39 11, 38 15 C36 17, 33 16, 34 13" stroke="#FFE4E6" stroke-width="1" stroke-linecap="round"/>`,
      `<radialGradient id="vl-r" cx="40%" cy="35%" r="65%"><stop offset="0%" stop-color="#FDA4AF"/><stop offset="100%" stop-color="#E11D48"/></radialGradient>`
    ),
    right: svgDoc(
      '0 0 64 48',
      `<path d="M22 40 A16 16 0 0 1 54 40" stroke="#FDE047" stroke-opacity="0.45" stroke-width="1"/>
       <path d="M38 34 C38 34, 27 26, 27 19 A5.5 5.5 0 0 1 38 17 A5.5 5.5 0 0 1 49 19 C49 26, 38 34, 38 34 Z" fill="url(#vl-h)" stroke="#FFE4E6" stroke-width="1"/>
       <ellipse cx="21" cy="24" rx="4" ry="2.2" transform="rotate(-24 21 24)" fill="#FDA4AF" fill-opacity="0.85"/>`,
      `<linearGradient id="vl-h" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FB7185"/><stop offset="100%" stop-color="#BE123C"/></linearGradient>`
    ),
    panel: svgDoc(
      '0 0 260 56',
      `<path d="M92 52 A38 38 0 0 1 168 52" fill="#E11D48" fill-opacity="0.14" stroke="#FDA4AF" stroke-opacity="0.5" stroke-width="1.1"/>
       <path d="M52 48 C70 30, 96 22, 122 24" stroke="#FDA4AF" stroke-width="1.2" stroke-linecap="round"/>
       <circle cx="124" cy="24" r="6" fill="#E11D48" stroke="#FFE4E6" stroke-width="0.9"/>
       <path d="M138 36 C138 36, 129 29, 129 24 A4.5 4.5 0 0 1 138 22 A4.5 4.5 0 0 1 147 24 C147 29, 138 36, 138 36 Z" fill="#FB7185" fill-opacity="0.9" stroke="#FFE4E6" stroke-width="0.9"/>
       <ellipse cx="182" cy="28" rx="6" ry="3.2" transform="rotate(20 182 28)" fill="#FDA4AF" fill-opacity="0.8"/>
       <circle cx="152" cy="18" r="1.5" fill="#FDE047"/>`
    ),
    footer: svgDoc(
      '0 0 220 64',
      `<path d="M78 56 A32 32 0 0 1 142 56" stroke="#FDA4AF" stroke-opacity="0.55" stroke-width="1.2"/>
       <path d="M110 44 C110 44, 96 33, 96 25 A7 7 0 0 1 110 23 A7 7 0 0 1 124 25 C124 33, 110 44, 110 44 Z" fill="#E11D48" fill-opacity="0.88" stroke="#FFE4E6" stroke-width="1"/>
       <path d="M84 48 C92 38, 100 34, 108 32" stroke="#FDA4AF" stroke-width="1.1"/>`
    ),
  },

  // 5. HALLOWEEN (GLOBAL)
  halloween: {
    garland: svgDoc(
      '0 0 72 14',
      `<path d="M0 3 Q18 7 36 3 Q54 7 72 3" stroke="#A855F7" stroke-opacity="0.55" stroke-width="1"/>
       <path d="M18 4 A4 4 0 1 0 22 10 A3.2 3.2 0 1 1 18 4 Z" fill="#FDE68A"/>
       <circle cx="54" cy="7" r="2.6" fill="#F97316" stroke="#FDE68A" stroke-width="0.6"/>`
    ),
    left: svgDoc(
      '0 0 64 48',
      `<path d="M28 10 A12 12 0 1 0 40 29 A9.5 9.5 0 1 1 28 10 Z" fill="url(#hw-m)"/>
       <path d="M8 42 Q22 30 34 32 M22 33 Q24 24 29 21" stroke="#A855F7" stroke-opacity="0.8" stroke-width="1.2" stroke-linecap="round"/>
       <polygon points="48,14 50,18 54,19 50,20 48,24 46,20 42,19 46,18" fill="#FDE68A"/>`,
      `<linearGradient id="hw-m" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FDE68A"/><stop offset="100%" stop-color="#F97316"/></linearGradient>`
    ),
    right: svgDoc(
      '0 0 64 48',
      `<path d="M34 15 L36 10" stroke="#4ADE80" stroke-width="2" stroke-linecap="round"/>
       <ellipse cx="34" cy="29" rx="13" ry="11" fill="url(#hw-p)" stroke="#FDBA74" stroke-width="1"/>
       <ellipse cx="34" cy="29" rx="6.5" ry="11" fill="none" stroke="#9A3412" stroke-opacity="0.55" stroke-width="0.9"/>
       <polygon points="28,26 31,24 31,28" fill="#FEF08A"/>
       <polygon points="40,26 37,24 37,28" fill="#FEF08A"/>
       <path d="M29 33 Q34 36 39 33" stroke="#FEF08A" stroke-width="1.3" stroke-linecap="round"/>`,
      `<radialGradient id="hw-p" cx="45%" cy="35%" r="65%"><stop offset="0%" stop-color="#FB923C"/><stop offset="100%" stop-color="#C2410C"/></radialGradient>`
    ),
    panel: svgDoc(
      '0 0 260 56',
      `<path d="M90 52 A40 40 0 0 1 170 52" fill="#A855F7" fill-opacity="0.16" stroke="#C084FC" stroke-opacity="0.45" stroke-width="1.1"/>
       <path d="M126 14 A11 11 0 1 0 137 31 A8.5 8.5 0 1 1 126 14 Z" fill="#FDE68A"/>
       <ellipse cx="194" cy="36" rx="12" ry="10" fill="#EA580C" stroke="#FDBA74" stroke-width="1"/>
       <polygon points="189,33 192,31 192,35" fill="#FEF08A"/>
       <polygon points="199,33 196,31 196,35" fill="#FEF08A"/>
       <path d="M36 50 Q58 34 78 36 M54 37 Q58 24 66 20" stroke="#C084FC" stroke-width="1.2" stroke-linecap="round"/>
       <polygon points="74,16 76,20 80,21 76,22 74,26 72,22 68,21 72,20" fill="#FDE68A"/>`
    ),
    footer: svgDoc(
      '0 0 220 64',
      `<path d="M106 14 A14 14 0 1 0 121 36 A11 11 0 1 1 106 14 Z" fill="#FDE68A"/>
       <ellipse cx="148" cy="38" rx="12" ry="10" fill="#F97316" stroke="#FDBA74" stroke-width="1"/>
       <path d="M62 52 Q84 34 98 38" stroke="#A855F7" stroke-width="1.3" stroke-linecap="round"/>
       <polygon points="164,18 166,22 170,23 166,24 164,28 162,24 158,23 162,22" fill="#C084FC"/>`
    ),
  },

  // 6. SUMMER SOLSTICE & EARTH DAY (GLOBAL)
  solstice: {
    garland: svgDoc(
      '0 0 72 14',
      `<path d="M0 10 L72 10" stroke="#FBBF24" stroke-opacity="0.45" stroke-width="1"/>
       <path d="M26 10 A10 10 0 0 1 46 10 Z" fill="#FBBF24" fill-opacity="0.85"/>
       <circle cx="12" cy="7" r="1.5" fill="#2DD4BF"/>
       <circle cx="60" cy="7" r="1.5" fill="#FB923C"/>`
    ),
    left: svgDoc(
      '0 0 64 48',
      `<path d="M12 42 A20 20 0 0 1 52 42 Z" fill="url(#sl-sun)"/>
       <g stroke="#FDE047" stroke-width="1.2" stroke-linecap="round">
         <line x1="32" y1="16" x2="32" y2="9"/><line x1="18" y1="21" x2="13" y2="16"/>
         <line x1="46" y1="21" x2="51" y2="16"/>
       </g>
       <path d="M10 42 Q32 36 54 42" stroke="#2DD4BF" stroke-width="1.4" stroke-linecap="round"/>`,
      `<radialGradient id="sl-sun" cx="50%" cy="100%" r="80%"><stop offset="0%" stop-color="#FEF08A"/><stop offset="100%" stop-color="#F97316"/></radialGradient>`
    ),
    right: svgDoc(
      '0 0 64 48',
      `<circle cx="34" cy="26" r="13" stroke="#FBBF24" stroke-width="1.2"/>
       <ellipse cx="34" cy="26" rx="6" ry="13" stroke="#2DD4BF" stroke-opacity="0.85" stroke-width="1"/>
       <line x1="21" y1="26" x2="47" y2="26" stroke="#FDE047" stroke-opacity="0.8" stroke-width="1"/>
       <circle cx="34" cy="26" r="2.6" fill="#FDE047"/>`
    ),
    panel: svgDoc(
      '0 0 260 56',
      `<path d="M74 52 A56 56 0 0 1 186 52 Z" fill="url(#sl-ps)" fill-opacity="0.32"/>
       <path d="M96 52 A34 34 0 0 1 164 52 Z" fill="#FBBF24" fill-opacity="0.72"/>
       <path d="M26 52 Q92 40 156 52 Q204 42 238 52" stroke="#2DD4BF" stroke-opacity="0.65" stroke-width="1.4" fill="none"/>
       <circle cx="198" cy="28" r="10" stroke="#FDE047" stroke-width="1.1" stroke-dasharray="2 3"/>
       <circle cx="198" cy="28" r="3" fill="#2DD4BF"/>`,
      `<radialGradient id="sl-ps" cx="50%" cy="100%" r="85%"><stop offset="0%" stop-color="#FDE047"/><stop offset="100%" stop-color="#FB923C" stop-opacity="0"/></radialGradient>`
    ),
    footer: svgDoc(
      '0 0 220 64',
      `<path d="M64 56 A46 46 0 0 1 156 56 Z" fill="#FBBF24" fill-opacity="0.38"/>
       <circle cx="110" cy="36" r="16" stroke="#FDE047" stroke-width="1.2" stroke-dasharray="3 3"/>
       <ellipse cx="110" cy="36" rx="7" ry="16" stroke="#2DD4BF" stroke-width="1.1"/>
       <circle cx="110" cy="36" r="3.5" fill="#FEF08A"/>`
    ),
  },

  // 7. CHRISTMAS & WINTER (PINTEREST NORDIC PAPER-CUT)
  christmas: {
    garland: svgDoc(
      '0 0 80 12',
      `<path d="M0 3 Q20 8 40 3 Q60 8 80 3" stroke="#2E7D4F" stroke-opacity="0.55" stroke-width="1.2"/>
       <circle cx="20" cy="5.5" r="1.4" fill="#F3D38C"/>
       <circle cx="60" cy="5.5" r="1.4" fill="#C21E3A"/>`
    ),
    left: svgDoc(
      '0 0 64 48',
      `<path d="M12 36 C15 16, 30 11, 44 21 L47 34 Z" fill="url(#xm-cap)" stroke="#F7FAFF" stroke-opacity="0.5" stroke-width="0.9"/>
       <circle cx="43" cy="15" r="5" fill="#F7FAFF" stroke="#9FBBD8" stroke-width="1"/>
       <rect x="9" y="32" width="40" height="8.5" rx="4.2" fill="#F7FAFF" stroke="#9FBBD8" stroke-width="1"/>
       <path d="M16 33 L16 39 M24 33 L24 39 M32 33 L32 39 M40 33 L40 39" stroke="#CBD5E1" stroke-width="0.9"/>`,
      `<linearGradient id="xm-cap" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#E11D48"/><stop offset="100%" stop-color="#9F1239"/></linearGradient>`
    ),
    right: svgDoc(
      '0 0 64 48',
      `<polygon points="34,11 21,27 47,27" fill="#2E7D4F" stroke="#F7FAFF" stroke-width="0.8"/>
       <polygon points="34,19 18,36 50,36" fill="#166534"/>
       <polygon points="34,27 15,43 53,43" fill="#14532D"/>
       <polygon points="34,2 36,7 41,7 37,10 38.5,14 34,11.5 29.5,14 31,10 27,7 32,7" fill="#F3D38C"/>
       <circle cx="29" cy="31" r="1.8" fill="#C21E3A"/><circle cx="39" cy="35" r="1.8" fill="#F3D38C"/>`
    ),
    panel: svgDoc(
      '0 0 260 56',
      `<polygon points="38,14 23,36 53,36" fill="#2E7D4F"/><polygon points="38,24 19,43 57,43" fill="#14532D"/>
       <polygon points="38,5 40,10 45,10 41,13 42.5,17 38,14.5 33.5,17 35,13 31,10 36,10" fill="#F3D38C"/>
       <polygon points="72,21 60,41 84,41" fill="#1B7A40"/>
       <circle cx="38" cy="33" r="2.2" fill="#C21E3A"/><circle cx="72" cy="33" r="2" fill="#F3D38C"/>
       <path d="M6 44 C32 33, 66 35, 96 41 C128 47, 162 34, 198 40 C224 44, 244 37, 254 43 C256 47, 242 52, 224 48 C194 42, 158 51, 126 46 C90 41, 52 50, 18 47 Z" fill="#F7FAFF" stroke="#9FBBD8" stroke-width="1.1"/>`
    ),
    footer: svgDoc(
      '0 0 220 64',
      `<polygon points="48,18 28,54 68,54" fill="#166534"/><polygon points="92,10 66,54 118,54" fill="#14532D"/>
       <polygon points="134,20 112,54 156,54" fill="#2E7D4F"/>
       <polygon points="92,2 94.5,7.5 100,7.5 95.5,11 97,16 92,13 87,16 88.5,11 84,7.5 89.5,7.5" fill="#F3D38C"/>
       <circle cx="174" cy="24" r="1.8" fill="#F3D38C"/><circle cx="190" cy="34" r="1.4" fill="#F7FAFF"/>`
    ),
  },

  // 8. DIWALI (BRUSHED BRASS DIYAS, LOTUS RANGOLI & MARIGOLD TORAN)
  diwali: {
    garland: svgDoc(
      '0 0 64 14',
      `<path d="M0 1 Q16 11 32 1 Q48 11 64 1" stroke="#FFD166" stroke-width="1.2"/>
       <circle cx="16" cy="6" r="3.4" fill="#FF8A2B" stroke="#FFD166" stroke-width="0.9"/>
       <circle cx="48" cy="6" r="3.4" fill="#F59E0B" stroke="#FFD166" stroke-width="0.9"/>
       <path d="M32 1 C29 5, 29 9, 32 11 C35 9, 35 5, 32 1 Z" fill="#16A34A" stroke="#86EFAC" stroke-width="0.6"/>`
    ),
    left: svgDoc(
      '0 0 64 48',
      `<circle cx="34" cy="18" r="12" fill="#FFD166" fill-opacity="0.24"/>
       <path d="M34 8 C29.5 15.5, 29.5 23, 34 25 C38.5 23, 38.5 15.5, 34 8 Z" fill="#FFF3B0"/>
       <path d="M34 13 C32 17, 32 21, 34 23 C36 21, 36 17, 34 13 Z" fill="#FF8A2B"/>
       <path d="M18 26 L50 26 C47 36, 41 40, 34 40 C27 40, 21 36, 18 26 Z" fill="url(#dw-b)" stroke="#FFD166" stroke-width="1.1"/>
       <ellipse cx="34" cy="26" rx="16" ry="2.6" fill="#FDE68A" fill-opacity="0.35"/>`,
      `<linearGradient id="dw-b" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#F59E0B"/><stop offset="100%" stop-color="#9A3412"/></linearGradient>`
    ),
    right: svgDoc(
      '0 0 64 48',
      `<circle cx="34" cy="26" r="15" stroke="#FFD166" stroke-width="1.1" stroke-dasharray="2.5 2.5"/>
       <path d="M34 12 L37.5 22.5 L48 26 L37.5 29.5 L34 40 L30.5 29.5 L20 26 L30.5 22.5 Z" fill="#FF8A2B" fill-opacity="0.9" stroke="#FFF3B0" stroke-width="0.8"/>
       <path d="M24 16 L34 22 L44 16 L38 26 L44 36 L34 30 L24 36 L30 26 Z" fill="#FB7185" fill-opacity="0.72"/>
       <circle cx="34" cy="26" r="3" fill="#FFF3B0"/>`
    ),
    panel: svgDoc(
      '0 0 260 56',
      `<circle cx="34" cy="20" r="12" fill="#FFD166" fill-opacity="0.24"/>
       <path d="M34 10 C30 17, 30 23, 34 25 C38 23, 38 17, 34 10 Z" fill="#FFF3B0"/>
       <path d="M18 26 L50 26 C47 35, 41 39, 34 39 C27 39, 21 35, 18 26 Z" fill="#C95100" stroke="#FFD166" stroke-width="1.2"/>
       <path d="M56 34 Q130 23 204 34" stroke="#FFD166" stroke-width="2" fill="none"/>
       <circle cx="94" cy="29" r="4.2" fill="#FF8A2B" stroke="#FFD166" stroke-width="0.8"/>
       <circle cx="130" cy="28" r="5" fill="#FB7185" stroke="#FFF3B0" stroke-width="0.9"/>
       <circle cx="166" cy="29" r="4.2" fill="#FF8A2B" stroke="#FFD166" stroke-width="0.8"/>
       <circle cx="226" cy="20" r="12" fill="#FFD166" fill-opacity="0.24"/>
       <path d="M226 10 C222 17, 222 23, 226 25 C230 23, 230 17, 226 10 Z" fill="#FFF3B0"/>
       <path d="M210 26 L242 26 C239 35, 233 39, 226 39 C219 39, 213 35, 210 26 Z" fill="#C95100" stroke="#FFD166" stroke-width="1.2"/>`
    ),
    footer: svgDoc(
      '0 0 240 64',
      `<g transform="translate(0,8)">
         <path d="M32 8 C28 16, 28 23, 32 26 C36 23, 36 16, 32 8 Z" fill="#FFF3B0"/>
         <path d="M14 26 L50 26 C48 37, 40 42, 32 42 C24 42, 16 37, 14 26 Z" fill="#B45309" stroke="#FFD166" stroke-width="1.3"/>
         <path d="M88 6 C84 14, 84 21, 88 24 C92 21, 92 14, 88 6 Z" fill="#FFF3B0"/>
         <path d="M70 24 L106 24 C104 35, 96 40, 88 40 C80 40, 72 35, 70 24 Z" fill="#C95100" stroke="#FFD166" stroke-width="1.3"/>
         <path d="M144 8 C140 16, 140 23, 144 26 C148 23, 148 16, 144 8 Z" fill="#FFF3B0"/>
         <path d="M126 26 L162 26 C160 37, 152 42, 144 42 C136 42, 128 37, 126 26 Z" fill="#B45309" stroke="#FFD166" stroke-width="1.3"/>
         <circle cx="206" cy="26" r="18" stroke="#FFD166" stroke-width="1.3" stroke-dasharray="3 2.5"/>
         <polygon points="206,10 210,22 222,26 210,30 206,42 202,30 190,26 202,22" fill="#FF8A2B" fill-opacity="0.9"/>
         <circle cx="206" cy="26" r="3.5" fill="#FFF3B0"/>
       </g>`
    ),
  },

  // 9. HOLI (WATERCOLOR GULAL & ENGRAVED BRASS PICHKARI)
  holi: {
    garland: svgDoc(
      '0 0 56 12',
      `<polygon points="0,0 14,0 7,10" fill="#F43F5E"/>
       <polygon points="14,0 28,0 21,10" fill="#FACC15"/>
       <polygon points="28,0 42,0 35,10" fill="#38BDF8"/>
       <polygon points="42,0 56,0 49,10" fill="#34D399"/>`
    ),
    left: svgDoc(
      '0 0 64 48',
      `<g transform="translate(30,26) rotate(-14)">
         <rect x="-18" y="-5" width="32" height="10" rx="3" fill="#FACC15" stroke="#B45309" stroke-width="1"/>
         <rect x="14" y="-2.5" width="8" height="5" fill="#EAB308" stroke="#B45309" stroke-width="0.8"/>
         <line x1="-22" y1="0" x2="-18" y2="0" stroke="#9A3412" stroke-width="2.5"/>
       </g>
       <path d="M46 21 Q54 14 60 18" stroke="#38BDF8" stroke-width="2.5" stroke-linecap="round"/>
       <circle cx="56" cy="14" r="3" fill="#F43F5E" fill-opacity="0.85"/>`
    ),
    right: svgDoc(
      '0 0 64 48',
      `<circle cx="26" cy="26" r="10" fill="#F43F5E" fill-opacity="0.72"/>
       <circle cx="38" cy="22" r="9" fill="#FACC15" fill-opacity="0.78"/>
       <circle cx="44" cy="31" r="8" fill="#38BDF8" fill-opacity="0.76"/>
       <circle cx="32" cy="34" r="7" fill="#34D399" fill-opacity="0.75"/>
       <circle cx="20" cy="17" r="2.2" fill="#A855F7"/><circle cx="51" cy="18" r="2" fill="#F43F5E"/>`
    ),
    panel: svgDoc(
      '0 0 260 56',
      `<rect x="14" y="20" width="36" height="10" rx="3" fill="#FACC15" stroke="#B45309" stroke-width="1.1"/>
       <rect x="50" y="22.5" width="10" height="5" fill="#F59E0B"/>
       <path d="M62 25 Q128 8 198 28 Q226 16 250 24" stroke="#38BDF8" stroke-width="4" stroke-linecap="round"/>
       <path d="M70 29 Q142 18 220 30" stroke="#F43F5E" stroke-width="2.8" stroke-linecap="round"/>
       <circle cx="102" cy="20" r="8.5" fill="#34D399" fill-opacity="0.82"/>
       <circle cx="152" cy="22" r="9.5" fill="#F43F5E" fill-opacity="0.82"/>
       <circle cx="204" cy="20" r="8" fill="#A855F7" fill-opacity="0.82"/>
       <circle cx="238" cy="25" r="7" fill="#FACC15" fill-opacity="0.88"/>`
    ),
    footer: svgDoc(
      '0 0 240 60',
      `<ellipse cx="38" cy="24" rx="18" ry="6" fill="#F43F5E"/>
       <path d="M20 24 L25 48 C28 52, 48 52, 51 48 L56 24 Z" fill="#38BDF8" stroke="#FACC15" stroke-width="1.5"/>
       <circle cx="32" cy="20" r="6" fill="#FACC15"/><circle cx="44" cy="21" r="5" fill="#34D399"/>
       <g transform="rotate(-14 114 34)">
         <rect x="80" y="28" width="48" height="11" rx="3" fill="#FACC15" stroke="#B45309" stroke-width="1.4"/>
         <rect x="128" y="31" width="15" height="5" fill="#D97706"/>
       </g>
       <path d="M144 22 Q180 8 222 24" stroke="#F43F5E" stroke-width="4" stroke-linecap="round"/>
       <path d="M144 26 Q186 18 232 32" stroke="#38BDF8" stroke-width="3.5" stroke-linecap="round"/>
       <circle cx="188" cy="18" r="7" fill="#A855F7" fill-opacity="0.88"/>
       <circle cx="218" cy="22" r="8" fill="#34D399" fill-opacity="0.88"/>`
    ),
  },

  // 10. EID (MIHRAB ARCH, CRESCENT & PIERCED FANOOS LANTERN)
  eid: {
    garland: svgDoc(
      '0 0 72 12',
      `<path d="M0 2 L72 2" stroke="#FBBF24" stroke-opacity="0.5" stroke-width="1"/>
       <polygon points="36,2 38,5 41,6 38,7 36,10 34,7 31,6 34,5" fill="#FBBF24"/>
       <circle cx="18" cy="5" r="1.6" fill="#34D399"/><circle cx="54" cy="5" r="1.6" fill="#34D399"/>`
    ),
    left: svgDoc(
      '0 0 64 48',
      `<path d="M16 42 L16 24 C16 14, 34 8, 34 8 C34 8, 52 14, 52 24 L52 42" stroke="#FBBF24" stroke-opacity="0.45" stroke-width="1"/>
       <path d="M32 13 A11 11 0 1 0 43 30 A8.6 8.6 0 1 1 32 13 Z" fill="#FBBF24"/>
       <polygon points="46,16 48,20 52,21 48,22 46,26 44,22 40,21 44,20" fill="#34D399"/>`
    ),
    right: svgDoc(
      '0 0 64 48',
      `<line x1="34" y1="2" x2="34" y2="10" stroke="#FBBF24" stroke-width="1.1"/>
       <polygon points="28,13 34,8 40,13" fill="#FBBF24"/>
       <rect x="25" y="13" width="18" height="22" rx="4" fill="#059669" stroke="#FBBF24" stroke-width="1.2"/>
       <circle cx="34" cy="24" r="4.5" fill="#FEF08A"/>
       <path d="M29 35 L34 41 L39 35" fill="#FBBF24"/>`
    ),
    panel: svgDoc(
      '0 0 260 56',
      `<path d="M16 48 C16 26, 38 14, 38 14 C38 14, 60 26, 60 48" stroke="#FBBF24" stroke-opacity="0.38" stroke-width="1.1"/>
       <path d="M34 15 A12 12 0 1 0 46 34 A9.2 9.2 0 1 1 34 15 Z" fill="#FBBF24"/>
       <polygon points="54,20 56,24 60,25 56,26 54,30 52,26 48,25 52,24" fill="#34D399"/>
       <path d="M68 38 Q134 30 212 38" stroke="#FBBF24" stroke-opacity="0.55" stroke-width="1.4" stroke-dasharray="4 3"/>
       <rect x="218" y="14" width="18" height="23" rx="4" fill="#059669" stroke="#FBBF24" stroke-width="1.3"/>
       <circle cx="227" cy="25.5" r="4.5" fill="#FEF08A"/>`
    ),
    footer: svgDoc(
      '0 0 110 56',
      `<path d="M28 10 A14 14 0 1 0 42 33 A10.5 10.5 0 1 1 28 10 Z" fill="#FBBF24"/>
       <polygon points="48,15 50,19 54,20 50,21 48,25 46,21 42,20 46,19" fill="#34D399"/>
       <line x1="80" y1="2" x2="80" y2="12" stroke="#FBBF24" stroke-width="1.2"/>
       <rect x="70" y="12" width="20" height="26" rx="4.5" fill="#059669" stroke="#FBBF24" stroke-width="1.4"/>
       <circle cx="80" cy="25" r="5" fill="#FEF08A"/>`
    ),
  },

  // 11. FREEDOM (TIRANGA SILK RIBBON & 24-SPOKE ASHOKA CHAKRA)
  freedom: {
    garland: svgDoc(
      '0 0 80 6',
      `<rect x="0" y="0" width="80" height="2" fill="#FF9933"/>
       <rect x="0" y="2" width="80" height="2" fill="#FFFFFF"/>
       <rect x="0" y="4" width="80" height="2" fill="#138808"/>`
    ),
    left: svgDoc(
      '0 0 64 48',
      `<path d="M8 22 Q28 14 54 22" stroke="#FF9933" stroke-width="4" stroke-linecap="round"/>
       <path d="M8 26.5 Q28 18.5 54 26.5" stroke="#FFFFFF" stroke-width="3.8" stroke-linecap="round"/>
       <path d="M8 31 Q28 23 54 31" stroke="#138808" stroke-width="4" stroke-linecap="round"/>`
    ),
    right: svgDoc(
      '0 0 64 48',
      `<circle cx="34" cy="26" r="14" fill="#FFFFFF" fill-opacity="0.92" stroke="#0A3D91" stroke-width="2"/>
       <circle cx="34" cy="26" r="2.8" fill="#0A3D91"/>
       <g stroke="#0A3D91" stroke-width="1">
         <line x1="34" y1="12" x2="34" y2="40"/><line x1="20" y1="26" x2="48" y2="26"/>
         <line x1="24" y1="16" x2="44" y2="36"/><line x1="44" y1="16" x2="24" y2="36"/>
       </g>`
    ),
    panel: svgDoc(
      '0 0 260 56',
      `<rect x="16" y="24" width="184" height="4.5" fill="#FF9933" rx="2"/>
       <rect x="16" y="29" width="184" height="4.5" fill="#FFFFFF" rx="1"/>
       <rect x="16" y="34" width="184" height="4.5" fill="#138808" rx="2"/>
       <circle cx="108" cy="31.2" r="4" fill="#FFFFFF" stroke="#0A3D91" stroke-width="1.3"/>`
    ),
    footer: svgDoc(
      '0 0 64 64',
      `<circle cx="32" cy="32" r="26" fill="#FFFFFF" fill-opacity="0.95" stroke="#0A3D91" stroke-width="3"/>
       <circle cx="32" cy="32" r="5" fill="#0A3D91"/>
       <g stroke="#0A3D91" stroke-width="1.4">
         <line x1="32" y1="6" x2="32" y2="58"/><line x1="6" y1="32" x2="58" y2="32"/>
         <line x1="13.6" y1="13.6" x2="50.4" y2="50.4"/><line x1="50.4" y1="13.6" x2="13.6" y2="50.4"/>
         <line x1="22" y1="8" x2="42" y2="56"/><line x1="42" y1="8" x2="22" y2="56"/>
         <line x1="8" y1="22" x2="56" y2="42"/><line x1="56" y1="22" x2="8" y2="42"/>
       </g>`
    ),
  },

  // 12. NEW YEAR (ART DECO STARBURSTS & ORION CONSTELLATION)
  newyear: {
    garland: svgDoc(
      '0 0 72 12',
      `<path d="M0 3 L72 3" stroke="#E2E8F0" stroke-opacity="0.35" stroke-width="1" stroke-dasharray="4 4"/>
       <polygon points="22,1 23.5,4.5 27,6 23.5,7.5 22,11 20.5,7.5 17,6 20.5,4.5" fill="#F5D061"/>
       <polygon points="56,2 57,4.5 59.5,5.5 57,6.5 56,9 55,6.5 52.5,5.5 55,4.5" fill="#60A5FA"/>`
    ),
    left: svgDoc(
      '0 0 64 48',
      `<circle cx="34" cy="24" r="15" stroke="#60A5FA" stroke-opacity="0.7" stroke-dasharray="2.5 3.5" stroke-width="1.2"/>
       <polygon points="34,6 37.5,20.5 52,24 37.5,27.5 34,42 30.5,27.5 16,24 30.5,20.5" fill="#F5D061"/>`
    ),
    right: svgDoc(
      '0 0 64 48',
      `<path d="M16 32 L28 24 L40 20 L52 14" stroke="#E2E8F0" stroke-opacity="0.55" stroke-width="1" stroke-dasharray="2 2"/>
       <circle cx="28" cy="24" r="2.2" fill="#F5D061"/><circle cx="34" cy="22" r="2.2" fill="#60A5FA"/><circle cx="40" cy="20" r="2.2" fill="#F5D061"/>
       <polygon points="52,7 54,12 59,14 54,16 52,21 50,16 45,14 50,12" fill="#60A5FA"/>`
    ),
    panel: svgDoc(
      '0 0 260 56',
      `<circle cx="38" cy="26" r="15" stroke="#60A5FA" stroke-dasharray="3 4" stroke-width="1.3"/>
       <polygon points="38,9 41.5,22.5 55,26 41.5,29.5 38,43 34.5,29.5 21,26 34.5,22.5" fill="#F5D061"/>
       <path d="M58 34 Q130 24 202 34" stroke="#E2E8F0" stroke-opacity="0.45" stroke-width="1.4" stroke-dasharray="5 5"/>
       <circle cx="222" cy="26" r="15" stroke="#F5D061" stroke-dasharray="3 4" stroke-width="1.3"/>
       <polygon points="222,9 225.5,22.5 239,26 225.5,29.5 222,43 218.5,29.5 205,26 218.5,22.5" fill="#60A5FA"/>`
    ),
    footer: svgDoc(
      '0 0 140 52',
      `<circle cx="38" cy="26" r="18" stroke="#F5D061" stroke-dasharray="3 5" stroke-width="1.4"/>
       <polygon points="38,7 41,22 55,26 41,30 38,45 35,30 21,26 35,22" fill="#F5D061"/>
       <circle cx="104" cy="25" r="14" stroke="#60A5FA" stroke-dasharray="3 4" stroke-width="1.3"/>
       <polygon points="104,10 106.5,22 118,25 106.5,28 104,40 101.5,28 90,25 101.5,22" fill="#60A5FA"/>`
    ),
  },

  // 13. LANTERN (PLEATED KANDEEL, LUNAR NEW YEAR, MID-AUTUMN, GANESH, ONAM)
  lantern: {
    garland: svgDoc(
      '0 0 72 14',
      `<path d="M0 2 Q36 8 72 2" stroke="#FDE047" stroke-opacity="0.5" stroke-width="1"/>
       <rect x="31" y="3" width="10" height="8" rx="2.5" fill="#FB923C" stroke="#FDE047" stroke-width="0.9"/>
       <line x1="36" y1="11" x2="36" y2="14" stroke="#FDE047" stroke-width="1"/>`
    ),
    left: svgDoc(
      '0 0 64 48',
      `<line x1="34" y1="4" x2="34" y2="10" stroke="#FDE047" stroke-width="1"/>
       <rect x="23" y="10" width="22" height="24" rx="6" fill="url(#ln-l)" stroke="#FDE047" stroke-width="1.1"/>
       <line x1="23" y1="18" x2="45" y2="18" stroke="#FDE047" stroke-opacity="0.55" stroke-width="0.8"/>
       <line x1="23" y1="26" x2="45" y2="26" stroke="#FDE047" stroke-opacity="0.55" stroke-width="0.8"/>
       <line x1="34" y1="34" x2="34" y2="43" stroke="#F97316" stroke-width="1.5"/>`,
      `<radialGradient id="ln-l" cx="50%" cy="55%" r="60%"><stop offset="0%" stop-color="#FEF08A"/><stop offset="100%" stop-color="#EA580C"/></radialGradient>`
    ),
    right: svgDoc(
      '0 0 64 48',
      `<line x1="32" y1="6" x2="32" y2="12" stroke="#FDE047" stroke-width="1"/>
       <polygon points="32,12 42,20 39,34 25,34 22,20" fill="url(#ln-l)" stroke="#FDE047" stroke-width="1.1"/>
       <circle cx="32" cy="24" r="3.5" fill="#FFFBEB"/>
       <line x1="32" y1="34" x2="32" y2="42" stroke="#FBBF24" stroke-width="1.4"/>`
    ),
    panel: svgDoc(
      '0 0 260 56',
      `<rect x="24" y="10" width="18" height="24" rx="5" fill="#FB923C" stroke="#FDE047" stroke-width="1.1"/>
       <circle cx="33" cy="22" r="4" fill="#FEF08A"/>
       <line x1="33" y1="34" x2="33" y2="43" stroke="#FDE047" stroke-width="1.3"/>
       <path d="M46 32 Q130 22 214 32" stroke="#FDE047" stroke-opacity="0.65" stroke-width="1.4" fill="none"/>
       <rect x="218" y="10" width="18" height="24" rx="5" fill="#FB923C" stroke="#FDE047" stroke-width="1.1"/>
       <circle cx="227" cy="22" r="4" fill="#FEF08A"/>
       <line x1="227" y1="34" x2="227" y2="43" stroke="#FDE047" stroke-width="1.3"/>`
    ),
    footer: svgDoc(
      '0 0 180 60',
      `<circle cx="136" cy="26" r="14" fill="#FEF08A" fill-opacity="0.22" stroke="#FDE047" stroke-opacity="0.5" stroke-width="1"/>
       <rect x="34" y="14" width="18" height="24" rx="5" fill="#FB923C" stroke="#FDE047" stroke-width="1.2"/>
       <line x1="43" y1="38" x2="43" y2="47" stroke="#FDE047" stroke-width="1.3"/>
       <rect x="82" y="8" width="22" height="28" rx="6" fill="#F97316" stroke="#FEF08A" stroke-width="1.3"/>
       <circle cx="93" cy="22" r="5" fill="#FEF08A"/>
       <line x1="93" y1="36" x2="93" y2="46" stroke="#FDE047" stroke-width="1.4"/>`
    ),
  },

  // 14. SPRING (BASANT PANCHAMI, UGADI, SAKURA & EASTER)
  spring: {
    garland: svgDoc(
      '0 0 72 14',
      `<path d="M0 4 Q18 9 36 4 Q54 9 72 4" stroke="#F9A8D4" stroke-opacity="0.55" stroke-width="1"/>
       <ellipse cx="20" cy="7" rx="4.5" ry="2.4" transform="rotate(-18 20 7)" fill="#FB7185"/>
       <ellipse cx="52" cy="7" rx="4.5" ry="2.4" transform="rotate(18 52 7)" fill="#FDE047"/>`
    ),
    left: svgDoc(
      '0 0 64 48',
      `<path d="M10 42 C22 28, 36 22, 52 14" stroke="#FDE047" stroke-opacity="0.8" stroke-width="1.2" stroke-linecap="round"/>
       <circle cx="34" cy="22" r="4.5" fill="#FB7185" fill-opacity="0.9"/><circle cx="46" cy="15" r="3.8" fill="#F9A8D4"/>
       <ellipse cx="22" cy="30" rx="5" ry="2.8" transform="rotate(-24 22 30)" fill="#FDE047"/>`
    ),
    right: svgDoc(
      '0 0 64 48',
      `<ellipse cx="24" cy="22" rx="7" ry="4" transform="rotate(-22 24 22)" fill="#FB7185"/>
       <ellipse cx="42" cy="28" rx="6" ry="3.5" transform="rotate(18 42 28)" fill="#FDE047"/>
       <ellipse cx="32" cy="16" rx="5.5" ry="3" transform="rotate(14 32 16)" fill="#F9A8D4"/>`
    ),
    panel: svgDoc(
      '0 0 260 56',
      `<path d="M90 52 A40 40 0 0 1 170 52" fill="#FB7185" fill-opacity="0.12" stroke="#F9A8D4" stroke-opacity="0.45" stroke-width="1"/>
       <path d="M26 42 Q84 22 142 30" stroke="#FDE047" stroke-opacity="0.7" stroke-width="1.2" fill="none"/>
       <ellipse cx="42" cy="28" rx="8" ry="4.5" transform="rotate(-20 42 28)" fill="#FB7185"/>
       <ellipse cx="102" cy="26" rx="6" ry="3.5" transform="rotate(16 102 26)" fill="#FDE047"/>
       <ellipse cx="168" cy="24" rx="7" ry="4" transform="rotate(-14 168 24)" fill="#F9A8D4"/>
       <ellipse cx="226" cy="26" rx="8" ry="4.5" transform="rotate(24 226 26)" fill="#FB7185"/>`
    ),
    footer: svgDoc(
      '0 0 180 56',
      `<path d="M36 46 Q90 22 144 30" stroke="#FDE047" stroke-opacity="0.75" stroke-width="1.3" fill="none"/>
       <circle cx="72" cy="28" r="5" fill="#FB7185"/><circle cx="114" cy="25" r="4.5" fill="#F9A8D4"/>
       <ellipse cx="144" cy="30" rx="7" ry="4" transform="rotate(18 144 30)" fill="#FDE047"/>`
    ),
  },
};

let count = 0;
for (const [id, slots] of Object.entries(ASSETS)) {
  for (const [slot, content] of Object.entries(slots)) {
    const file = path.join(OUT_DIR, `${id}-${slot}.svg`);
    fs.writeFileSync(file, content, 'utf8');
    count++;
  }
}

console.log(`Generated ${count} Pinterest-style festive SVG assets in ${OUT_DIR}`);
