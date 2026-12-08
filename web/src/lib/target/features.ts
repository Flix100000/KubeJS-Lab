// What the target's game can do. Tasks and forms that need a missing feature are hidden, so no
// one builds a file the game ignores.
import { getMods, getTarget, isLegacy, type Target } from './index';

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
  /** Enchantments as data files (Minecraft 1.21). */
  | 'dataEnchantments'
  /** Paintings as data files (Minecraft 1.21). */
  | 'dataPaintings'
  /** Jukebox songs as data files (Minecraft 1.21). */
  | 'jukeboxSongs'
  /** Biome modifiers: add features or spawns to biomes with a data file (NeoForge, Forge). */
  | 'biomeModifiers'
  /** Global loot modifiers (NeoForge, Forge). */
  | 'lootModifiers'
  /** Key bindings from scripts (KubeJS 7). */
  | 'keyBinds'
  /** `ServerEvents.basicCommand` (KubeJS 7). */
  | 'basicCommands'
  /** The loader's own events through `NativeEvents` (NeoForge) or `ForgeEvents` (Forge). */
  | 'engineEvents'
  /** Recipe viewer events: KubeJS 7's own group, or on KubeJS 6 JEI's or REI's (see legacyViewerOf). */
  | 'recipeViewer'
  /** Item data components, `[custom_name=…]` (Minecraft 1.21); 1.20 uses NBT. */
  | 'dataComponents'
  /** KubeJS's own settings in `kubejs/config/common.json` (KubeJS 7; KubeJS 6 keeps a .properties file). */
  | 'kubejsJsonConfig'
  /** Recipe schemas as data files, `data/<ns>/kubejs/recipe_schema/` (KubeJS 7). */
  | 'jsonRecipeSchemas';

export function hasFeature(feature: Feature, t: Target = getTarget()): boolean {
  const legacy = isLegacy(t);
  switch (feature) {
    case 'dataEnchantments':
    case 'dataPaintings':
    case 'jukeboxSongs':
    case 'keyBinds':
    case 'basicCommands':
    case 'dataComponents':
    case 'kubejsJsonConfig':
    case 'jsonRecipeSchemas':
      return !legacy;
    case 'recipeViewer':
      return !legacy || legacyViewerOf(t) !== null;
    case 'biomeModifiers':
      return t.loader !== 'fabric';
    // Forge 1.20 has global loot modifiers but no built-in one that adds a table; `ForgeEvents`
    // takes the class by name, unlike `NativeEvents`. Both wait for forms of their own.
    case 'lootModifiers':
    case 'engineEvents':
      return !legacy;
  }
}
