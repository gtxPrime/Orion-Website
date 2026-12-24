import * as THREE from 'three';
import { getBrandTileCanvas } from './brandTilesCanvas';
import { SHAPE_GRID_ORDER, faApp } from '../data/faApps';
import { DEMO_STROKES, GESTURE_META, type GestureId } from '../components/ScribeRecognizer';
import { getDrawerShotImages, preloadDrawerShots } from './assetCache';
import { createDrawerPainter, DRAWER_TRANSITIONS } from './drawerScreen';
import { SHAPE_POINTS, lerpShape, shapePoints, traceShapePoints } from './iconShapes';
import { createDepthClockPainter, type DepthLayerMode } from './depthClockPainter';

export interface DocPhoneState {
  scene: string;
  subMode?: string;
  shape?: string;
  shapeCols?: number;
  shapeLabels?: boolean;
  shapeMonochrome?: boolean;
  transition?: string;
  transitionStep?: number;
  transitionPhase?: number;
  fitMode?: DepthLayerMode;
  clockSubject?: string;
  clockStyleId?: string;
  clockColor?: string;
  clockWidthPct?: number;
  clockHeightPct?: number;
  clockY?: number;
  fitX?: number;
  fitGap?: number;
  depthFace?: string;
  wpBlur?: number;
  clockStyle?: string;
  drawerPos?: 'left' | 'bottom' | 'top';
  drawerMode?: 'paged' | 'scroll' | 'list' | 'text' | 'library';
  drawerStack?: boolean;
  drawerBlur?: number;
  flexColor?: string;
  flexRatio?: string;
  flexBg?: 'wallpaper' | 'blur' | 'dark' | 'light';
  scribeKey?: string;
  migratorSource?: string;
}

const APP_LABELS: Record<string, string> = {
  youtube: 'YouTube',
  spotify: 'Spotify',
  chrome: 'Chrome',
  maps: 'Maps',
  gmail: 'Gmail',
  whatsapp: 'WhatsApp',
  send: 'Messages',
  camera: 'Camera',
  calendar: 'Calendar',
  clock: 'Clock',
  photos: 'Photos',
  playstore: 'Play Store',
  chat: 'Chat',
  notes: 'Notes',
  vault: 'Vault',
  settings: 'Settings',
};

const SMART_LINES = [
  'SPOTIFY · MIDNIGHT CITY',
  'ALARM · TOMORROW 07:00',
  'CALENDAR · DESIGN REVIEW 10:30',
  'BATTERY · FAST CHARGING 86%',
];

function toHexCss(raw: string, fallback = '#F56A36'): string {
  try {
    return `#${new THREE.Color(raw.trim() || fallback).getHexString()}`;
  } catch {
    return fallback;
  }
}

function liveAccentCss(): string {
  return toHexCss(getComputedStyle(document.documentElement).getPropertyValue('--accent'));
}

function liveAccentHex(): number {
  try {
    return new THREE.Color(liveAccentCss()).getHex();
  } catch {
    return 0xf56a36;
  }
}

function createStudioEnvTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d')!;

  const bg = g.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#1B1F2E');
  bg.addColorStop(0.45, '#101219');
  bg.addColorStop(0.55, '#07080B');
  bg.addColorStop(1, '#121318');
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 256);

  const topBox = g.createRadialGradient(256, 40, 10, 256, 40, 170);
  topBox.addColorStop(0, 'rgba(255,255,255,0.85)');
  topBox.addColorStop(0.5, 'rgba(220,232,255,0.22)');
  topBox.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = topBox;
  g.fillRect(40, 0, 432, 190);

  const rimA = g.createLinearGradient(0, 60, 120, 200);
  rimA.addColorStop(0, 'rgba(245,106,54,0.65)');
  rimA.addColorStop(1, 'rgba(245,106,54,0)');
  g.fillStyle = rimA;
  g.fillRect(0, 40, 130, 180);

  const rimB = g.createLinearGradient(512, 60, 380, 200);
  rimB.addColorStop(0, 'rgba(130,178,255,0.55)');
  rimB.addColorStop(1, 'rgba(130,178,255,0)');
  g.fillStyle = rimB;
  g.fillRect(380, 40, 132, 180);

  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function createRoundedScreenGeo(w: number, h: number, r: number): THREE.ShapeGeometry {
  const geo = new THREE.ShapeGeometry(createRoundedRectShape(w, h, r), 24);
  const pos = geo.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uvs[i * 2] = pos.getX(i) / w + 0.5;
    uvs[i * 2 + 1] = pos.getY(i) / h + 0.5;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geo;
}

// Radial icon shape clipping delegates directly to shared src/scripts/iconShapes.ts helper.

