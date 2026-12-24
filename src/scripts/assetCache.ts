/** Real Halcyon screens, captured on device: the hero's still (before its video plays) and the home the drawer opens over. */
export const HERO_SCREEN = '/screens/depth.webp';
export const DRAWER_HOME_SCREEN = '/screens/palms.webp';
export const PHONE_SCREENS = [HERO_SCREEN, DRAWER_HOME_SCREEN] as const;

let cachedImages: HTMLImageElement[] | null = null;
let preloadPromise: Promise<HTMLImageElement[]> | null = null;

/**
 * Shared singleton loader/decoder for the phone screens, so IntroCurtain, the canvas fallback
 * and phoneStage3d reuse the same decoded HTMLImageElement instances.
 */
export function getDrawerShotImages(): HTMLImageElement[] {
  if (!cachedImages) {
    cachedImages = PHONE_SCREENS.map((src) => {
      const img = new Image();
      img.decoding = 'async';
      (img as HTMLImageElement & { fetchPriority?: string }).fetchPriority = 'high';
      img.src = src;
      return img;
    });
  }
  return cachedImages;
}

function whenDecoded(img: HTMLImageElement): Promise<void> {
  return new Promise<void>((resolve) => {
    const done = () => {
      if (img.decode) img.decode().catch(() => {}).finally(resolve);
      else resolve();
    };
    if (img.complete && img.naturalWidth > 0) return done();
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', () => resolve(), { once: true });
  });
}

/** Resolves once both screens are decoded. */
export function preloadDrawerShots(): Promise<HTMLImageElement[]> {
  if (!preloadPromise) {
    const imgs = getDrawerShotImages();
    preloadPromise = Promise.allSettled(imgs.map(whenDecoded)).then(() => imgs);
  }
  return preloadPromise;
}
