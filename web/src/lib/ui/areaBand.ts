// Each area wears a thin band of "its" block, so the page says where you are at a glance. The start
// page keeps the big geode instead.

import type { RailId } from '../nav/rail';

export interface AreaBand {
  /** A block texture of the game, under `minecraft:`. */
  texture: string;
  /** Its one small habit: a passing enchant glint, a knock on hover, a sculk pulse on hover. */
  effect: 'glint' | 'knock' | 'pulse' | null;
}

export const AREA_BANDS: Partial<Record<RailId, AreaBand>> = {
  build: { texture: 'block/moss_block', effect: null },
  pack: { texture: 'block/barrel_side', effect: null },
  recipes: { texture: 'block/crafting_table_front', effect: 'knock' },
  tags: { texture: 'block/chiseled_bookshelf_occupied', effect: null },
  objects: { texture: 'block/lectern_front', effect: null },
  wiki: { texture: 'block/bookshelf', effect: 'glint' },
  editor: { texture: 'block/sculk', effect: 'pulse' },
};

export function bandFor(area: RailId): AreaBand | null {
  return AREA_BANDS[area] ?? null;
}
