// Data pack folders. Minecraft 1.20 spells most of them in the plural (`loot_tables`,
// `tags/items`). The forms name a folder by a short key (`loot_table`, `tags/item`); this module
// turns the key into the folder name the game reads.

/** Folder keys and the folder names Minecraft 1.20 uses for them. */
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
const KEYS = Object.fromEntries(Object.entries(PLURAL).map(([key, folder]) => [folder, key]));

/** A folder key (`loot_table`) as the game's folder name (`loot_tables`). */
export function dataFolder(key: string): string {
  return PLURAL[key] ?? key;
}

/** A folder (or a path in one) back to its key: `loot_tables/blocks` → `loot_table/blocks`. */
export function canonicalFolder(folder: string): string {
  if (folder in KEYS) return KEYS[folder];
  for (const [name, key] of Object.entries(KEYS)) if (folder.startsWith(`${name}/`)) return key + folder.slice(name.length);
  return folder;
}

/** A regular expression source that matches the key's folder. */
export const folderPattern = (key: string): string => escape(dataFolder(key));

/** `minecraft:blocks/stone` in `loot_table` → `data/minecraft/loot_tables/blocks/stone.json`. */
export function dataPath(key: string, id: string, ext = '.json'): string {
  const at = id.indexOf(':');
  const [ns, path] = at < 0 ? ['minecraft', id] : [id.slice(0, at), id.slice(at + 1)];
  return `data/${ns}/${dataFolder(key)}/${path}${ext}`;
}

/** The id of a file in the key's folder; null for other files. */
export function dataIdOf(key: string, path: string, ext = '.json'): string | null {
  const m = path.match(new RegExp(`^data/([^/]+)/${folderPattern(key)}/(.+)${escape(ext)}$`));
  return m ? `${m[1]}:${m[2]}` : null;
}

/** Forge's biome modifier folder under a namespace (Fabric has none; see data/biome.ts). */
export const BIOME_MODIFIER_FOLDER = 'forge/biome_modifier';

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
