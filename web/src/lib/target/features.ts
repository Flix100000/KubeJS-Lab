// What the target's game can do. Tasks and forms that need a missing feature are hidden, so no
// one builds a file the game ignores.
import { getTarget, isLegacy, type Target } from './index';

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
  /** `BlockEvents.drops` and `EntityEvents.drops` (KubeJS 7). */
  | 'dropEvents'
  /** Key bindings from scripts (KubeJS 7). */
  | 'keyBinds'
  /** One recipe viewer event group for JEI, REI and EMI (KubeJS 7). */
  | 'recipeViewerEvents'
  /** `ServerEvents.basicCommand` (KubeJS 7). */
  | 'basicCommands'
  /** The loader's own events through `NativeEvents` (NeoForge) or `ForgeEvents` (Forge). */
  | 'engineEvents'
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
    case 'dropEvents':
    case 'keyBinds':
    case 'recipeViewerEvents':
    case 'basicCommands':
    case 'dataComponents':
    case 'kubejsJsonConfig':
    case 'jsonRecipeSchemas':
      return !legacy;
    case 'biomeModifiers':
      return t.loader !== 'fabric';
    // Forge 1.20 has global loot modifiers but no built-in one that adds a table; `ForgeEvents`
    // takes the class by name, unlike `NativeEvents`. Both wait for forms of their own.
    case 'lootModifiers':
    case 'engineEvents':
      return !legacy;
  }
}
