/**
 * Detects whether an exported .halcyon or .hdock setup uses Halcyon Prime subscription features,
 * aligned with Halcyon Launcher's Free vs Prime matrix (src/data/orionGuideData.ts).
 */

export type PrimeCategory = 'Clock' | 'Depth' | 'Surface' | 'Icons' | 'Drawer' | 'Motion';

export interface PrimeFeatureHit {
  id: string;
  label: string;
  category: PrimeCategory;
}

const normEnum = (v: unknown): string =>
  String(v ?? '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');

const prettyEnum = (v: string): string =>
  v
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');

const FREE_CLOCK_STYLES = new Set(['', 'DIGITAL', 'ANALOG', 'DUO_WEIGHT', 'CAPSULE', 'OUTLINE', 'NONE']);
const PRIME_DIGIT_MOTIONS = new Set(['ROLL', 'FLIP', 'MELT', 'BOUNCE']);
const FREE_ICON_SHAPES = new Set(['', 'CIRCLE', 'SQUIRCLE', 'SQUARE', 'ROUNDED_SQUARE', 'NONE']);
const PRIME_DRAWER_LAYOUTS = new Set(['CONTINUOUS_GRID', 'TEXT_ONLY', 'APP_LIBRARY']);
const FREE_TRANSITIONS = new Set(['', 'SLIDE', 'ZOOM_FADE', 'NONE']);
const FREE_APP_LAUNCHES = new Set(['', 'ZOOM', 'FADE', 'NONE']);
const PRIME_DEPTH_FX = new Set(['GLASS', 'GLOW', 'SHADOW', 'OUTLINE', 'DUOTONE', 'THREE_D', '3D']);

export function detectPrimeFeatures(
  settings: Record<string, unknown> | null | undefined,
  opts?: { drawerTabCount?: number; scribeCount?: number },
): PrimeFeatureHit[] {
  if (!settings || typeof settings !== 'object') return [];
  const hits: PrimeFeatureHit[] = [];
  const seen = new Set<string>();
  const add = (id: string, label: string, category: PrimeCategory) => {
    if (seen.has(id)) return;
    seen.add(id);
    hits.push({ id, label, category });
  };

  const depthOn = Boolean(settings.wallpaperDepthClockEnabled || settings.depthClockOnHome);
  if (depthOn) {
    if (settings.depthClockFitSubject) {
      add('depth-fit-around', 'Fit Around Depth Clock', 'Depth');
    } else {
      add('depth-clock', 'Immersive Depth Clock', 'Depth');
    }
    const face = normEnum(settings.depthClockFace);
    if (face === 'STACK' || face === 'DUO') {
      add(`depth-face-${face}`, `${prettyEnum(face)} Depth Face`, 'Depth');
    }
    const fx = normEnum(settings.depthClockFx);
    if (PRIME_DEPTH_FX.has(fx)) {
      add('depth-fx', `${fx === 'THREE_D' || fx === '3D' ? '3D' : prettyEnum(fx)} Clock FX`, 'Depth');
    }
    if (normEnum(settings.clockFill) === 'GRADIENT') {
      add('clock-gradient', 'Gradient Clock Fill', 'Clock');
    }
    const homeFx = normEnum(settings.homeBackgroundEffect);
    const blurLayer = normEnum(settings.wallpaperBlurLayer);
    if (homeFx === 'BLUR' || blurLayer.includes('BEHIND') || blurLayer.includes('SUBJECT')) {
      add('portrait-blur', 'Portrait Background-Only Blur', 'Surface');
    }
  }

  if (settings.showClock !== false) {
    const clockType = normEnum(settings.clockType);
    if (!FREE_CLOCK_STYLES.has(clockType)) {
      add('clock-style', `${prettyEnum(clockType)} Clock`, 'Clock');
    }
    const motion = normEnum(settings.clockDigitMotion);
    if (PRIME_DIGIT_MOTIONS.has(motion)) {
      add('digit-motion', `${prettyEnum(motion)} Digit Motion`, 'Motion');
    }
  }

  const drawerEffect = normEnum(settings.drawerBackgroundEffect);
  const searchStyle = normEnum(settings.searchBarStyle);
  const weatherStyle = normEnum(settings.weatherPillStyle);
  if (drawerEffect === 'GLASS' || Boolean(settings.searchBarGlass) || searchStyle === 'GLASS' || weatherStyle === 'GLASS') {
    add('frosted-glass', 'Frosted Glass Surfaces', 'Surface');
  }

  const shape = normEnum(settings.iconShape);
  if (!FREE_ICON_SHAPES.has(shape)) {
    add('icon-shape', `${prettyEnum(shape)} Icon Mask`, 'Icons');
  }

  const badge = normEnum(settings.iconBadgeEffect);
  if (badge === 'COUNT' || badge === 'NUMBER' || badge === 'NUMERIC' || badge === 'UNREAD_COUNT') {
    add('badge-count', 'Unread Count Badges', 'Icons');
  }

  const drawerMode = normEnum(settings.drawerDefaultLayoutMode);
  if (PRIME_DRAWER_LAYOUTS.has(drawerMode)) {
    add('drawer-layout', `${prettyEnum(drawerMode)} Drawer`, 'Drawer');
  }

  const tabCount = opts?.drawerTabCount ?? 0;
  if (tabCount > 4) {
    add('drawer-tabs', `${tabCount} Custom Drawer Tabs`, 'Drawer');
  }

  const transition = normEnum(settings.pageTransition);
  if (!FREE_TRANSITIONS.has(transition)) {
    add('page-transition', `${prettyEnum(transition)} Transition`, 'Motion');
  }

  const launch = normEnum(settings.appOpenAnimation);
  if (!FREE_APP_LAUNCHES.has(launch)) {
    add('app-launch', `${prettyEnum(launch)} App Launch`, 'Motion');
  }

  if ((opts?.scribeCount ?? 0) > 3) {
    add('scribe-unlimited', '4+ Scribe Gestures', 'Motion');
  }

  return hits;
}
