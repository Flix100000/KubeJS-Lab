import { expect, test } from 'vitest';
import { relevance } from './pickerSearch';

test('the exact item comes before items that only contain the word', () => {
  const ids = ['farmersdelight:diamond_knife', 'minecraft:deepslate_diamond_ore', 'minecraft:diamond', 'minecraft:diamond_axe'];
  const sorted = [...ids].sort((a, b) => relevance(a, undefined, ['diamond']) - relevance(b, undefined, ['diamond']));
  expect(sorted[0]).toBe('minecraft:diamond');
  expect(sorted.indexOf('minecraft:diamond_axe')).toBeLessThan(sorted.indexOf('minecraft:deepslate_diamond_ore'));
});

test('the display name counts too, and several words join with _', () => {
  expect(relevance('minecraft:iron_ingot', 'Iron Ingot', ['iron', 'ingot'])).toBe(0);
  expect(relevance('kubejs:x', 'Ruby Sword', ['ruby'])).toBe(1);
  expect(relevance('minecraft:stone', undefined, [])).toBe(0);
});
