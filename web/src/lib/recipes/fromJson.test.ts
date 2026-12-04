import { expect, test } from 'vitest';
import type { RecipeKey, RecipeType } from '../wiki/data';
import type { RecipeCatalog } from './catalog';
import { callFromJson } from './fromJson';
import type { Widget } from './model';

const key = (name: string, extra: Partial<RecipeKey> = {}): RecipeKey => ({ names: [name], component: name, role: 'other', optional: false, excluded: false, ...extra });

const shapeless: RecipeType = {
  id: 'minecraft:crafting_shapeless',
  hidden: false,
  keys: [key('result', { role: 'output' }), key('ingredients', { role: 'input' }), key('category', { optional: true, excluded: true, defaultValue: 'MISC' })],
  constructors: [['result', 'ingredients']],
  functions: [],
};

const catalog: RecipeCatalog = {
  types: [shapeless],
  enums: new Map(),
  keyWidget: (k): Widget => (k.names[0] === 'result' ? { kind: 'item' } : k.names[0] === 'ingredients' ? { kind: 'list', of: { kind: 'ingredient' } } : { kind: 'text' }) as Widget,
};

const ironFromBlock = {
  group: 'iron_ingot',
  category: 'misc',
  result: { id: 'minecraft:iron_ingot', count: 9 },
  ingredients: [[{ item: 'minecraft:iron_block' }]],
  type: 'minecraft:crafting_shapeless',
};

test('a vanilla recipe with a recipe book group opens in the form and keeps its group', () => {
  const call = callFromJson(ironFromBlock, catalog, 'event');
  expect(call).not.toBeNull();
  expect(call!.extra).toEqual([".group('iron_ingot')"]);
  expect(call!.values.result).toEqual({ kind: 'item', id: 'minecraft:iron_ingot', count: 9, components: '' });
});

test('an empty group is left out', () => {
  const call = callFromJson({ ...ironFromBlock, group: '' }, catalog, 'event');
  expect(call!.extra).toEqual([]);
});

test('keys the form does not know still fall back to JSON', () => {
  expect(callFromJson({ ...ironFromBlock, show_notification: false }, catalog, 'event')).toBeNull();
  expect(callFromJson({ ...ironFromBlock, group: 5 }, catalog, 'event')).toBeNull();
});
