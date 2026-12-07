// The rail on the left: every area of Lab, always in the same place.

import type { Route } from '../wiki/route.svelte';

export type RailId = 'start' | 'build' | 'pack' | 'recipes' | 'tags' | 'objects' | 'wiki' | 'editor';

export interface RailGroup {
  /** Lang key part: `rail.group.<group>`; `main` has no heading. */
  group: 'main' | 'build' | 'lookup' | 'pro';
  items: RailId[];
}

export const RAIL_GROUPS: RailGroup[] = [
  { group: 'main', items: ['start'] },
  { group: 'build', items: ['build', 'pack'] },
  { group: 'lookup', items: ['recipes', 'tags', 'objects', 'wiki'] },
  { group: 'pro', items: ['editor'] },
];

export const RAIL_ICONS: Record<RailId, string> = {
  start: 'minecraft:amethyst_shard',
  build: 'minecraft:emerald',
  pack: 'minecraft:bundle',
  recipes: 'minecraft:knowledge_book',
  tags: 'minecraft:name_tag',
  objects: 'minecraft:book',
  wiki: 'minecraft:enchanted_book',
  editor: 'minecraft:writable_book',
};

export const RAIL_HREFS: Record<RailId, string> = {
  start: '#/start',
  build: '#/build',
  pack: '#/pack',
  recipes: '#/recipes',
  tags: '#/tags',
  objects: '#/objects',
  wiki: '#/wiki',
  editor: '#/',
};

/** The entry a page belongs to: forms belong to "Build new", one item's page to "Objects". */
export function railArea(route: Route): RailId {
  switch (route.mode) {
    case 'inspect':
      return 'objects';
    // A form opened from a My pack card belongs to My pack.
    case 'build':
      return route.id === 'packEdit' ? 'pack' : 'build';
    default:
      return route.mode;
  }
}
