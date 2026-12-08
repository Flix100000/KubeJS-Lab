// Data pack folders. Minecraft 1.21 renamed most of them to the singular (`loot_tables` →
// `loot_table`, `tags/items` → `tags/item`); 1.20 still uses the plural. The editor writes the
// target's name and reads both.
import { getTarget, isLegacy, type Target } from './index';

/** Folder names as Minecraft 1.21 spells them, and their 1.20 spelling. */
const PLURAL: Record<string, string> = {
  loot_table: 'loot_tables',
  recipe: 'recipes',
  advancement: 'advancements',
  predicate: 'predicates',
  item_modifier: 'item_modifiers',
  structure: 'structures',
  function: 'functions',
  'tags/item': 'tags/items',
  'tags/block': 'tags/blocks',
  'tags/entity_type': 'tags/entity_types',
  'tags/fluid': 'tags/fluids',
  'tags/function': 'tags/functions',
  'tags/game_event': 'tags/game_events',
};
const SINGULAR = Object.fromEntries(Object.entries(PLURAL).map(([one, many]) => [many, one]));

/** A data folder (in its 1.21 name, `loot_table`) as the target spells it. */
export function dataFolder(folder: string, t: Target = getTarget()): string {
  return isLegacy(t) ? (PLURAL[folder] ?? folder) : folder;
}

/** A folder (or a path in one) as either game spells it, in its 1.21 name: `loot_tables/blocks` → `loot_table/blocks`. */
export function canonicalFolder(folder: string): string {
  if (folder in SINGULAR) return SINGULAR[folder];
  for (const [many, one] of Object.entries(SINGULAR)) if (folder.startsWith(`${many}/`)) return one + folder.slice(many.length);
  return folder;
}

/** A regular expression source that matches the folder in either spelling. */
export function folderPattern(folder: string): string {
  const many = PLURAL[folder];
  return many ? `(?:${escape(folder)}|${escape(many)})` : escape(folder);
}

/** `minecraft:blocks/stone` in `loot_table` → `data/minecraft/loot_table/blocks/stone.json`. */
export function dataPath(folder: string, id: string, t: Target = getTarget(), ext = '.json'): string {
  const at = id.indexOf(':');
  const [ns, path] = at < 0 ? ['minecraft', id] : [id.slice(0, at), id.slice(at + 1)];
  return `data/${ns}/${dataFolder(folder, t)}/${path}${ext}`;
}

/** The id of a file in the folder, in either spelling; null for other files. */
export function dataIdOf(folder: string, path: string, ext = '.json'): string | null {
  const m = path.match(new RegExp(`^data/([^/]+)/${folderPattern(folder)}/(.+)${escape(ext)}$`));
  return m ? `${m[1]}:${m[2]}` : null;
}

/** The loader's own data namespace for biome and loot modifiers: `neoforge`, or `forge` on Forge. */
export const loaderNamespace = (t: Target = getTarget()) => (t.loader === 'forge' ? 'forge' : 'neoforge');

/** The biome modifier folder under a namespace, `neoforge/biome_modifier` or `forge/biome_modifier`. */
export const biomeModifierFolder = (t: Target = getTarget()) => `${loaderNamespace(t)}/biome_modifier`;

/** Matches the biome modifier folder of either loader. */
export const BIOME_MODIFIER_PATTERN = '(?:neoforge|forge)/biome_modifier';

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
