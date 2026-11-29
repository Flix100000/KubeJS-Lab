// What the recipe form needs from the dump: every recipe type that can be created, and the
// constants of the enums its keys use (e.g. the crafting book category).

import { loadClass, loadRecipes, type RecipeKey, type RecipeType } from '../wiki/data';
import { widgetFor, type Widget } from './model';

/**
 * Recipe types that are other names for one Minecraft type (KubeJS registers both spellings), and
 * the abstract cooking schema: folded away in the type list so beginners see each type once.
 */
export const TYPE_ALIASES: Record<string, string> = {
  'minecraft:shaped': 'minecraft:crafting_shaped',
  'kubejs:shaped': 'minecraft:crafting_shaped',
  'minecraft:shapeless': 'minecraft:crafting_shapeless',
  'kubejs:shapeless': 'minecraft:crafting_shapeless',
  'minecraft:cooking': 'minecraft:smelting',
};

/** The types most recipes use, in the order the type list shows them first. */
export const COMMON_TYPES = [
  'minecraft:crafting_shaped',
  'minecraft:crafting_shapeless',
  'minecraft:smelting',
  'minecraft:blasting',
  'minecraft:smoking',
  'minecraft:campfire_cooking',
  'minecraft:stonecutting',
  'minecraft:smithing_transform',
  'minecraft:smithing_trim',
];

export interface RecipeCatalog {
  types: RecipeType[];
  enums: Map<string, string[]>;
  keyWidget: (key: RecipeKey) => Widget;
}

let loading: Promise<RecipeCatalog> | null = null;

export function loadCatalog(): Promise<RecipeCatalog> {
  loading ??= build().catch((error) => {
    loading = null;
    throw error;
  });
  return loading;
}

async function build(): Promise<RecipeCatalog> {
  const namespaces = await loadRecipes();
  const types = namespaces.flatMap((ns) => ns.types).filter((type) => !type.hidden && type.constructors.length > 0);
  // Java class names among the key types; the ones that are enums get a dropdown.
  const classes = new Set<string>();
  for (const type of types) for (const key of type.keys) if (key.type && /^[a-z][\w.]*\.[A-Z][\w$]*$/.test(key.type)) classes.add(key.type);
  const enums = new Map<string, string[]>();
  await Promise.all(
    [...classes].map(async (name) => {
      const entry = await loadClass(name).catch(() => undefined);
      // KubeJS reads enums by their lower-case names, as recipe JSON writes them.
      if (entry?.kind === 'enum') enums.set(name, entry.enumConstants.map((c) => c.toLowerCase()));
    }),
  );
  const enumSet = new Set(enums.keys());
  return { types, enums, keyWidget: (key) => widgetFor(key, enumSet) };
}