export function initDocsPhone3D(shellEl: HTMLElement, canvas: HTMLCanvasElement): boolean {
  if (window.innerWidth < 1100) return false;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    return false;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(shellEl.clientWidth || 360, shellEl.clientHeight || 520, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const scene = new THREE.Scene();
  scene.environment = createStudioEnvTexture();

  const camera = new THREE.PerspectiveCamera(31, (shellEl.clientWidth || 360) / (shellEl.clientHeight || 520), 0.1, 40);
  camera.position.set(0, 0, 8.9);

  const root = new THREE.Group();
  scene.add(root);

  const bodyW = 2.02;
  const bodyH = 4.28;
  const bodyD = 0.21;

  const chassisGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(bodyW, bodyH, 0.26), {
    depth: bodyD,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 5,
    curveSegments: 20,
  });
  chassisGeo.center();

  const titaniumMat = new THREE.MeshPhysicalMaterial({
    color: 0x2a2d37,
    metalness: 0.88,
    roughness: 0.22,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18,
  });
  root.add(new THREE.Mesh(chassisGeo, titaniumMat));

  const bezel = new THREE.Mesh(
    createRoundedScreenGeo(bodyW - 0.04, bodyH - 0.04, 0.24),
    new THREE.MeshStandardMaterial({ color: 0x060709, metalness: 0.2, roughness: 0.3 })
  );
  bezel.position.z = bodyD / 2 + 0.026;
  root.add(bezel);

  // Rear hardware (matte ceramic plate + raised dual camera island + accent ring)
  const backPlate = new THREE.Mesh(
    createRoundedScreenGeo(bodyW - 0.05, bodyH - 0.05, 0.24),
    new THREE.MeshPhysicalMaterial({ color: 0x111319, metalness: 0.25, roughness: 0.45, clearcoat: 0.35 })
  );
  backPlate.position.z = -(bodyD / 2 + 0.026);
  backPlate.rotation.y = Math.PI;
  root.add(backPlate);

  const camIslandGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(0.62, 1.06, 0.18), {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 3,
    curveSegments: 12,
  });
  const camIsland = new THREE.Mesh(
    camIslandGeo,
    new THREE.MeshPhysicalMaterial({ color: 0x1a1d24, metalness: 0.72, roughness: 0.25, clearcoat: 0.8 })
  );
  camIsland.position.set(0.45, 1.32, -(bodyD / 2 + 0.055));
  camIsland.rotation.y = Math.PI;
  root.add(camIsland);

  let accentCss = liveAccentCss();
  let accentHex = liveAccentHex();
  const accentRimMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.32,
    metalness: 0.75,
    roughness: 0.22,
  });

  const lensGeo = new THREE.CylinderGeometry(0.145, 0.145, 0.025, 28).rotateX(Math.PI / 2);
  const lensMat = new THREE.MeshPhysicalMaterial({ color: 0x050812, metalness: 0.9, roughness: 0.08, clearcoat: 1 });
  const topLens = new THREE.Mesh(lensGeo, lensMat);
  topLens.position.set(0.45, 1.56, -(bodyD / 2 + 0.072));
  root.add(topLens);

  const botLens = new THREE.Mesh(lensGeo, lensMat);
  botLens.position.set(0.45, 1.12, -(bodyD / 2 + 0.072));
  root.add(botLens);

  const lensRing = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.012, 10, 32), accentRimMat);
  lensRing.position.set(0.45, 1.56, -(bodyD / 2 + 0.076));
  root.add(lensRing);

  const flashDot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 0.015, 16).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffe4b5 })
  );
  flashDot.position.set(0.24, 1.34, -(bodyD / 2 + 0.072));
  root.add(flashDot);

  const pwrBtn = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.27, 0.048), accentRimMat);
  pwrBtn.position.set(bodyW / 2 + 0.025, 0.28, 0);
  root.add(pwrBtn);

  const volBtn = new THREE.Mesh(
    new THREE.BoxGeometry(0.036, 0.56, 0.046),
    new THREE.MeshStandardMaterial({ color: 0x3b3f4a, metalness: 0.85, roughness: 0.25 })
  );
  volBtn.position.set(-(bodyW / 2 + 0.022), 0.54, 0);
  root.add(volBtn);

  // Screen canvas (486x1080)
  const sCanvas = document.createElement('canvas');
  sCanvas.width = 486;
  sCanvas.height = 1080;
  const ctx = sCanvas.getContext('2d')!;
  const screenTex = new THREE.CanvasTexture(sCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  screenTex.anisotropy = 4;

  const screenMesh = new THREE.Mesh(
    createRoundedScreenGeo(bodyW - 0.14, bodyH - 0.14, 0.19),
    new THREE.MeshBasicMaterial({ map: screenTex })
  );
  screenMesh.position.z = bodyD / 2 + 0.03;
  root.add(screenMesh);

  const punchHole = new THREE.Mesh(
    new THREE.CircleGeometry(0.046, 20),
    new THREE.MeshStandardMaterial({ color: 0x05060a, metalness: 0.8, roughness: 0.1 })
  );
  punchHole.position.set(0, bodyH / 2 - 0.24, bodyD / 2 + 0.032);
  root.add(punchHole);

  scene.add(new THREE.AmbientLight(0xffffff, 0.6));
  const keyLight = new THREE.DirectionalLight(0xfff6ed, 1.55);
  keyLight.position.set(3.4, 4.8, 5.2);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0xb2ccff, 0.72);
  fillLight.position.set(-4, -2, 3.6);
  scene.add(fillLight);
  const rimLight = new THREE.PointLight(accentHex, 1.45, 9);
  rimLight.position.set(-2.5, 1.8, -1.8);
  scene.add(rimLight);

  // Async preload crisp real Halcyon screenshots & wallpaper photography
  const photoCache = new Map<string, HTMLImageElement>();
  let lastPaint = 0;

  function loadPhoto(src: string): HTMLImageElement | null {
    const existing = photoCache.get(src);
    if (existing) return existing.complete && existing.naturalWidth > 0 ? existing : null;
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    img.onload = () => {
      lastPaint = 0;
    };
    photoCache.set(src, img);
    return null;
  }

  // Warm critical captures immediately
  const PHOTO_URLS = {
    heroVertical: '/docs-screens/home-vertical.jpg',
    studioVertical: '/docs-screens/studio-vertical.jpg',
    studioSlim: '/docs-screens/studio-slim.jpg',
    studioFaces: '/docs-screens/studio-faces.jpg',
    studioWords: '/docs-screens/studio-words.jpg',
    viceHome: '/wallpapers/vice-home.webp',
    viceWall: '/wallpapers/vice-bg.webp',
    drawerGrid: '/shots/drawer-grid.webp',
    drawerList: '/shots/drawer-list-az.webp',
    drawerMinimal: '/shots/drawer-minimal.webp',
    drawerFolders: '/shots/drawer-folders.webp',
  };
  Object.values(PHOTO_URLS).forEach(loadPhoto);

  function drawCoverPhoto(src: string, blurPx = 0, darkAlpha = 0, offsetX = 0, scale = 1): boolean {
    const img = loadPhoto(src);
    if (!img) return false;
    ctx.save();
    ctx.translate(243 + offsetX, 540);
    ctx.scale(scale, scale);
    ctx.translate(-243, -540);
    if (blurPx > 0) ctx.filter = `blur(${blurPx}px)`;

    const targetRatio = 486 / 1080;
    const srcRatio = img.naturalWidth / img.naturalHeight;
    let sw = img.naturalWidth;
    let sh = img.naturalHeight;
    let sx = 0;
    let sy = 0;
    if (srcRatio > targetRatio) {
      sw = sh * targetRatio;
      sx = (img.naturalWidth - sw) / 2;
    } else {
      sh = sw / targetRatio;
      sy = (img.naturalHeight - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, 486, 1080);

    if (darkAlpha > 0) {
      ctx.filter = 'none';
      ctx.fillStyle = `rgba(9,10,14,${darkAlpha})`;
      ctx.fillRect(0, 0, 486, 1080);
    }
    ctx.restore();
    return true;
  }

  let state: DocPhoneState = {
    scene: 'hero',
    subMode: 'home',
    shape: 'squircle',
    shapeCols: 4,
    shapeLabels: true,
    shapeMonochrome: false,
    transition: 'Slide',
    transitionStep: 1,
    fitMode: 'fit',
    clockSubject: 'zen',
    clockStyleId: 'brush',
    fitX: 50,
    fitGap: 14,
    depthFace: 'vertical',
    wpBlur: 0,
    drawerPos: 'left',
    drawerMode: 'text',
    drawerStack: true,
    drawerBlur: 0,
    flexBg: 'wallpaper',
    flexColor: '#F56A36',
    scribeKey: 'y',
    migratorSource: 'orion',
  };

  const lite = Boolean((window as unknown as { __orionPerf?: { lite?: boolean } }).__orionPerf?.lite);
  const shotImages = getDrawerShotImages();
  const drawerPainter = createDrawerPainter(shotImages[1], lite);
  preloadDrawerShots().then(() => {
    lastPaint = 0;
  });
  shotImages.forEach((img) => {
    img.addEventListener('load', () => (lastPaint = 0));
  });

  const depthClock = createDepthClockPainter(() => {
    lastPaint = 0;
  });
  depthClock.preloadDefault();

  let tiltAnim = 0;
  let transAnim = 0;
  let scribeAnim = 0;
  let rippleAnim = 0;
  let morphFrom = 'squircle';
  let morphStart = -1e9;
  const MORPH_MS = 420;
  const morphBuf = new Float32Array(SHAPE_POINTS * 2);
  const settle = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(1 - t, 3) * Math.cos(t * 2.2));

  function drawAppIcon(brandId: string, cx: number, cy: number, size: number, shape: string, showLabel = true) {
    const r = size / 2;
    ctx.save();
    if (shape !== 'none') {
      const pts = shapePoints(shape);
      ctx.shadowColor = 'rgba(0,0,0,0.4)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;
      traceShapePoints(ctx, pts, cx - r, cy - r, size);
      ctx.fillStyle = '#181A22';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.save();
      ctx.clip();
      const tile = getBrandTileCanvas(brandId);
      ctx.drawImage(tile, cx - r, cy - r, size, size);
      ctx.restore();
      traceShapePoints(ctx, pts, cx - r, cy - r, size);
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else {
      const tile = getBrandTileCanvas(brandId);
      ctx.drawImage(tile, cx - r, cy - r, size, size);
    }
    ctx.restore();

    if (showLabel) {
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.font = '500 13px "Geist", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(faApp(brandId).label || APP_LABELS[brandId] || brandId, cx, cy + r + 21);
    }
  }

  function drawShapeShowcaseScreen(now: number) {
    const W = 486;
    const H = 1080;
    ctx.fillStyle = '#0A0B0F';
    ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(W * 0.25, H * 0.22, 10, W * 0.35, H * 0.28, 340);
    glow.addColorStop(0, accentCss);
    glow.addColorStop(1, 'rgba(10,11,15,0)');
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    const cols = Math.max(3, Math.min(5, state.shapeCols || 4));
    const showLabels = state.shapeLabels !== false && cols <= 5;
    const mono = Boolean(state.shapeMonochrome);
    const shapeId = state.shape || 'squircle';
    const fromPts = shapePoints(morphFrom);
    const toPts = shapePoints(shapeId);

    // Status pill
    const pill = `${shapeId.toUpperCase()} · ${cols}×${cols}${mono ? ' · MONO' : ''}`;
    ctx.font = '700 12px "Geist Mono", monospace';
    const pillW = Math.max(150, Math.round(ctx.measureText(pill).width + 32));
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.strokeStyle = `${accentCss}99`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect((W - pillW) / 2, 82, pillW, 30, 15);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ECE9E1';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pill, W / 2, 97);

    const padX = 28;
    const colGap = Math.round(52 / cols);
    const rowGap = showLabels ? Math.round(colGap * 1.45) : colGap;
    const tileS = (W - padX * 2 - colGap * (cols - 1)) / cols;
    const cellH = tileS + (showLabels ? 18 : 0);
    const totalGridH = cellH * cols + rowGap * (cols - 1);
    const startY = Math.round((H - 130 - totalGridH) / 2 + 64);

    for (let i = 0; i < cols * cols; i++) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const x = padX + c * (tileS + colGap);
      const y = startY + r * (tileS + rowGap);
      const ring = Math.hypot(r - (cols - 1) / 2, c - (cols - 1) / 2);
      const mp = Math.min(1, Math.max(0, (now - morphStart - ring * 45) / MORPH_MS));
      const pts = mp >= 1 ? toPts : mp <= 0 ? fromPts : lerpShape(fromPts, toPts, settle(mp), morphBuf);
      const brandId = SHAPE_GRID_ORDER[i % SHAPE_GRID_ORDER.length];
      const tile = getBrandTileCanvas(brandId);

      ctx.save();
      traceShapePoints(ctx, pts, x, y, tileS);
      ctx.save();
      ctx.clip();
      if (mono) ctx.filter = 'grayscale(1) contrast(1.08)';
      ctx.drawImage(tile, x, y, tileS, tileS);
      if (mono) {
        ctx.filter = 'none';
        ctx.globalCompositeOperation = 'color';
        ctx.fillStyle = accentCss;
        ctx.fillRect(x, y, tileS, tileS);
      }
      ctx.restore();
      traceShapePoints(ctx, pts, x, y, tileS);
      ctx.strokeStyle = mono ? `${accentCss}77` : 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      if (showLabels) {
        ctx.fillStyle = 'rgba(242,239,232,0.84)';
        ctx.font = cols === 3 ? '500 13.5px "Geist", sans-serif' : '500 11.5px "Geist", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(faApp(brandId).label, x + tileS / 2, y + tileS + 5);
      }
      ctx.restore();
    }

    // Search dock bar
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.roundRect(28, H - 108, W - 56, 60, 30);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#9E9B94';
    ctx.font = '500 15px "Geist", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Search apps, contacts…', 60, H - 78);
  }

  function drawHomeGridLayer(now: number, offsetX = 0, scale = 1, alpha = 1, pageTwo = false) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(243 + offsetX, 540);
    ctx.scale(scale, scale);
    ctx.translate(-243, -540);

    if (!drawCoverPhoto(PHOTO_URLS.viceWall, pageTwo ? 12 : 6, pageTwo ? 0.52 : 0.35)) {
      ctx.fillStyle = '#12151E';
      ctx.fillRect(0, 0, 486, 1080);
    }

    const slIdx = Math.floor(now / 3500) % SMART_LINES.length;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 76px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(pageTwo ? '09:42' : '09:41', 243, 195);
    ctx.fillStyle = accentCss;
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillText(pageTwo ? 'CALENDAR · DESIGN REVIEW 10:30' : SMART_LINES[slIdx], 243, 230);

    const icons = pageTwo
      ? ['calendar', 'notes', 'photos', 'playstore', 'chat', 'vault', 'clock', 'settings']
      : ['youtube', 'spotify', 'camera', 'maps', 'chrome', 'gmail', 'whatsapp', 'notes'];

    icons.forEach((id, idx) => {
      const col = idx % 4;
      const row = Math.floor(idx / 4);
      drawAppIcon(id, 82 + col * 108, 392 + row * 128, 66, state.shape || 'squircle', true);
    });

    ctx.fillStyle = 'rgba(20, 22, 30, 0.65)';
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.roundRect(28, 908, 430, 108, 34);
    ctx.fill();
    ctx.stroke();
    ['send', 'chrome', 'camera', 'spotify', 'settings'].forEach((id, i) => {
      drawAppIcon(id, 78 + i * 82, 962, 56, state.shape || 'squircle', false);
    });
    ctx.restore();
  }

  function paintScreen(now: number) {
    lastPaint = now;
    ctx.clearRect(0, 0, 486, 1080);
    const sc = state.scene;

    if (sc === 'hero' || sc === 'home') {
      if (!drawCoverPhoto(PHOTO_URLS.heroVertical, 0, 0)) {
        drawHomeGridLayer(now, 0, 1, 1, false);
      }
      // Subtle live telemetry pill at bottom-right/top-right so the hero still breathes cleanly
      const slIdx = Math.floor(now / 3600) % SMART_LINES.length;
      ctx.fillStyle = 'rgba(16,12,12,0.52)';
      ctx.beginPath();
      ctx.roundRect(194, 62, 266, 26, 13);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(SMART_LINES[slIdx], 327, 79);
    } else if (sc === 'look') {
      drawShapeShowcaseScreen(now);
    } else if (sc === 'motion') {
      const targetName = (state.transition || 'Slide').toLowerCase();
      const matchedIdx = DRAWER_TRANSITIONS.findIndex((t) => t.name.toLowerCase() === targetName || t.id === targetName);
      const step = typeof state.transitionStep === 'number'
        ? state.transitionStep
        : targetName.includes('swipe')
        ? 0
        : matchedIdx >= 0
        ? matchedIdx + 1
        : 1;
      const phase = typeof state.transitionPhase === 'number'
        ? state.transitionPhase
        : transAnim > 0
        ? transAnim
        : 0.42;

      if (!drawerPainter.paint(ctx, step, phase)) {
        drawHomeGridLayer(now, 0, 1, 1, false);
      }

      const labelText = step === 0 ? 'SWIPE UP' : DRAWER_TRANSITIONS[Math.min(step - 1, DRAWER_TRANSITIONS.length - 1)]?.mega || 'SLIDE';
      ctx.fillStyle = 'rgba(10,12,18,0.84)';
      ctx.strokeStyle = accentCss;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(138, 66, 210, 32, 16);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '600 11.5px "Geist Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`FX · ${labelText}`, 243, 82);
    } else if (sc === 'depth-clock') {
      if (
        !depthClock.paint(ctx, 486, 1080, {
          subjectId: state.clockSubject || 'zen',
          mode: state.fitMode || 'fit',
          styleId: state.clockStyleId,
          color: state.clockColor,
          widthPct: state.clockWidthPct,
          heightPct: state.clockHeightPct,
          clockY: state.clockY,
          wpBlur: state.wpBlur || 0,
        })
      ) {
        drawHomeGridLayer(now, 0, 1, 1, false);
      }
    } else if (sc === 'drawer') {
      const dm = state.drawerMode || 'text';
      const shot =
        dm === 'library'
          ? PHOTO_URLS.drawerFolders
          : dm === 'list'
          ? PHOTO_URLS.drawerList
          : dm === 'text'
          ? PHOTO_URLS.drawerMinimal
          : PHOTO_URLS.drawerGrid;
      if (!drawCoverPhoto(shot, 0, 0)) {
        drawHomeGridLayer(now, 0, 1, 1, false);
      }
    } else if (sc === 'scribe') {
      drawCoverPhoto(PHOTO_URLS.heroVertical, 4, 0.55);
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([8, 8]);
      ctx.strokeRect(42, 240, 402, 560);
      ctx.restore();

      const key = ((state.scribeKey || state.subMode || 'y') as GestureId);
      const pts = DEMO_STROKES[key] || DEMO_STROKES.y;
      const meta = GESTURE_META[key] || GESTURE_META.y;
      const nCount = Math.max(2, Math.floor(pts.length * Math.min(1, scribeAnim * 1.15)));

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = accentCss;
      ctx.shadowBlur = 24;
      ctx.strokeStyle = accentCss;
      ctx.lineWidth = 11;
      ctx.beginPath();
      for (let i = 0; i < nCount; i++) {
        const px = 64 + pts[i].x * 358;
        const py = 280 + pts[i].y * 440;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();

      if (scribeAnim > 0.65) {
        ctx.fillStyle = 'rgba(15,17,24,0.92)';
        ctx.strokeStyle = accentCss;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(62, 94, 362, 58, 29);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.font = '600 15px "Inter", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`Scribe "${meta.label}" -> Launch ${meta.app}`, 243, 128);
      }
    } else if (sc === 'search') {
      drawCoverPhoto(PHOTO_URLS.heroVertical, 14, 0.68);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.strokeStyle = accentCss;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(28, 96, 430, 62, 20);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = '500 20px "Inter", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('150 usd to inr', 56, 134);

      ctx.fillStyle = `${accentCss}28`;
      ctx.strokeStyle = `${accentCss}77`;
      ctx.beginPath();
      ctx.roundRect(28, 178, 430, 92, 18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = accentCss;
      ctx.font = '700 12px "JetBrains Mono", monospace';
      ctx.fillText('CURRENCY · LIVE', 48, 206);
      ctx.fillStyle = '#fff';
      ctx.font = '700 34px "Space Grotesk", sans-serif';
      ctx.fillText('INR 12,690', 48, 248);

      const items = [
        { id: 'maps', name: 'Maps · Route to Office', sub: 'Navigation Shortcut' },
        { id: 'notes', name: 'Q4 Deck Outline.pdf', sub: 'Local Documents' },
        { id: 'spotify', name: 'Spotify · Search Query', sub: 'Deep Shortcut' },
      ];
      items.forEach((it, idx) => {
        const iy = 304 + idx * 96;
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.beginPath();
        ctx.roundRect(28, iy, 430, 78, 16);
        ctx.fill();
        drawAppIcon(it.id, 72, iy + 39, 44, 'squircle', false);
        ctx.fillStyle = '#fff';
        ctx.font = '600 16px "Inter", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(it.name, 112, iy + 34);
        ctx.fillStyle = 'rgba(255,255,255,0.58)';
        ctx.font = '500 12px "JetBrains Mono", monospace';
        ctx.fillText(it.sub, 112, iy + 56);
      });
    } else if (sc === 'privacy') {
      drawCoverPhoto(PHOTO_URLS.viceWall, 14, 0.72);
      ctx.fillStyle = 'rgba(14,16,23,0.92)';
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(38, 220, 410, 580, 32);
      ctx.fill();
      ctx.stroke();

      drawAppIcon('vault', 243, 315, 78, 'squircle', false);
      ctx.fillStyle = '#fff';
      ctx.font = '700 26px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Vault Locked', 243, 396);
      ctx.fillStyle = 'rgba(255,255,255,0.58)';
      ctx.font = '500 14px "Inter", sans-serif';
      ctx.fillText('Hidden from Recents · Deep Protection', 243, 428);

      const pulse = 0.5 + 0.5 * Math.sin(now * 0.004);
      for (let i = 1; i <= 4; i++) {
        ctx.strokeStyle = accentCss;
        ctx.globalAlpha = (1.1 - i * 0.2) * (0.65 + pulse * 0.35);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(243, 580, i * 17, 0.3, Math.PI * 1.75);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = accentCss;
      ctx.font = '600 13px "JetBrains Mono", monospace';
      ctx.fillText('TOUCH SENSOR TO UNLOCK', 243, 720);
    } else if (sc === 'focus') {
      if (state.subMode === 'bedtime') {
        ctx.fillStyle = '#080A0F';
        ctx.fillRect(0, 0, 486, 1080);
        ctx.strokeStyle = '#94A3B8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(243, 180, 26, 0.5, Math.PI * 1.65);
        ctx.stroke();
        ctx.fillStyle = 'rgba(226,232,240,0.9)';
        ctx.font = '700 84px "Space Grotesk", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('22:45', 243, 300);
        ctx.fillStyle = 'rgba(148,163,184,0.8)';
        ctx.font = '500 14px "JetBrains Mono", monospace';
        ctx.fillText('BEDTIME HOME · DISTRACTIONS PAUSED', 243, 338);
        ['send', 'clock', 'notes'].forEach((id, i) => drawAppIcon(id, 113 + i * 130, 560, 62, 'circle', true));
      } else {
        drawCoverPhoto(PHOTO_URLS.viceWall, 10, 0.55);
        ctx.fillStyle = 'rgba(14,16,22,0.94)';
        ctx.strokeStyle = accentCss;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(42, 410, 402, 260, 28);
        ctx.fill();
        ctx.stroke();
        drawAppIcon('youtube', 243, 478, 56, 'squircle', false);
        ctx.fillStyle = '#fff';
        ctx.font = '700 22px "Space Grotesk", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText("Time's up for YouTube", 243, 548);
        ctx.fillStyle = 'rgba(255,255,255,0.62)';
        ctx.font = '500 14px "JetBrains Mono", monospace';
        ctx.fillText('45m / 45m · Paused anywhere', 243, 582);
      }
    } else if (sc === 'backup') {
      drawCoverPhoto(PHOTO_URLS.viceWall, 12, 0.72);
      const mig = state.migratorSource || 'orion';
      const prog = 0.72 + 0.25 * (0.5 + 0.5 * Math.sin(now * 0.002));
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(243, 390, 68, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = accentCss;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(243, 390, 68, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog);
      ctx.stroke();

      ctx.fillStyle = '#fff';
      ctx.font = '700 28px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${Math.round(prog * 100)}%`, 243, 399);
      ctx.font = '600 17px "JetBrains Mono", monospace';
      ctx.fillText(mig === 'orion' ? 'home-setup.halcyon' : `Importing ${mig.toUpperCase()}…`, 243, 520);
      ctx.fillStyle = 'rgba(255,255,255,0.62)';
      ctx.font = '500 14px "Inter", sans-serif';
      ctx.fillText('Restoring icons + depth clock + wallpaper', 243, 558);
    } else if (sc === 'flex') {
      if (state.flexBg === 'light') {
        ctx.fillStyle = '#EFECE5';
        ctx.fillRect(0, 0, 486, 1080);
      } else if (state.flexBg === 'dark') {
        ctx.fillStyle = '#090A0E';
        ctx.fillRect(0, 0, 486, 1080);
      } else {
        drawCoverPhoto(PHOTO_URLS.viceWall, 10, 0.48);
      }

      const auraColor = toHexCss(state.flexColor || accentCss, accentCss);
      const g = ctx.createRadialGradient(243, 520, 30, 243, 520, 290);
      g.addColorStop(0, `${auraColor}66`);
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 486, 1080);

      ctx.save();
      ctx.translate(243, 520);
      ctx.rotate(-0.045);
      ctx.fillStyle = '#12151E';
      ctx.strokeStyle = auraColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-168, -280, 336, 560, 28);
      ctx.fill();
      ctx.stroke();
      ctx.clip();
      const homeImg = loadPhoto(PHOTO_URLS.heroVertical);
      if (homeImg) {
        ctx.drawImage(homeImg, -168, -280, 336, 560);
      }
      ctx.restore();
    } else if (sc === 'edge-deck') {
      drawCoverPhoto(PHOTO_URLS.heroVertical, 4, 0.35);
      ctx.fillStyle = 'rgba(18,21,28,0.92)';
      ctx.strokeStyle = accentCss;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(352, 230, 106, 540, 32);
      ctx.fill();
      ctx.stroke();
      ['flashlight', 'camera', 'notes', 'vault', 'settings'].forEach((id, i) => {
        drawAppIcon(id, 405, 302 + i * 96, 54, 'circle', false);
      });
    } else {
      drawCoverPhoto(PHOTO_URLS.heroVertical, 0, 0);
    }

    if (rippleAnim > 0) {
      ctx.save();
      ctx.strokeStyle = accentCss;
      ctx.globalAlpha = rippleAnim * 0.65;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(243, 540, (1 - rippleAnim) * 180 + 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    screenTex.needsUpdate = true;
  }

  let dragX = 0;
  let dragY = 0;
  let dragging = false;
  let lastPx = 0;
  let lastPy = 0;

  shellEl.addEventListener('pointerdown', (e) => {
    dragging = true;
    lastPx = e.clientX;
    lastPy = e.clientY;
    rippleAnim = 1;
    shellEl.setPointerCapture(e.pointerId);
  });
  shellEl.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    dragY += (e.clientX - lastPx) * 0.0085;
    dragX += (e.clientY - lastPy) * 0.0055;
    dragX = Math.max(-0.52, Math.min(0.52, dragX));
    lastPx = e.clientX;
    lastPy = e.clientY;
  });
  const endDrag = () => {
    dragging = false;
  };
  shellEl.addEventListener('pointerup', endDrag);
  shellEl.addEventListener('pointercancel', endDrag);

  window.addEventListener('orion:doc-phone', (e: Event) => {
    const detail = (e as CustomEvent<DocPhoneState>).detail;
    if (detail) {
      const prevTrans = state.transition;
      const prevStep = state.transitionStep;
      const prevShape = state.shape;
      const prevScribe = state.scribeKey;
      state = { ...state, ...detail };
      if (detail.shape && detail.shape !== prevShape) {
        morphFrom = prevShape || 'squircle';
        morphStart = performance.now();
        tiltAnim = Math.max(tiltAnim, 0.55);
      }
      if (
        (detail.transition && detail.transition !== prevTrans) ||
        (typeof detail.transitionStep === 'number' && detail.transitionStep !== prevStep)
      ) {
        state.transitionPhase = undefined;
        tiltAnim = 1;
        transAnim = 0.01;
      } else if (detail.scene === 'motion' && transAnim === 0 && typeof state.transitionPhase !== 'number') {
        transAnim = 0.01;
      }
      if (detail.scribeKey && detail.scribeKey !== prevScribe) {
        scribeAnim = 0.02;
      }
      lastPaint = 0;
    }
  });

  const mo = new MutationObserver(() => {
    accentCss = liveAccentCss();
    accentHex = liveAccentHex();
    rimLight.color.setHex(accentHex);
    accentRimMat.color.setHex(accentHex);
    accentRimMat.emissive.setHex(accentHex);
    lastPaint = 0;
  });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-accent', 'data-skin', 'data-festival'] });

  const ro = new ResizeObserver(() => {
    const w = shellEl.clientWidth || 360;
    const h = shellEl.clientHeight || 520;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  });
  ro.observe(shellEl);

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let rafId = 0;
  let lastT = performance.now();

  function frame(now: number) {
    rafId = 0;
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;

    if (!dragging) {
      dragX += (0 - dragX) * Math.min(1, dt * 3.8);
      dragY += (0 - dragY) * Math.min(1, dt * 3.8);
    }
    if (tiltAnim > 0) tiltAnim = Math.max(0, tiltAnim - dt * 1.4);

    if (transAnim > 0) {
      transAnim += dt * 1.15;
      if (transAnim >= 1) transAnim = 0;
    }
    if (state.scene === 'scribe' && !reduced) {
      scribeAnim += dt * 0.52;
      if (scribeAnim > 1.35) scribeAnim = 0;
    }
    if (rippleAnim > 0) {
      rippleAnim = Math.max(0, rippleAnim - dt * 2.1);
    }

    const idleYaw = reduced ? -0.18 : Math.sin(now * 0.0009) * 0.14 - 0.14;
    const spinBurst = Math.sin(tiltAnim * Math.PI) * 0.45;
    root.rotation.y = idleYaw + dragY + spinBurst;
    root.rotation.x = 0.05 + dragX;
    root.position.y = reduced ? 0 : Math.sin(now * 0.0014) * 0.05;

    const morphing = now - morphStart < MORPH_MS + 350;
    const fastAnim = transAnim > 0 || morphing || rippleAnim > 0 || state.scene === 'scribe' || state.scene === 'backup' || state.scene === 'privacy';
    if (fastAnim || now - lastPaint > 64 || lastPaint === 0) {
      paintScreen(now);
    }

    renderer.render(scene, camera);
    if (!document.hidden) rafId = requestAnimationFrame(frame);
  }

  rafId = requestAnimationFrame(frame);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    } else if (!document.hidden && !rafId) {
      lastT = performance.now();
      rafId = requestAnimationFrame(frame);
    }
  });

  window.addEventListener('pagehide', () => {
    cancelAnimationFrame(rafId);
    ro.disconnect();
    mo.disconnect();
    screenTex.dispose();
    renderer.dispose();
  });

  return true;
}
