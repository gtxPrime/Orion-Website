import * as THREE from 'three';
import { SHAPE_GRID_ORDER, faApp } from '../data/faApps';
import { getFestivalSpec, resolveAutoFestival } from '../data/festivals';
import { getDrawerShotImages, preloadDrawerShots } from './assetCache';
import { createDrawerPainter } from './drawerScreen';
import { getBrandTileCanvas } from './brandTilesCanvas';
import { SHAPE_INDEX, SHAPE_POINTS, lerpShape, shapePoints } from './iconShapes';

/**
 * Lightweight procedural equirectangular studio map so metallic brushed titanium
 * gets crisp softbox reflections in <3ms without RoomEnvironment/PMREM compile hitch.
 */
function createStudioEnvTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, 128);
  bg.addColorStop(0, '#4a4e5a');
  bg.addColorStop(0.35, '#181a20');
  bg.addColorStop(0.65, '#0c0d11');
  bg.addColorStop(1, '#262932');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 128);

  // Warm key softbox
  const warm = ctx.createRadialGradient(72, 34, 4, 72, 34, 62);
  warm.addColorStop(0, 'rgba(255, 248, 236, 0.95)');
  warm.addColorStop(0.45, 'rgba(255, 240, 220, 0.35)');
  warm.addColorStop(1, 'rgba(255, 240, 220, 0)');
  ctx.fillStyle = warm;
  ctx.fillRect(0, 0, 160, 100);

  // Cool secondary rim strip
  const cool = ctx.createRadialGradient(204, 42, 3, 204, 42, 48);
  cool.addColorStop(0, 'rgba(180, 212, 255, 0.85)');
  cool.addColorStop(0.5, 'rgba(136, 184, 255, 0.22)');
  cool.addColorStop(1, 'rgba(136, 184, 255, 0)');
  ctx.fillStyle = cool;
  ctx.fillRect(140, 0, 116, 100);

  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** Critically damped settle: no ringing, so outlines never wobble through odd in-between shapes. */
function settle(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const k = 7.5 * t;
  return (1 - Math.exp(-k) * (1 + k)) / (1 - Math.exp(-7.5) * 8.5);
}

