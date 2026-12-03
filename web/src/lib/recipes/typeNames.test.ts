import { expect, test } from 'vitest';
import { locale } from '../i18n.svelte';
import { recipeTypeIcon, recipeTypeName, workstationFace } from './typeNames';

locale.lang = 'en';

test('vanilla recipe types read like the game names them', () => {
  expect(recipeTypeName('minecraft:crafting_shaped')).toBe('Crafting table (shaped)');
  expect(recipeTypeName('minecraft:smelting')).toBe('Furnace');
});

test('the written names follow the page language', () => {
  locale.lang = 'de';
  expect(recipeTypeName('minecraft:smelting')).toBe('Ofen');
  locale.lang = 'en';
});

test('addon recipe types fall back to their words', () => {
  expect(recipeTypeName('farmersdelight:cutting')).toBe('Cutting');
  expect(recipeTypeName('extendedcrafting:shaped_table')).toBe('Shaped table');
});

test('vanilla types show their workstation, others none', () => {
  expect(recipeTypeIcon('minecraft:blasting')).toBe('minecraft:blast_furnace');
  expect(recipeTypeIcon('minecraft:crafting_shapeless')).toBe('minecraft:crafting_table');
  expect(recipeTypeIcon('minecraft:smithing_trim')).toBe('minecraft:smithing_table');
  expect(recipeTypeIcon('x:y')).toBeNull();
});

test('without an item picture the block face stands in', () => {
  expect(workstationFace('minecraft:furnace')).toBe('block/furnace_front');
  expect(workstationFace('minecraft:stonecutter')).toBe('block/stonecutter_side');
});
