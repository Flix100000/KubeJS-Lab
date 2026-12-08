import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_TARGET, setMods, getTarget, isLegacy, setTarget, targetOf, type Target } from './index';
import { canonicalFolder, dataFolder, dataIdOf, dataPath } from './paths';
import { biomeTag, commonTag } from './tags';
import { resultId, resultJson, splitStack, stackString } from './syntax';
import { eventName } from './events';
import { hasFeature } from './features';

const NEO: Target = DEFAULT_TARGET;
const FORGE: Target = { minecraft: '1.20.1', kubejs: 6, loader: 'forge' };
const FABRIC: Target = { minecraft: '1.20.1', kubejs: 6, loader: 'fabric' };

afterEach(() => setTarget(DEFAULT_TARGET));

describe('targetOf', () => {
  it('defaults to the 1.21.1 game without a target', () => {
    expect(targetOf(null)).toEqual(NEO);
    expect(targetOf({})).toEqual(NEO);
  });
  it('reads the mod target', () => {
    expect(targetOf({ target: { minecraft: '1.20.1', kubejs: 6, loader: 'forge' } })).toEqual(FORGE);
    expect(targetOf({ target: { kubejs: 6, loader: 'fabric' } })).toEqual(FABRIC);
  });
  it('is used by the helpers once set', () => {
    setTarget(FORGE);
    expect(getTarget()).toBe(FORGE);
    expect(isLegacy()).toBe(true);
    expect(dataFolder('loot_table')).toBe('loot_tables');
  });
});

describe.each([
  ['neoforge 1.21', NEO, 'data/minecraft/loot_table/blocks/stone.json', 'data/c/tags/item/gems.json', '2x minecraft:stick[custom_name="x"]', 'id'],
  ['forge 1.20', FORGE, 'data/minecraft/loot_tables/blocks/stone.json', 'data/c/tags/items/gems.json', '2x minecraft:stick {display:{}}', 'item'],
  ['fabric 1.20', FABRIC, 'data/minecraft/loot_tables/blocks/stone.json', 'data/c/tags/items/gems.json', '2x minecraft:stick {display:{}}', 'item'],
])('%s', (_name, t, lootPath, tagPath, stack, key) => {
  it('writes data paths', () => {
    expect(dataPath('loot_table', 'minecraft:blocks/stone', t)).toBe(lootPath);
    expect(dataPath('tags/item', 'c:gems', t)).toBe(tagPath);
    expect(dataPath('worldgen/placed_feature', 'x:ore', t)).toBe('data/x/worldgen/placed_feature/ore.json');
  });
  it('reads both spellings', () => {
    expect(dataIdOf('loot_table', lootPath)).toBe('minecraft:blocks/stone');
    expect(dataIdOf('tags/item', tagPath)).toBe('c:gems');
    expect(canonicalFolder(dataFolder('advancement', t))).toBe('advancement');
  });
  it('writes item stacks', () => {
    const extra = t.kubejs === 7 ? '[custom_name="x"]' : '{display:{}}';
    expect(stackString('minecraft:stick', 2, extra, t)).toBe(stack);
    expect(stackString('minecraft:stick', 1, '', t)).toBe('minecraft:stick');
    expect(splitStack(stack.slice(3))).toEqual({ id: 'minecraft:stick', extra });
  });
  it('writes recipe results', () => {
    expect(resultJson('minecraft:stone', 3, t)).toEqual({ [key]: 'minecraft:stone', count: 3 });
    expect(resultId(resultJson('minecraft:stone', 1, t))).toBe('minecraft:stone');
  });
});

describe('common tags', () => {
  it('follows the loader', () => {
    expect(commonTag('ingots', 'iron', NEO)).toBe('c:ingots/iron');
    expect(commonTag('ingots', 'iron', FORGE)).toBe('forge:ingots/iron');
    expect(commonTag('ingots', 'iron', FABRIC)).toBe('c:iron_ingots');
    expect(commonTag('gems', undefined, FORGE)).toBe('forge:gems');
    expect(biomeTag('is_desert', NEO)).toBe('c:is_desert');
    expect(biomeTag('is_desert', FORGE)).toBe('forge:is_desert');
    expect(biomeTag('is_desert', FABRIC)).toBe('c:desert');
  });
});

describe('events', () => {
  it('keeps KubeJS 7 names on 1.21', () => {
    expect(eventName('ItemEvents.modifyTooltips', NEO)).toBe('ItemEvents.modifyTooltips');
    expect(eventName('KeyBindEvents.pressed', NEO)).toBe('KeyBindEvents.pressed');
  });
  it('maps to KubeJS 6 names', () => {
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
  it('has everything on 1.21', () => {
    for (const f of ['dataEnchantments', 'biomeModifiers', 'jukeboxSongs', 'keyBinds', 'engineEvents'] as const) expect(hasFeature(f, NEO)).toBe(true);
  });
  it('lacks 1.21 data and KubeJS 7 events on 1.20', () => {
    expect(hasFeature('dataEnchantments', FORGE)).toBe(false);
    expect(hasFeature('jukeboxSongs', FORGE)).toBe(false);
    expect(hasFeature('jukeboxSongs', FORGE)).toBe(false);
  });
  it('has loader features only where the loader has them', () => {
    expect(hasFeature('biomeModifiers', FORGE)).toBe(true);
    expect(hasFeature('lootModifiers', FORGE)).toBe(false);
    expect(hasFeature('biomeModifiers', FABRIC)).toBe(false);
    expect(hasFeature('engineEvents', FABRIC)).toBe(false);
  });
});
