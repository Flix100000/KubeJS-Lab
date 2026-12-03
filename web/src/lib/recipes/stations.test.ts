import { expect, test } from 'vitest';
import { stationFor } from './stations';

test('furnace-like types put one ingredient over a flame', () => {
  for (const type of ['minecraft:smelting', 'minecraft:blasting', 'minecraft:smoking', 'minecraft:campfire_cooking']) {
    expect(stationFor(type, ['result', 'ingredient', 'xp', 'cookingTime'])).toEqual({ kind: 'cooking', inputs: ['ingredient'], result: 'result' });
  }
});

test('the stonecutter is one ingredient to a result', () => {
  expect(stationFor('minecraft:stonecutting', ['result', 'ingredient'])).toEqual({ kind: 'single', inputs: ['ingredient'], result: 'result' });
});

test('the smithing table has three slots in the game order', () => {
  expect(stationFor('minecraft:smithing_transform', ['result', 'template', 'base', 'addition'])).toEqual({ kind: 'smithing', inputs: ['template', 'base', 'addition'], result: 'result' });
  expect(stationFor('minecraft:smithing_trim', ['template', 'base', 'addition'])).toEqual({ kind: 'smithing', inputs: ['template', 'base', 'addition'], result: null });
});

test('shapeless crafting fills a 3×3 grid in any order', () => {
  expect(stationFor('minecraft:crafting_shapeless', ['result', 'ingredients'])).toEqual({ kind: 'shapeless', inputs: ['ingredients'], result: 'result' });
});

test('no station when a key it needs is missing, or for other types', () => {
  expect(stationFor('minecraft:smelting', ['result', 'input'])).toBeNull();
  expect(stationFor('minecraft:crafting_shaped', ['result', 'pattern', 'key'])).toBeNull();
  expect(stationFor('farmersdelight:cutting', ['result', 'ingredients'])).toBeNull();
});
