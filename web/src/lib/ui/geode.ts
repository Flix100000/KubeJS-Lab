// The geode header and strip are drawn from the game's own block textures (nothing from Mojang
// ships in the jar). A server without client resources may not have them: then the band falls
// back to flat colours, so there is never a broken picture.
import { textureUrl } from '../icons';

export const GEODE_TEXTURES = ['smooth_basalt', 'calcite', 'amethyst_block', 'amethyst_cluster', 'large_amethyst_bud'] as const;
export type GeodeTexture = (typeof GEODE_TEXTURES)[number];

export function geodeUrl(name: GeodeTexture): string {
  return textureUrl('minecraft', `block/${name}`);
}

/** Whether a picture loads, tried with a real image like the band will use. */
function imageLoads(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image.naturalWidth > 0);
    image.onerror = () => resolve(false);
    image.src = url;
  });
}

let cached: Promise<boolean> | null = null;

/** True only when every geode texture loads; asked once per page load. */
export function loadGeodeTextures(probe: (url: string) => Promise<boolean> = imageLoads): Promise<boolean> {
  cached ??= Promise.all(GEODE_TEXTURES.map((name) => probe(geodeUrl(name)).catch(() => false))).then((all) => all.every(Boolean));
  return cached;
}

export function resetGeodeCache(): void {
  cached = null;
}
