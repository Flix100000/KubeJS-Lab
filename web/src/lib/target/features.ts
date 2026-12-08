// What the game can do beyond plain KubeJS 6. Tasks and forms that need a missing feature are
// hidden, so no one builds a file the game ignores.
import { getMods, getTarget, type Target } from './index';

/**
 * The recipe viewer whose KubeJS 6 events scripts can use: JEI's exist on Forge only, REI's on
 * both loaders; each needs its mod. Without a mod list (not loaded yet) JEI on Forge, REI on
 * Fabric. Null when the game has neither.
 */
export function legacyViewerOf(t: Target = getTarget()): 'JEIEvents' | 'REIEvents' | null {
  const mods = getMods();
  if (!mods) return t.loader === 'fabric' ? 'REIEvents' : 'JEIEvents';
  if (t.loader === 'forge' && mods.has('jei')) return 'JEIEvents';
  return mods.has('roughlyenoughitems') ? 'REIEvents' : null;
}

export type Feature =
  /** Biome modifiers: add features or spawns to biomes with a data file (Forge only). */
  | 'biomeModifiers'
  /** Recipe viewer events: JEI's or REI's (see legacyViewerOf). */
  | 'recipeViewer';

export function hasFeature(feature: Feature, t: Target = getTarget()): boolean {
  switch (feature) {
    case 'recipeViewer':
      return legacyViewerOf(t) !== null;
    case 'biomeModifiers':
      return t.loader !== 'fabric';
  }
}
