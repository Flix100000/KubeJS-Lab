// Recipe types as people know them: "Furnace" instead of `minecraft:smelting`. Vanilla types have a
// written name and their workstation's picture; addon types read their id's words.

import { hasKey, t } from '../i18n.svelte';

const WORKSTATIONS: [RegExp, string][] = [
  [/^minecraft:crafting_/, 'minecraft:crafting_table'],
  [/^minecraft:smelting$/, 'minecraft:furnace'],
  [/^minecraft:blasting$/, 'minecraft:blast_furnace'],
  [/^minecraft:smoking$/, 'minecraft:smoker'],
  [/^minecraft:campfire_cooking$/, 'minecraft:campfire'],
  [/^minecraft:stonecutting$/, 'minecraft:stonecutter'],
  [/^minecraft:smithing_/, 'minecraft:smithing_table'],
];

/** A readable name: the written one where there is one, else the id's path as words. */
export function recipeTypeName(type: string): string {
  const key = `recipeType.${type.replace(':', '.')}`;
  if (hasKey(key)) return t(key);
  const path = type.includes(':') ? type.slice(type.indexOf(':') + 1) : type;
  const words = path.split(/[/_]+/).filter(Boolean).join(' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * The face of that block (`furnace_front` …), for when the item picture cannot be drawn: a
 * dedicated server has no renderer for block items.
 */
export function workstationFace(item: string): string {
  const name = item.replace(/^minecraft:/, '');
  return name === 'stonecutter' ? 'block/stonecutter_side' : name === 'campfire' ? 'block/campfire_log' : `block/${name}_front`;
}

/** The block a vanilla recipe type is made in, for its picture; null for anything else. */
export function recipeTypeIcon(type: string): string | null {
  return WORKSTATIONS.find(([pattern]) => pattern.test(type))?.[1] ?? null;
}
