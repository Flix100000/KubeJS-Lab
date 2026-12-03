import { expect, test } from 'vitest';
import { RAIL_GROUPS } from '../nav/rail';
import { AREA_BANDS, bandFor } from './areaBand';

test('every area except Start has a band of its own block', () => {
  const areas = RAIL_GROUPS.flatMap((g) => g.items).filter((id) => id !== 'start');
  for (const area of areas) expect(AREA_BANDS[area]?.texture).toMatch(/^block\//);
  expect(new Set(areas.map((a) => AREA_BANDS[a]!.texture)).size).toBe(areas.length);
});

test('the bands are the ones picked in the design', () => {
  expect(bandFor('wiki')).toEqual({ texture: 'block/bookshelf', effect: 'glint' });
  expect(bandFor('recipes')).toEqual({ texture: 'block/crafting_table_front', effect: 'knock' });
  expect(bandFor('editor')).toEqual({ texture: 'block/sculk', effect: 'pulse' });
  expect(bandFor('start')).toBeNull();
});