/** Trace a resampled outline at (x, y), size s, turned by `ang` radians about its centre. */
function traceShapeTurned(ctx: CanvasRenderingContext2D, pts: Float32Array, x: number, y: number, s: number, ang: number) {
  const cx = x + s / 2;
  const cy = y + s / 2;
  const c = Math.cos(ang);
  const sn = Math.sin(ang);
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) {
    const dx = (pts[i] - 0.5) * s;
    const dy = (pts[i + 1] - 0.5) * s;
    const px = cx + dx * c - dy * sn;
    const py = cy + dx * sn + dy * c;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** Spring-like ease-out with a soft overshoot, like Compose's medium-bouncy spring. */
function springOut(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return 1 - Math.exp(-6.2 * t) * Math.cos(7.4 * t) * (1 - t * 0.15);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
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

function createRoundedScreenGeometry(w: number, h: number, r: number): THREE.ShapeGeometry {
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

function createFloorGlowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 122);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
  grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.16)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getLiveAccentCss(): string {
  return getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#F56A36';
}

function getLiveAccentHex(): number {
  try {
    return new THREE.Color(getLiveAccentCss()).getHex();
  } catch {
    return 0xf56a36;
  }
}

/** Per-tile morph length, layout reflow length, and their worst-case wave delays. */
const MORPH_MS = 680;
const LAYOUT_MS = 540;

export function initUnifiedPhoneStage(stageEl: HTMLElement, canvas: HTMLCanvasElement): boolean {
  const video = document.querySelector<HTMLVideoElement>('[data-hero-video]');
  const heroSlot = document.querySelector<HTMLElement>('[data-phone-slot="hero"]');
  const trSlot = document.querySelector<HTMLElement>('[data-phone-slot="transitions"]');
  const shapeSlot = document.querySelector<HTMLElement>('[data-phone-slot="shape"]');
  const transScene = document.querySelector<HTMLElement>('[data-transitions-scene]');
  const trHead = transScene?.querySelector<HTMLElement>('.tr-head');
  const trDock = transScene?.querySelector<HTMLElement>('.tr-dock-wrap');
  const trMega = transScene?.querySelector<HTMLElement>('[data-mega-word]');
  const shapeScene = document.querySelector<HTMLElement>('[data-shape-scene]');

  if (!heroSlot || !trSlot || !shapeSlot || !transScene || !shapeScene) {
    return false;
  }

  // Low-end phones keep the full 3D stage, just rendered with fewer pixels and no MSAA.
  const perf = (window as unknown as { __orionPerf?: { lite?: boolean; fxLow?: boolean; phone?: boolean } }).__orionPerf;
  const lite = Boolean(perf?.lite);
  // Budget phones (fx-low): skip MSAA, render fewer pixels and use cheaper materials (no clearcoat).
  // Strong phones on a good connection get the full glossy phone. Resolution adapts to frame speed.
  const phone = Boolean(perf?.phone);
  const cheap = lite || Boolean(perf?.fxLow);
  // Start low so the phone is on screen fast; step up to sharper rendering while frames stay quick.
  // A good connection (not data saver, not 2g/3g) raises the ceiling on phones.
  const goodNet = !(perf as { slowNet?: boolean } | undefined)?.slowNet;
  const maxDpr = lite ? 1 : phone ? (cheap ? (goodNet ? 1.5 : 1.1) : 2) : 1.5;
  const minDpr = cheap ? 0.75 : 1;
  let curDpr = Math.min(window.devicePixelRatio || 1, cheap ? minDpr : phone ? 1.5 : maxDpr);
  // A "strong" phone whose frames still come late at the lowest resolution drops to the light set
  let fxDropped = cheap || !phone;
  let slowAtFloor = 0;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !cheap,
      alpha: true,
      powerPreference: 'high-performance',
    });
  } catch {
    return false;
  }

  renderer.setPixelRatio(curDpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.16;

  const scene = new THREE.Scene();
  const fov = 30;
  const camZ = 10.5;
  let vw = window.innerWidth || 1440;
  let vh = window.innerHeight || 860;
  const camera = new THREE.PerspectiveCamera(fov, vw / vh, 0.1, 50);
  camera.position.set(0, 0, camZ);
  renderer.setSize(vw, vh, false);

  const envTex = createStudioEnvTexture();
  scene.environment = envTex;

  const root = new THREE.Group();
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  root.rotation.y = reduced ? -0.22 : -0.72;
  root.rotation.x = 0.05;
  scene.add(root);

  const bodyW = 1.98;
  const bodyH = 4.30;
  const bodyR = 0.25;
  const bodyD = 0.16;
  const totalWorldPhoneH = bodyH + 0.056; // chassis + bevels

  // 1. Brushed gunmetal titanium unibody chassis
  const chassisGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(bodyW, bodyH, bodyR), {
    depth: bodyD,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.026,
    bevelSegments: 5,
    curveSegments: 20,
  });
  chassisGeo.center();

  const titaniumMat = cheap
    ? new THREE.MeshStandardMaterial({ color: 0x24262d, metalness: 0.92, roughness: 0.2 })
    : new THREE.MeshPhysicalMaterial({
        color: 0x24262d,
        metalness: 0.92,
        roughness: 0.22,
        clearcoat: 0.6,
        clearcoatRoughness: 0.16,
      });
  root.add(new THREE.Mesh(chassisGeo, titaniumMat));

  // 2. Obsidian front inner bezel
  const bezelMesh = new THREE.Mesh(
    new THREE.ShapeGeometry(createRoundedRectShape(bodyW - 0.03, bodyH - 0.03, bodyR - 0.01), 20),
    new THREE.MeshStandardMaterial({ color: 0x070709, metalness: 0.2, roughness: 0.35 })
  );
  bezelMesh.position.z = bodyD / 2 + 0.0285;
  root.add(bezelMesh);

  // 3. Matte ceramic backplate + raised camera island (visible on 360deg flight & orbit drag)
  const backZ = -(bodyD / 2 + 0.0285);
  const backPlate = new THREE.Mesh(
    new THREE.ShapeGeometry(createRoundedRectShape(bodyW - 0.03, bodyH - 0.03, bodyR - 0.01), 20),
    cheap
      ? new THREE.MeshStandardMaterial({ color: 0x15161a, metalness: 0.15, roughness: 0.6 })
      : new THREE.MeshPhysicalMaterial({ color: 0x15161a, metalness: 0.15, roughness: 0.65, clearcoat: 0.2 })
  );
  backPlate.rotation.y = Math.PI;
  backPlate.position.z = backZ;
  root.add(backPlate);

  const camIslandGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(0.68, 1.18, 0.16), {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 3,
    curveSegments: 12,
  });
  camIslandGeo.center();
  const camIsland = new THREE.Mesh(camIslandGeo, titaniumMat);
  camIsland.position.set(-0.46, 1.32, backZ - 0.025);
  root.add(camIsland);

  let accentHex = getLiveAccentHex();
  let accentCss = getLiveAccentCss();
  const accentRingMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.24,
    metalness: 0.75,
    roughness: 0.25,
  });

  [-0.25, 0.25].forEach((offsetY, idx) => {
    const cyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.03, 28),
      new THREE.MeshStandardMaterial({ color: 0x0a0b0e, metalness: 0.85, roughness: 0.18 })
    );
    cyl.rotation.x = Math.PI / 2;
    cyl.position.set(-0.46, 1.32 + offsetY, backZ - 0.056);
    root.add(cyl);

    if (idx === 0) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.014, 12, 32), accentRingMat);
      ring.position.set(-0.46, 1.32 + offsetY, backZ - 0.068);
      root.add(ring);
    }
  });

  // 4. Physical side keys
  const sideBtnMat = new THREE.MeshStandardMaterial({ color: 0x353840, metalness: 0.9, roughness: 0.24 });
  const volMesh = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.52, 0.046), sideBtnMat);
  volMesh.position.set(bodyW / 2 + 0.026, 0.72, 0);
  root.add(volMesh);

  const pwrMesh = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.26, 0.046), accentRingMat);
  pwrMesh.position.set(bodyW / 2 + 0.026, 0.14, 0);
  root.add(pwrMesh);

  // 5. High-DPI Dynamic Canvas Screen (drives Hero Video, the drawer + its 13 page transitions, & Shape Icon Grid inside true 3D glass!)
  const scrW = 1.84;
  const scrH = 4.08;
  const scrR = 0.185;
  const scrGeo = createRoundedScreenGeometry(scrW, scrH, scrR);

  // The screen is drawn in 486x1080 units on a supersampled canvas so app icons and labels stay
  // sharp when the 3D phone fills a high-density screen.
  const SS = lite ? 1.25 : 2;
  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = Math.round(486 * SS);
  screenCanvas.height = Math.round(1080 * SS);
  const sCtx = screenCanvas.getContext('2d')!;
  sCtx.setTransform(SS, 0, 0, SS, 0, 0);
  sCtx.fillStyle = '#0B0B0C';
  sCtx.fillRect(0, 0, 486, 1080);

  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  screenTex.minFilter = THREE.LinearFilter;
  screenTex.magFilter = THREE.LinearFilter;
  screenTex.generateMipmaps = false;

  const screenMesh = new THREE.Mesh(scrGeo, new THREE.MeshBasicMaterial({ map: screenTex, color: 0xffffff }));
  screenMesh.position.z = bodyD / 2 + 0.03;
  root.add(screenMesh);

  // 6. Specular front cover glass + punch-hole lens
  const glassMesh = new THREE.Mesh(
    createRoundedScreenGeometry(scrW + 0.01, scrH + 0.01, scrR),
    cheap
      ? new THREE.MeshStandardMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.065,
          roughness: 0.08,
          metalness: 0.1,
          depthWrite: false,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.065,
          roughness: 0.06,
          metalness: 0.1,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04,
          depthWrite: false,
        })
  );
  glassMesh.position.z = bodyD / 2 + 0.033;
  root.add(glassMesh);

  const camOuter = new THREE.Mesh(new THREE.CircleGeometry(0.042, 24), new THREE.MeshBasicMaterial({ color: 0x050507 }));
  camOuter.position.set(0, scrH / 2 - 0.13, bodyD / 2 + 0.034);
  root.add(camOuter);

  const camLens = new THREE.Mesh(new THREE.CircleGeometry(0.019, 16), new THREE.MeshBasicMaterial({ color: 0x263f66 }));
  camLens.position.set(0.004, scrH / 2 - 0.128, bodyD / 2 + 0.035);
  root.add(camLens);

  // 7. Soft floor glow directly beneath 3D Phone
  const floorTex = createFloorGlowTexture();
  const isLightTheme = () => document.documentElement.getAttribute('data-theme') === 'light';
  const floorMat = new THREE.MeshBasicMaterial({
    map: floorTex,
    color: isLightTheme() ? 0x161412 : accentHex,
    transparent: true,
    opacity: isLightTheme() ? 0.2 : 0.32,
    depthWrite: false,
  });
  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 1.7), floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(0, -2.52, -0.2);
  root.add(floorMesh);

  // 8. Lighting
  scene.add(new THREE.AmbientLight(0xf2efe8, 0.5));
  const keyLight = new THREE.DirectionalLight(0xfff7ec, 1.4);
  keyLight.position.set(3.5, 4.5, 6.0);
  scene.add(keyLight);

  const accentRim = new THREE.PointLight(accentHex, 8.0, 16, 1.6);
  accentRim.position.set(-3.2, -0.8, 3.2);
  scene.add(accentRim);

  const coolFill = new THREE.PointLight(0x88b8ff, 3.2, 14, 1.8);
  coolFill.position.set(3.4, 2.2, -2.5);
  scene.add(coolFill);

  const isFestiveSkin = () =>
    document.documentElement.getAttribute('data-skin') === 'velvet' &&
    !document.documentElement.hasAttribute('data-accent');

  const getActiveFestival = () => {
    const f = document.documentElement.getAttribute('data-festival');
    return getFestivalSpec(f || resolveAutoFestival());
  };

  let activeFestSpec = getActiveFestival();
  const festiveGoldLight = new THREE.PointLight(
    activeFestSpec.pointHex,
    isFestiveSkin() ? 5.0 : 0,
    14,
    1.7
  );
  festiveGoldLight.position.set(3.2, 1.8, 3.0);
  scene.add(festiveGoldLight);

  // Orbiting 3D ambient festival motes around hardware when Festive is active
  const snowCount = 54;
  const snowPos = new Float32Array(snowCount * 3);
  const snowColors = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = (Math.random() - 0.5) * 4.4;
    snowPos[i * 3 + 1] = (Math.random() - 0.5) * 5.6;
    snowPos[i * 3 + 2] = (Math.random() - 0.5) * 2.2;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowColorAttr = new THREE.BufferAttribute(snowColors, 3);
  snowGeo.setAttribute('color', snowColorAttr);

  const syncFestivalMoteColors = () => {
    const cTmp = new THREE.Color();
    const pal = activeFestSpec.moteColors;
    for (let i = 0; i < snowCount; i++) {
      cTmp.set(pal[i % pal.length]);
      snowColorAttr.setXYZ(i, cTmp.r, cTmp.g, cTmp.b);
    }
    snowColorAttr.needsUpdate = true;
  };
  syncFestivalMoteColors();

  const snowMat = new THREE.PointsMaterial({
    size: 0.072,
    map: floorTex,
    transparent: true,
    opacity: isFestiveSkin() && activeFestSpec.showPhoneMotes ? 0.82 : 0,
    vertexColors: true,
    depthWrite: false,
  });
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.visible = isFestiveSkin() && activeFestSpec.showPhoneMotes;
  root.add(snowPoints);

  // Real on-device screens (hero still + the home the drawer opens over), and Font Awesome app tiles
  const shotImages: HTMLImageElement[] = getDrawerShotImages();
  const drawerPainter = createDrawerPainter(shotImages[1], cheap, SS);
  let screenDirty = true;
  let lastPaintKey = '';
  preloadDrawerShots().then(() => {
    screenDirty = true;
  });
  shotImages.forEach((img) => {
    img.addEventListener('load', () => (screenDirty = true));
  });
  const brandCanvases = SHAPE_GRID_ORDER.map((id) => ({
    id,
    label: faApp(id).label,
    canvas: getBrandTileCanvas(id),
  }));
  // A diagonal light band that sweeps across each tile while it morphs
  const sweepCanvas = (() => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const g = c.getContext('2d')!;
    const grad = g.createLinearGradient(0, 64, 64, 0);
    grad.addColorStop(0.3, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.55)');
    grad.addColorStop(0.7, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    return c;
  })();

  // External state driven by Hero, Transitions, & Shape
  let trIdx = 0;
  let trT = 0.36;
  let shapeName = 'squircle';
  let shapeCols = 4;
  let shapeLabels = true;
  let shapeMonochrome = false;

  window.addEventListener('orion:transition-update', (e: Event) => {
    const d = (e as CustomEvent<{ idx: number; t: number }>).detail;
    if (d) {
      trIdx = d.idx;
      trT = d.t;
      screenDirty = true;
    }
  });

  // Morph + reflow + phone kick state for the icon-shape scene
  let morphFrom = 'squircle';
  let morphStart = -1e9;
  let prevCols = 4;
  let layoutStart = -1e9;
  let kickStart = -1e9;
  let kickDir = 1;
  let kickAmp = 0;
  const morphBuf = new Float32Array(SHAPE_POINTS * 2);

  window.addEventListener('orion:shape-update', (e: Event) => {
    const d = (e as CustomEvent<{ shape: string; cols: number; showLabels?: boolean; monochrome?: boolean }>).detail;
    if (d) {
      const now = performance.now();
      if (d.shape !== shapeName) {
        morphFrom = shapeName;
        morphStart = now;
        const delta = (SHAPE_INDEX[d.shape] ?? 0) - (SHAPE_INDEX[shapeName] ?? 0);
        kickDir = delta >= 0 ? 1 : -1;
        kickAmp = 1;
        kickStart = now;
        shapeName = d.shape;
      }
      if (d.cols !== shapeCols) {
        prevCols = shapeCols;
        layoutStart = now;
        if (now - kickStart > 220) {
          kickDir = d.cols > shapeCols ? 1 : -1;
          kickAmp = 0.42;
          kickStart = now;
        }
        shapeCols = d.cols;
      }
      if (typeof d.showLabels === 'boolean') shapeLabels = d.showLabels;
      if (typeof d.monochrome === 'boolean') shapeMonochrome = d.monochrome;
      screenDirty = true;
    }
  });

  const shapeAnimating = (now: number) =>
    now - morphStart < MORPH_MS + 420 || now - layoutStart < LAYOUT_MS + 260;

  let lightThemeCached = isLightTheme();
  const mo = new MutationObserver(() => {
    lightThemeCached = isLightTheme();
    accentCss = getLiveAccentCss();
    accentHex = getLiveAccentHex();
    accentRim.color.setHex(accentHex);
    accentRingMat.color.setHex(accentHex);
    accentRingMat.emissive.setHex(accentHex);
    floorMat.color.setHex(lightThemeCached ? 0x161412 : accentHex);
    const fest = isFestiveSkin();
    activeFestSpec = getActiveFestival();
    const showMotes = fest && activeFestSpec.showPhoneMotes;
    festiveGoldLight.color.setHex(activeFestSpec.pointHex);
    festiveGoldLight.intensity = fest ? 5.0 : 0;
    snowPoints.visible = showMotes;
    snowMat.opacity = showMotes ? 0.82 : 0;
    syncFestivalMoteColors();
    screenDirty = true;
    forceRender = true;
  });
  mo.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-accent', 'data-skin', 'data-festival', 'data-theme'],
  });

  // Helper draw routines onto 486x1080 screenCanvas
  function drawVideoFrame(alpha = 1) {
    if (alpha <= 0.01) return;
    sCtx.save();
    sCtx.globalAlpha = alpha;
    if (video && video.readyState >= 2) {
      sCtx.drawImage(video, 0, 0, 486, 1080);
    } else if (shotImages[0]?.complete && shotImages[0].naturalWidth > 0) {
      sCtx.drawImage(shotImages[0], 0, 0, 486, 1080);
    } else {
      sCtx.fillStyle = '#0B0B0C';
      sCtx.fillRect(0, 0, 486, 1080);
    }
    sCtx.restore();
  }

  function drawTransitionsFrame(alpha = 1) {
    if (alpha <= 0.01) return;
    sCtx.save();
    sCtx.globalAlpha = alpha;
    drawerPainter.paint(sCtx, trIdx, trT);
    sCtx.restore();
  }

  function drawShapeGridFrame(alpha = 1) {
    if (alpha <= 0.01) return;
    const W = 486;
    const H = 1080;
    sCtx.save();
    sCtx.globalAlpha = alpha;

    // 1. Deep Obsidian Glass Wallpaper with subtle live accent aurora
    sCtx.fillStyle = '#0A0B0F';
    sCtx.fillRect(0, 0, W, H);
    const glow = sCtx.createRadialGradient(W * 0.25, H * 0.22, 10, W * 0.35, H * 0.28, 340);
    glow.addColorStop(0, accentCss);
    glow.addColorStop(1, 'rgba(10,11,15,0)');
    sCtx.save();
    sCtx.globalAlpha = alpha * 0.16;
    sCtx.fillStyle = glow;
    sCtx.fillRect(0, 0, W, H);
    sCtx.restore();

    // 2. Authentic Android Status Bar (Clock left + Shape Pill + Cellular/Wi-Fi/Battery right)
    sCtx.fillStyle = '#ECE9E1';
    sCtx.font = '600 18px system-ui, -apple-system, sans-serif';
    sCtx.textBaseline = 'top';
    sCtx.textAlign = 'left';
    sCtx.fillText('8:24', 30, 56);

    // Crisp frosted shape pill badge below punch-hole camera
    const tagText = shapeName.toUpperCase();
    sCtx.font = '700 13px system-ui, -apple-system, sans-serif';
    const tagW = Math.max(94, Math.round(sCtx.measureText(tagText).width + 32));
    const tagX = Math.round((W - tagW) / 2);
    sCtx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    sCtx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    sCtx.lineWidth = 1.4;
    sCtx.beginPath();
    sCtx.roundRect(tagX, 94, tagW, 28, 14);
    sCtx.fill();
    sCtx.stroke();
    sCtx.fillStyle = accentCss;
    sCtx.textAlign = 'center';
    sCtx.textBaseline = 'middle';
    sCtx.fillText(tagText, W / 2, 108.5);

    // Cellular bars + Battery indicator
    sCtx.fillStyle = '#ECE9E1';
    for (let b = 0; b < 4; b++) {
      const bh = 5 + b * 2.5;
      sCtx.fillRect(W - 86 + b * 5, 70 - bh, 3, bh);
    }
    // Battery capsule
    sCtx.strokeStyle = 'rgba(236, 233, 225, 0.72)';
    sCtx.lineWidth = 1.6;
    sCtx.beginPath();
    sCtx.roundRect(W - 58, 57, 26, 13, 3.5);
    sCtx.stroke();
    sCtx.fillStyle = '#34D399';
    sCtx.fillRect(W - 55.5, 59.5, 19, 8);
    sCtx.fillStyle = 'rgba(236, 233, 225, 0.72)';
    sCtx.fillRect(W - 31.5, 61, 2, 5);

    // 3. Real brand app grid (3x3 to 12x12). Shapes morph tile by tile in a diagonal wave;
    //    density changes reflow every tile from its old cell to its new one on a spring.
    const now = performance.now();
    const layoutFor = (cols: number) => {
      const showLabels = shapeLabels && cols <= 6;
      const padX = cols >= 8 ? 22 : 28;
      const gridW = W - padX * 2;
      const colGap = Math.max(5, Math.round(52 / cols));
      const rowGap = showLabels ? Math.round(colGap * 1.45) : colGap;
      const tileS = (gridW - colGap * (cols - 1)) / cols;
      const cellH = tileS + (showLabels ? 18 : 0);
      const totalGridH = cellH * cols + rowGap * (cols - 1);
      const startY = Math.round((H - 130 - totalGridH) / 2 + 64);
      return { cols, showLabels, padX, colGap, rowGap, tileS, startY };
    };
    const Lnew = layoutFor(shapeCols);
    const reflowing = prevCols !== shapeCols && now - layoutStart < LAYOUT_MS + 260;
    const Lold = reflowing ? layoutFor(prevCols) : Lnew;
    const newCount = Lnew.cols * Lnew.cols;
    const oldCount = reflowing ? Lold.cols * Lold.cols : 0;
    const total = Math.max(newCount, oldCount);
    const fromPts = shapePoints(morphFrom);
    const toPts = shapePoints(shapeName);
    const waveStep = Math.min(70, 300 / Math.max(1, (shapeCols - 1) * 0.71));

    for (let i = 0; i < total; i++) {
      const inNew = i < newCount;
      const inOld = reflowing && i < oldCount;
      const L = inNew ? Lnew : Lold;
      const r = Math.floor(i / L.cols);
      const c = i % L.cols;
      let x = L.padX + c * (L.tileS + L.colGap);
      let y = L.startY + r * (L.tileS + L.rowGap);
      let size = L.tileS;
      let tileAlpha = 1;
      let grow = 1;

      if (reflowing) {
        const lp = clamp((now - layoutStart - (r + c) * 9) / LAYOUT_MS, 0, 1);
        const e = springOut(lp);
        if (inNew && inOld) {
          const or = Math.floor(i / Lold.cols);
          const oc = i % Lold.cols;
          const ox = Lold.padX + oc * (Lold.tileS + Lold.colGap);
          const oy = Lold.startY + or * (Lold.tileS + Lold.rowGap);
          x = ox + (x - ox) * e;
          y = oy + (y - oy) * e;
          size = Lold.tileS + (Lnew.tileS - Lold.tileS) * e;
        } else if (inNew) {
          grow = Math.max(0, e);
          tileAlpha = clamp(lp * 2.2, 0, 1);
        } else {
          grow = 1 - lp * lp;
          tileAlpha = 1 - lp;
        }
      }
      if (tileAlpha <= 0.01 || grow <= 0.01) continue;

      // Ripple out from the grid's centre; each tile settles without ringing, twisting its
      // outline (not the glyph) and lifting slightly while a light band sweeps across it.
      const ring = Math.hypot(r - (L.cols - 1) / 2, c - (L.cols - 1) / 2);
      const mp = clamp((now - morphStart - ring * waveStep) / MORPH_MS, 0, 1);
      const live = mp > 0 && mp < 1;
      const pts = mp >= 1 ? toPts : mp <= 0 ? fromPts : lerpShape(fromPts, toPts, settle(mp), morphBuf);
      const hump = live ? Math.sin(Math.PI * Math.min(1, mp * 1.15)) : 0;
      const s = size * grow * (1 + 0.07 * hump);
      const tx = x + (size - s) / 2;
      const ty = y + (size - s) / 2;
      const turn = kickDir * 0.32 * hump * (1 - mp * 0.4);
      const entry = brandCanvases[i % brandCanvases.length];

      sCtx.save();
      sCtx.globalAlpha = alpha * tileAlpha;
      traceShapeTurned(sCtx, pts, tx, ty, s, turn);
      sCtx.save();
      sCtx.clip();
      if (shapeMonochrome) {
        sCtx.filter = 'grayscale(1) contrast(1.08)';
      }
      sCtx.drawImage(entry.canvas, tx, ty, s, s);
      if (shapeMonochrome) {
        sCtx.filter = 'none';
        sCtx.globalCompositeOperation = 'color';
        sCtx.fillStyle = accentCss;
        sCtx.fillRect(tx, ty, s, s);
      }
      if (live && hump > 0.02) {
        const sweep = (mp * 1.6 - 0.3) * s * 2;
        sCtx.globalAlpha = alpha * tileAlpha * hump * 0.6;
        sCtx.drawImage(sweepCanvas, tx - s + sweep, ty, s, s);
      }
      sCtx.restore();
      sCtx.strokeStyle = `rgba(255, 255, 255, ${(0.14 + 0.22 * hump).toFixed(3)})`;
      sCtx.lineWidth = L.cols >= 8 ? 0.8 : 1.4;
      sCtx.stroke();

      if (L.showLabels && (inNew || !Lnew.showLabels)) {
        const labelAlpha = inNew && reflowing && !Lold.showLabels ? clamp((now - layoutStart) / LAYOUT_MS, 0, 1) : 1;
        sCtx.globalAlpha = alpha * tileAlpha * labelAlpha * grow;
        sCtx.fillStyle = 'rgba(242, 239, 232, 0.82)';
        sCtx.font = L.cols === 3 ? '500 14px system-ui, sans-serif' : '500 12.5px system-ui, sans-serif';
        sCtx.textAlign = 'center';
        sCtx.textBaseline = 'top';
        sCtx.fillText(entry.label, x + size / 2, y + size + 5);
      }
      sCtx.restore();
    }

    // 4. Frosted Halcyon Bottom Search Dock with Lens Glyph & Accent Dot
    sCtx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    sCtx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    sCtx.lineWidth = 1.6;
    sCtx.beginPath();
    sCtx.roundRect(26, H - 108, W - 52, 64, 32);
    sCtx.fill();
    sCtx.stroke();

    // Magnifying glass inside search dock
    sCtx.strokeStyle = '#D8D4CC';
    sCtx.lineWidth = 2.2;
    sCtx.beginPath();
    sCtx.arc(58, H - 77, 8, 0, Math.PI * 2);
    sCtx.moveTo(64, H - 71);
    sCtx.lineTo(69, H - 66);
    sCtx.stroke();

    sCtx.fillStyle = '#9E9B94';
    sCtx.font = '500 16px system-ui, -apple-system, sans-serif';
    sCtx.textAlign = 'left';
    sCtx.textBaseline = 'middle';
    sCtx.fillText('Search apps, contacts…', 82, H - 75);

    // Accent indicator pill on right end of search bar
    sCtx.fillStyle = accentCss;
    sCtx.beginPath();
    sCtx.arc(W - 56, H - 76, 6.5, 0, Math.PI * 2);
    sCtx.fill();

    sCtx.restore();
  }

  // Interaction & Orbit Drag across ANY active slot (Hero, Transitions, Shape)
  let pointerX = 0;
  let pointerY = 0;
  let dragOrbitY = 0;
  let dragOrbitX = 0;
  let isDraggingPhone = false;
  let activeDragSlot: HTMLElement | null = null;
  let dragStartX = 0;
  let dragStartY = 0;
  let impulseY = 0;
  let impulseZ = 0;
  let entranceOffset = reduced ? 0 : -0.45;
  let emittedReady = false;

  const orbitHints = Array.from(document.querySelectorAll<HTMLElement>('[data-orbit-hint]'));

  window.addEventListener(
    'orion:intro-done',
    () => {
      entranceOffset = 0;
    },
    { once: true }
  );

  [heroSlot, trSlot, shapeSlot].forEach((slot) => {
    slot.addEventListener('pointerdown', (e) => {
      if (reduced || (e.button !== 0 && e.pointerType === 'mouse')) return;
      isDraggingPhone = true;
      activeDragSlot = slot;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      slot.setPointerCapture(e.pointerId);
      slot.classList.add('is-grabbing');
      orbitHints.forEach((h) => h.classList.add('is-hidden'));
    });
  });

  window.addEventListener(
    'pointermove',
    (e) => {
      if (reduced) return;
      if (isDraggingPhone) {
        dragOrbitY = clamp((e.clientX - dragStartX) / 135, -2.8, 2.8);
        dragOrbitX = clamp((e.clientY - dragStartY) / 220, -0.4, 0.4);
        return;
      }
      pointerX = (e.clientX / Math.max(1, vw) - 0.5) * 2;
      pointerY = (e.clientY / Math.max(1, vh) - 0.5) * 2;
    },
    { passive: true }
  );

  const releaseDrag = () => {
    if (!isDraggingPhone) return;
    isDraggingPhone = false;
    activeDragSlot?.classList.remove('is-grabbing');
    activeDragSlot = null;
    dragOrbitY = 0;
    dragOrbitX = 0;
  };
  window.addEventListener('pointerup', releaseDrag);
  window.addEventListener('pointercancel', releaseDrag);

  window.addEventListener('orion:scribe-match', () => {
    if (reduced) return;
    impulseY = 0.24;
    impulseZ = 0.06;
  });

  const trPinEl = transScene.querySelector<HTMLElement>('[data-transitions-pin]');

  // Cached page-space layout coordinates (updated cleanly via ResizeObserver, zero per-frame DOM reads!)
  let heroCenterX = vw * 0.78;
  let heroPageTop = 180;
  let heroSlotH = 480;
  let trPinCenterX = vw * 0.5;
  let trPinCenterY = vh * 0.5;
  let trSlotH = 480;
  let shapeCenterX = vw * 0.25;
  let shapePageTop = 2600;
  let shapeSlotH = 480;
  let transTopCached = 860;
  let transHeightCached = 2400;
  let shapeSceneTopCached = 2400;
  let shapeSceneHeightCached = 860;

  function syncLayoutCache() {
    const sy = window.scrollY;
    const hR = heroSlot!.getBoundingClientRect();
    const tR = trSlot!.getBoundingClientRect();
    const sR = shapeSlot!.getBoundingClientRect();
    const pR = trPinEl?.getBoundingClientRect();

    heroCenterX = hR.left + hR.width / 2;
    heroPageTop = hR.top + sy;
    heroSlotH = hR.height || heroSlotH;

    trPinCenterX = tR.left + tR.width / 2;
    trSlotH = tR.height || trSlotH;
    trPinCenterY = pR ? (tR.top - pR.top) + trSlotH / 2 : tR.top + trSlotH / 2;

    shapeCenterX = sR.left + sR.width / 2;
    shapePageTop = sR.top + sy;
    shapeSlotH = sR.height || shapeSlotH;

    transTopCached = transScene!.offsetTop;
    transHeightCached = transScene!.offsetHeight;
    shapeSceneTopCached = shapeScene!.offsetTop;
    shapeSceneHeightCached = shapeScene!.offsetHeight;
  }

  const layoutRo = new ResizeObserver(syncLayoutCache);
  [heroSlot, trSlot, shapeSlot, transScene, shapeScene].forEach((el) => layoutRo.observe(el));
  document.fonts?.ready?.then(syncLayoutCache);
  syncLayoutCache();

  const handleResize = () => {
    vw = window.innerWidth || 1440;
    vh = window.innerHeight || 860;
    camera.aspect = vw / vh;
    camera.updateProjectionMatrix();
    curDpr = Math.min(curDpr, window.devicePixelRatio || 1, maxDpr);
    renderer.setPixelRatio(curDpr);
    renderer.setSize(vw, vh, false);
    forceRender = true;
    syncLayoutCache();
  };
  window.addEventListener('resize', handleResize);

  let rafId = 0;
  let isOffscreenPaused = false;
  let trChromeReset = true;
  let lastNowMs = performance.now();
  let elapsedSec = 0;

  const startLoop = () => {
    if (rafId || document.hidden) return;
    lastNowMs = performance.now();
    rafId = requestAnimationFrame(renderFrame);
  };

  let lastFrameScrollY = -1;

  // Frames are only drawn when something on screen changed: a pinned phone at rest costs nothing.
  let forceRender = true;
  const prevPose = new Float32Array(7);
  function poseChanged(): boolean {
    const v = [root.position.x, root.position.y, root.scale.x, root.rotation.x, root.rotation.y, root.rotation.z, floorMat.opacity];
    let d = 0;
    for (let i = 0; i < 7; i++) {
      d += Math.abs(v[i] - prevPose[i]);
      prevPose[i] = v[i];
    }
    return d > 2e-5;
  }

  // Adaptive resolution: if frames keep arriving late, render fewer pixels; if they are quick
  // for a good while, step back up. Only frames that followed a drawn frame count.
  let perfFrames = 0;
  let perfSlow = 0;
  let perfFast = 0;
  let lastDrawnAt = 0;
  function trackFrameTime(nowMs: number) {
    const gap = nowMs - lastDrawnAt;
    lastDrawnAt = nowMs;
    if (gap <= 0 || gap > 120 || (lite && gap > 26)) return; // idle gap, tab switch, or the lite 30fps cadence
    perfFrames++;
    if (gap > 22) perfSlow++;
    else if (gap < 18) perfFast++;
    if (perfFrames < 40) return;
    let next = curDpr;
    if (perfSlow > 14) {
      if (!fxDropped && (perfSlow >= 30 || (curDpr <= minDpr + 0.01 && ++slowAtFloor >= 1))) {
        fxDropped = true;
        document.documentElement.classList.add('fx-low');
        window.dispatchEvent(new Event('orion:fx-low'));
      }
      next = Math.max(minDpr, curDpr * 0.85);
    }
    else if (perfFast > 24 && curDpr < maxDpr) next = Math.min(maxDpr, window.devicePixelRatio || 1, curDpr * 1.15);
    perfFrames = perfSlow = perfFast = 0;
    if (Math.abs(next - curDpr) > 0.02) {
      curDpr = next;
      renderer.setPixelRatio(curDpr);
      renderer.setSize(vw, vh, false);
      forceRender = true;
    }
  }

  const renderFrame = (nowMs: number) => {
    rafId = 0;
    if (document.hidden) return;

    // Low-end tier: while the page is at rest (no scroll, no drag) the only motion is the slow idle
    // sway and the 30fps screen video, so ~30fps is visually identical and halves GPU work.
    if (lite && !isDraggingPhone && window.scrollY === lastFrameScrollY && nowMs - lastNowMs < 30) {
      rafId = requestAnimationFrame(renderFrame);
      return;
    }
    lastFrameScrollY = window.scrollY;

    const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastNowMs) / 1000));
    lastNowMs = nowMs;
    elapsedSec += dt;
    const t = elapsedSec;

    const scrollY = window.scrollY;
    const shTop = shapePageTop - scrollY;
    const shBottom = shTop + shapeSlotH;

    // Pause WebGL render loop cleanly once user scrolls completely past 04-shape into 05-time..08-get
    if (shBottom < -60) {
      if (!isOffscreenPaused) {
        isOffscreenPaused = true;
        stageEl.style.visibility = 'hidden';
      }
      return;
    }
    if (isOffscreenPaused) {
      isOffscreenPaused = false;
      forceRender = true;
    }
    stageEl.style.visibility = 'visible';

    // Keep loop running while on screen in Acts I-III
    rafId = requestAnimationFrame(renderFrame);

    // World coordinates at z = 0 matching viewport pixels
    const worldH = 2 * camZ * Math.tan((fov * Math.PI) / 360);
    const worldW = worldH * (vw / vh);

    // Flight progress scalars directly from cached layout geometry!
    const isDesktop = vw >= 960;
    const transTop = transTopCached;
    const f1Start = isDesktop ? 0 : Math.max(0, Math.min(transTop - 180, heroPageTop + heroSlotH * 0.5 - vh * 0.55));
    const f2Start = transTop + transHeightCached - vh;
    // Desktop lands when the shape scene is centred. Phones stack the controls above the phone,
    // so land when the phone's own slot is centred: the phone ends the flight mid-screen.
    const f2End = isDesktop
      ? shapeSceneTopCached + shapeSceneHeightCached * 0.5 - vh * 0.5
      : Math.max(f2Start + vh * 0.5, shapePageTop + shapeSlotH * 0.5 - vh * 0.5);

    // p1: 0 at Hero rest -> 1 at Transitions top pinned
    const p1 = clamp((scrollY - f1Start) / Math.max(1, transTop - f1Start), 0, 1);
    // p2: 0 at Transitions bottom unpin -> 1 at Shape center settled
    const p2 = clamp((scrollY - f2Start) / Math.max(1, f2End - f2Start), 0, 1);

    const hx = heroCenterX;
    const hy = heroPageTop - scrollY + heroSlotH * 0.5;
    const hh = heroSlotH;

    const tx = trPinCenterX;
    // Unpinned above: follows transTop; pinned: trPinCenterY; unpinned below: scrolls upward
    const ty =
      scrollY < transTop
        ? trPinCenterY + (transTop - scrollY)
        : scrollY <= f2Start
          ? trPinCenterY
          : trPinCenterY - (scrollY - f2Start);
    const th = trSlotH;

    const sx = shapeCenterX;
    const sy = shTop + shapeSlotH * 0.5;
    const sh = shapeSlotH;

    let scrX = hx;
    let scrY = hy;
    let scrH = hh;
    let flight1RotY = 0;
    let flight2BankY = 0;
    let flight2BankZ = 0;
    let transitionTiltY = 0;
    let heroIdleFade = 1;

    if (p1 < 1) {
      const e1 = easeInOutCubic(p1);
      const heroPageCenterY = heroPageTop + heroSlotH * 0.5;
      // On desktop keep centered flight; on stacked mobile start strictly at Hero slot center below CTA/Scribe
      const startHy = isDesktop
        ? clamp(heroPageCenterY, vh * 0.44, vh * 0.58)
        : clamp(hy, vh * 0.46, heroPageCenterY);
      // Land exactly where the pinned phone will sit, so there is no jump when the scene pins
      const targetTy = trPinCenterY;

      scrX = hx + (tx - hx) * e1;
      scrY = startHy + (targetTy - startHy) * e1;
      scrH = hh + (th - hh) * e1;
      flight1RotY = e1 * (Math.PI * 2);
      heroIdleFade = 1 - p1;
    } else if (p2 <= 0) {
      scrX = tx;
      scrY = ty;
      scrH = th;
      flight1RotY = Math.PI * 2;
      heroIdleFade = 0;
      const trPulse = Math.sin(trT * Math.PI);
      const dir = trIdx % 2 === 0 ? -1 : 1;
      transitionTiltY = trPulse * dir * 0.18;
    } else if (p2 < 1) {
      const e2 = easeInOutCubic(p2);
      const arc2 = Math.sin(p2 * Math.PI);
      const startTy = clamp(ty, vh * 0.36, vh * 0.56);
      const endSy = vw >= 960 ? clamp(sy, vh * 0.46, vh * 0.58) : sy;

      scrX = tx + (sx - tx) * e2;
      scrY = startTy + (endSy - startTy) * e2 - arc2 * 38;
      scrH = th + (sh - th) * e2;
      flight1RotY = Math.PI * 2;
      flight2BankY = -arc2 * 0.38;
      flight2BankZ = -arc2 * 0.06;
      heroIdleFade = 0;
    } else {
      scrX = sx;
      scrY = sy;
      scrH = sh;
      flight1RotY = Math.PI * 2;
      heroIdleFade = 0;
    }

    // Fade transitions surrounding UI cleanly during Flight 2 without per-frame style churn at rest
    if (p2 > 0) {
      trChromeReset = false;
      const chromeFade = Math.max(0, 1 - p2 * 1.65);
      const tyPx = `translate3d(0, ${(-p2 * 24).toFixed(1)}px, 0)`;
      if (trHead) {
        trHead.style.opacity = String(chromeFade);
        trHead.style.transform = tyPx;
      }
      if (trDock) {
        trDock.style.opacity = String(chromeFade);
        trDock.style.transform = tyPx;
      }
      if (trMega) {
        trMega.style.opacity = String(chromeFade * 0.065);
      }
    } else if (!trChromeReset) {
      trChromeReset = true;
      if (trHead) {
        trHead.style.opacity = '';
        trHead.style.transform = '';
      }
      if (trDock) {
        trDock.style.opacity = '';
        trDock.style.transform = '';
      }
      if (trMega) {
        trMega.style.opacity = '';
      }
    }

    // Map exact pixel (scrX, scrY, scrH) -> Three.js World transform
    root.position.x = (scrX / vw - 0.5) * worldW;
    root.position.y = (0.5 - scrY / vh) * worldH;
    const targetScale = (scrH / vh) * (worldH / totalWorldPhoneH);
    // Shape/grid change: a short damped spring tilt + pop, only once the phone has settled in the scene
    const kickT = (nowMs - kickStart) / 1000;
    const kickLive = !reduced && kickT < 1.8 ? kickAmp * clamp(p2, 0, 1) : 0;
    const kickWave = kickLive ? Math.exp(-kickT * 3.2) * Math.sin(kickT * 10.5) * kickLive : 0;
    const kickPop = kickLive && kickT < 0.5 ? Math.sin((kickT / 0.5) * Math.PI) * kickLive : 0;
    root.scale.setScalar(targetScale * (1 + 0.035 * kickPop));
    root.position.y += 0.06 * kickPop * targetScale;

    // Smooth rotations
    if (!reduced) {
      impulseY *= Math.pow(0.04, dt);
      impulseZ *= Math.pow(0.04, dt);

      const baseHeroAngle = -0.22 * heroIdleFade + (p2 >= 1 ? 0.16 : 0);
      const pointerStrength = p1 > 0.05 && p1 < 0.95 ? 0.08 : 0.18;
      const targetRotY =
        baseHeroAngle +
        entranceOffset * heroIdleFade +
        flight1RotY +
        flight2BankY +
        transitionTiltY +
        pointerX * pointerStrength +
        dragOrbitY +
        impulseY * heroIdleFade +
        kickDir * 0.36 * kickWave;

      const targetRotX =
        (0.05 * heroIdleFade - pointerY * 0.11 + dragOrbitX) * (p1 > 0.05 && p1 < 0.95 ? 0.35 : 1);
      const targetRotZ =
        Math.sin(t * 0.85) * 0.012 * heroIdleFade + flight2BankZ + impulseZ * heroIdleFade - kickDir * 0.05 * kickWave;

      const damp = isDraggingPhone ? 13 : 8.5;
      root.rotation.y += (targetRotY - root.rotation.y) * Math.min(1, dt * damp);
      root.rotation.x += (targetRotX - root.rotation.x) * Math.min(1, dt * damp);
      root.rotation.z += (targetRotZ - root.rotation.z) * Math.min(1, dt * damp);
    }

    floorMat.opacity = (lightThemeCached ? 0.18 : 0.28) * (1 - Math.sin(p1 * Math.PI) * 0.5);

    if (snowPoints.visible && !reduced) {
      snowPoints.rotation.y = t * 0.14;
      const dirSign = activeFestSpec.direction === 'up' ? 1 : -1;
      const posAttr = snowGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < snowCount; i++) {
        let py = posAttr.getY(i) + dirSign * dt * (0.45 + (i % 5) * 0.12);
        if (py < -2.8) py = 2.8;
        else if (py > 2.8) py = -2.8;
        posAttr.setY(i, py);
      }
      posAttr.needsUpdate = true;
    }

    // Repaint & upload 486x1080 CanvasTexture ONLY when content/blend actually changed
    const videoKey = video && video.readyState >= 2 ? video.currentTime.toFixed(3) : 'v0';
    let nextPaintKey = '';
    if (p1 < 0.68) {
      nextPaintKey = `h:${videoKey}`;
    } else if (p1 < 1) {
      nextPaintKey = `ht:${videoKey}:${p1.toFixed(3)}:${trIdx}:${trT.toFixed(3)}`;
    } else if (p2 < 0.68) {
      nextPaintKey = `t:${trIdx}:${trT.toFixed(3)}`;
    } else if (p2 < 1) {
      nextPaintKey = `ts:${p2.toFixed(3)}:${trIdx}:${trT.toFixed(3)}:${shapeName}:${shapeCols}:${shapeLabels}:${accentCss}`;
    } else {
      nextPaintKey = `s:${shapeName}:${shapeCols}:${shapeLabels}:${accentCss}`;
    }

    if (p2 > 0.6 && shapeAnimating(nowMs)) screenDirty = true;

    let painted = false;
    if (screenDirty || nextPaintKey !== lastPaintKey) {
      painted = true;
      lastPaintKey = nextPaintKey;
      screenDirty = false;
      if (p1 < 0.68) {
        drawVideoFrame(1);
      } else if (p1 < 1) {
        const b = (p1 - 0.68) / 0.32;
        drawVideoFrame(1);
        drawTransitionsFrame(b);
      } else if (p2 < 0.68) {
        drawTransitionsFrame(1);
      } else if (p2 < 1) {
        const b = (p2 - 0.68) / 0.32;
        drawTransitionsFrame(1);
        drawShapeGridFrame(b);
      } else {
        drawShapeGridFrame(1);
      }
      screenTex.needsUpdate = true;
    }

    const moved = poseChanged();
    if (!(moved || painted || forceRender || snowPoints.visible || isDraggingPhone)) return;
    forceRender = false;
    renderer.render(scene, camera);
    trackFrameTime(nowMs);

    if (!emittedReady) {
      document.documentElement.classList.add('phone3d-on');
      emittedReady = true;
      (window as unknown as { __orionHero3DReady?: boolean }).__orionHero3DReady = true;
      window.dispatchEvent(new CustomEvent('orion:hero3d-ready'));
    }
  };

  // Wake paused WebGL stage immediately when scrolling back into Acts I-III
  const handleScrollWake = () => {
    if (isOffscreenPaused && shapePageTop - window.scrollY + shapeSlotH >= -60) {
      startLoop();
    }
  };
  window.addEventListener('scroll', handleScrollWake, { passive: true });

  const handleVisibility = () => {
    if (document.hidden) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    } else if (!isOffscreenPaused) {
      forceRender = true;
      startLoop();
    }
  };
  document.addEventListener('visibilitychange', handleVisibility);

  renderFrame(performance.now());

  // Warm up what the later scenes need (drawer pages, frosted wallpaper, icon outlines) while the
  // page is idle, so the first scroll into them doesn't stall on building it.
  const warm = () => {
    const c = document.createElement('canvas');
    c.width = 486;
    c.height = 1080;
    const g = c.getContext('2d');
    preloadDrawerShots().then(() => {
      if (g) drawerPainter.paint(g, 1, 0.5);
      Object.keys(SHAPE_INDEX).forEach((id) => shapePoints(id));
    });
  };
  const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
  if (ric) ric(warm, { timeout: 3000 });
  else setTimeout(warm, 1200);

  window.addEventListener('pagehide', () => {
    cancelAnimationFrame(rafId);
    layoutRo.disconnect();
    window.removeEventListener('pointerup', releaseDrag);
    window.removeEventListener('pointercancel', releaseDrag);
    window.removeEventListener('resize', handleResize);
    window.removeEventListener('scroll', handleScrollWake);
    document.removeEventListener('visibilitychange', handleVisibility);
    mo.disconnect();
    envTex.dispose();
    floorTex.dispose();
    snowGeo.dispose();
    snowMat.dispose();
    screenTex.dispose();
    renderer.dispose();
  });

  return true;
}
