// Static brand imagery under /public, served through next/image (resized,
// modern formats, cached). Architectural renders use a higher quality so the
// visual result matches the originals; next.config.ts allows exactly these values.
export const RENDER_QUALITY = 85;

/**
 * Intrinsic sizes of the project renders. The home-page cards depend on them:
 * the layout sizes a card from its image's aspect ratio (as with a plain <img>).
 */
export const PROJECT_IMAGE_SIZE: Record<string, { width: number; height: number }> = {
  '/marketing/311-night.jpg': { width: 1800, height: 1198 },
  '/marketing/x11-night.jpg': { width: 1800, height: 960 },
  '/marketing/77-boulevard.jpg': { width: 2048, height: 1363 },
};

/** Intrinsic size of /public/marketing/bamx-logo.png (displayed at ~104 px wide). */
export const LOGO = { src: '/marketing/bamx-logo.png', width: 2047, height: 497 } as const;
