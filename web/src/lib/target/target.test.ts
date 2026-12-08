import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_TARGET, setMods, getTarget, setTarget, targetOf, type Target } from './index';
import { canonicalFolder, dataFolder, dataIdOf, dataPath } from './paths';
import { biomeTag, commonTag } from './tags';
import { resultId, resultJson, splitStack, stackString } from './syntax';
import { eventName } from './events';
import { hasFeature } from './features';

const FORGE: Target = { minecraft: '1.20.1', loader: 'forge' };
const FABRIC: Target = { minecraft: '1.20.1', loader: 'fabric' };

afterEach(() => {
  setTarget(DEFAULT_TARGET);
  setMods(null);
});

describe('targetOf', () => {
  it('defaults to Forge without a target', () => {
    expect(targetOf(null)).toEqual(FORGE);
    expect(targetOf({})).toEqual(FORGE);
  });
  it('reads the mod target', () => {
    expect(targetOf({ target: { minecraft: '1.20.1', loader: 'forge' } })).toEqual(FORGE);
    expect(targetOf({ target: { loader: 'fabric' } })).toEqual(FABRIC);
  });
  it('is used by the helpers once set', () => {
    setTarget(FABRIC);
    expect(getTarget()).toBe(FABRIC);
    expect(commonTag('ingots', 'iron')).toBe('c:iron_ingots');
  });
});

describe('data paths', () => {
  it('writes the plural folders of 1.20', () => {
    expect(dataPath('loot_table', 'minecraft:blocks/stone')).toBe('data/minecraft/loot_tables/blocks/stone.json');
    expect(dataPath('tags/item', 'c:gems')).toBe('data/c/tags/items/gems.json');
    expect(dataPath('worldgen/placed_feature', 'x:ore')).toBe('data/x/worldgen/placed_feature/ore.json');
  });
  it('reads them back', () => {
    expect(dataIdOf('loot_table', 'data/minecraft/loot_tables/blocks/stone.json')).toBe('minecraft:blocks/stone');
    expect(dataIdOf('tags/item', 'data/c/tags/items/gems.json')).toBe('c:gems');
    expect(canonicalFolder(dataFolder('advancement'))).toBe('advancement');
    expect(canonicalFolder('loot_tables/blocks')).toBe('loot_table/blocks');
  });
});

describe('item stacks', () => {
  it('writes NBT after a space', () => {
    expect(stackString('minecraft:stick', 2, '{display:{}}')).toBe('2x minecraft:stick {display:{}}');
    expect(stackString('minecraft:stick', 1, '')).toBe('minecraft:stick');
    expect(splitStack('minecraft:stick {display:{}}')).toEqual({ id: 'minecraft:stick', extra: '{display:{}}' });
  });
  it('writes recipe results with `item`', () => {
    expect(resultJson('minecraft:stone', 3)).toEqual({ item: 'minecraft:stone', count: 3 });
    expect(resultId(resultJson('minecraft:stone', 1))).toBe('minecraft:stone');
  });
});

describe('common tags', () => {
  it('follows the loader', () => {
    expect(commonTag('ingots', 'iron', FORGE)).toBe('forge:ingots/iron');
    expect(commonTag('ingots', 'iron', FABRIC)).toBe('c:iron_ingots');
    expect(commonTag('gems', undefined, FORGE)).toBe('forge:gems');
    expect(biomeTag('is_desert', FORGE)).toBe('forge:is_desert');
    expect(biomeTag('is_desert', FABRIC)).toBe('c:desert');
  });
});

describe('events', () => {
  it('maps shared names to KubeJS 6 names', () => {
    expect(eventName('ItemEvents.modifyTooltips', FORGE)).toBe('ItemEvents.tooltip');
    expect(eventName('EntityEvents.beforeHurt', FORGE)).toBe('EntityEvents.hurt');
    // Stage events: Forge with the GameStages mod only.
    expect(eventName('PlayerEvents.stageAdded', FABRIC)).toBeNull();
    setMods(['kubejs', 'gamestages']);
    expect(eventName('PlayerEvents.stageAdded', FORGE)).toBe('GameStageEvents.stageAdded');
    setMods(['kubejs']);
    expect(eventName('PlayerEvents.stageAdded', FORGE)).toBeNull();
    setMods(null);
    expect(eventName('ServerEvents.recipes', FORGE)).toBe('ServerEvents.recipes');
  });
  it('knows what KubeJS 6 lacks', () => {
    expect(eventName('BlockEvents.drops', FORGE)).toBeNull();
    expect(eventName('EntityEvents.afterHurt', FORGE)).toBeNull();
    expect(eventName('KeyBindEvents.pressed', FORGE)).toBeNull();
    expect(eventName('RecipeViewerEvents.addEntries', FABRIC)).toBeNull();
  });
  it('passes events of other mods through', () => {
    expect(eventName('HistoryStagesEvents.unlocked', FORGE)).toBe('HistoryStagesEvents.unlocked');
  });
});

describe('features', () => {
  it('has biome modifiers on Forge only', () => {
    expect(hasFeature('biomeModifiers', FORGE)).toBe(true);
    expect(hasFeature('biomeModifiers', FABRIC)).toBe(false);
  });
  it('has a recipe viewer only with its mod', () => {
    setMods(['kubejs', 'jei']);
    expect(hasFeature('recipeViewer', FORGE)).toBe(true);
    expect(hasFeature('recipeViewer', FABRIC)).toBe(false);
    setMods(['kubejs', 'roughlyenoughitems']);
    expect(hasFeature('recipeViewer', FABRIC)).toBe(true);
  });
});
