import { expect, test } from 'vitest';
import { parseHash } from '../wiki/route.svelte';
import { RAIL_GROUPS, RAIL_ICONS, railArea, type RailId } from './rail';

test('each page lights up the rail entry it belongs to', () => {
  expect(railArea(parseHash(''))).toBe('start');
  expect(railArea(parseHash('#/start'))).toBe('start');
  expect(railArea(parseHash('#/build'))).toBe('build');
  expect(railArea(parseHash('#/build/recipe'))).toBe('build');
  expect(railArea(parseHash('#/pack'))).toBe('pack');
  expect(railArea(parseHash('#/recipes/minecraft:smelting'))).toBe('recipes');
  expect(railArea(parseHash('#/tags'))).toBe('tags');
  expect(railArea(parseHash('#/objects'))).toBe('objects');
  expect(railArea(parseHash('#/inspect/minecraft:stone'))).toBe('objects');
  expect(railArea(parseHash('#/wiki/event/ServerEvents.recipes'))).toBe('wiki');
  expect(railArea(parseHash('#/'))).toBe('editor');
});

test('every entry is in the rail exactly once and has an icon', () => {
  const all: RailId[] = ['start', 'build', 'pack', 'recipes', 'tags', 'objects', 'wiki', 'editor'];
  const listed = RAIL_GROUPS.flatMap((g) => g.items);
  expect([...listed].sort()).toEqual([...all].sort());
  for (const id of all) expect(RAIL_ICONS[id]).toMatch(/^minecraft:/);
});
