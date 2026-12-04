import { describe, expect, it } from 'vitest';
import type { RecipeEntry } from '../wiki/data';
import { buildTree, findLoop, indexByOutput, ingredientsOf, pathKey, rawTotals } from './recipeTree';

const r = (id: string, output: string, inputs: (string | null)[], extra: Partial<RecipeEntry> = {}): RecipeEntry => ({
  id,
  output,
  inputs,
  count: 1,
  serializer: 'minecraft:crafting_shapeless',
  ...extra,
});

const recipes = [
  r('stick', 'stick', ['plank', 'plank'], { count: 4 }),
  r('plank', 'plank', ['log'], { count: 4 }),
  r('pickaxe', 'pickaxe', ['iron', 'iron', 'iron', null, 'stick', null, null, 'stick', null], { serializer: 'minecraft:crafting_shaped' }),
  r('iron_from_block', 'iron', ['iron_block'], { count: 9 }),
  r('iron_block', 'iron_block', ['iron', 'iron', 'iron', 'iron', 'iron', 'iron', 'iron', 'iron', 'iron']),
  r('iron_smelt', 'iron', ['iron_ore'], { serializer: 'minecraft:smelting' }),
];

describe('recipeTree', () => {
  it('adds equal ingredients up', () => {
    expect(ingredientsOf(recipes[2])).toEqual([['iron', 3], ['stick', 2]]);
  });

  it('goes down to what cannot be crafted, with counts', () => {
    const tree = buildTree('pickaxe', 1, indexByOutput(recipes));
    expect(tree.recipe?.id).toBe('pickaxe');
    // 2 sticks come from one craft of 4 (2 planks), so 2 planks from one craft of 4 (1 log).
    expect(rawTotals(tree)).toEqual(expect.arrayContaining([['log', 1], ['iron_ore', 3]]));
  });

  it('takes a recipe that does not go around in a loop, and marks the loop where it is forced', () => {
    const tree = buildTree('iron', 1, indexByOutput(recipes));
    expect(tree.recipe?.id).toBe('iron_smelt');
    expect(findLoop(tree)).toBeNull();
    const forced = buildTree('iron', 1, indexByOutput(recipes), new Map([[pathKey(['iron']), 'iron_from_block']]));
    expect(forced.recipe?.id).toBe('iron_from_block');
    expect(findLoop(forced)).toEqual(['iron', 'iron_block', 'iron']);
  });

  it('takes an item whose every recipe only goes around as a raw material, unless one is chosen', () => {
    const rock = [
      r('cobble_cut', 'cobble', ['stone'], { serializer: 'mod:cutting' }),
      r('stone_smelt', 'stone', ['cobble'], { serializer: 'minecraft:smelting' }),
      r('furnace', 'furnace', ['cobble', 'cobble', 'cobble', 'cobble', null, 'cobble', 'cobble', 'cobble', 'cobble']),
    ];
    const tree = buildTree('furnace', 1, indexByOutput(rock));
    const cobble = tree.children.find((c) => c.item === 'cobble')!;
    expect(cobble.recipe).toBeNull();
    expect(cobble.alternatives.map((a) => a.id)).toEqual(['cobble_cut']);
    expect(rawTotals(tree)).toEqual([['cobble', 8]]);
    expect(findLoop(tree)).toBeNull();
    const chosen = buildTree('furnace', 1, indexByOutput(rock), new Map([[pathKey(['furnace', 'cobble']), 'cobble_cut']]));
    expect(chosen.children[0].recipe?.id).toBe('cobble_cut');
  });

  it('follows a chosen recipe', () => {
    const choice = new Map([[pathKey(['pickaxe', 'iron']), 'iron_from_block']]);
    const tree = buildTree('pickaxe', 1, indexByOutput(recipes), choice);
    const iron = tree.children.find((c) => c.item === 'iron')!;
    expect(iron.recipe?.id).toBe('iron_from_block');
    expect(iron.alternatives.map((a) => a.id)).toContain('iron_smelt');
  });

  it('stops at a limit instead of running away', () => {
    const chain = Array.from({ length: 30 }, (_, i) => r(`c${i}`, `i${i}`, [`i${i + 1}`]));
    const tree = buildTree('i0', 1, indexByOutput(chain));
    let depth = 0;
    for (let n = tree; n.children.length > 0; n = n.children[0]) depth++;
    expect(depth).toBeLessThan(10);
  });
});
