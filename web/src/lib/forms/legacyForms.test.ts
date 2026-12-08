import { afterEach, describe, expect, it } from 'vitest';
import { parse, type AnyNode } from 'acorn';
import { DEFAULT_TARGET, setMods, setTarget } from '../target';
import { hasFeature } from '../target/features';
import { legacyViewer, newViewerCall, viewerActions, wrapViewer, writeViewer } from './viewer';
import { newTier, readTier, writeTier } from './tier';
import { newCreativeCall, readCreative, writeCreative } from './creative';
import type { CallSpot } from './calls';
import { dropsAt, newDropsCall, writeDrops } from './drops';
import { newRule, ruleAt, writeRule } from './rules';

const FORGE = { minecraft: '1.20.1', kubejs: 6 as const, loader: 'forge' as const };
const FABRIC = { minecraft: '1.20.1', kubejs: 6 as const, loader: 'fabric' as const };

afterEach(() => setTarget(DEFAULT_TARGET));

const wrap = (call: ReturnType<typeof newViewerCall>) => wrapViewer(call, writeViewer(call).code);

/** The first call in the code, as the forms get it. */
function spotOf(code: string): CallSpot {
  const program = parse(code, { ecmaVersion: 'latest' });
  const e = (program.body[0] as AnyNode & { expression: AnyNode }).expression as AnyNode & { callee: { property: { name: string } }; arguments: AnyNode[] };
  return { method: e.callee.property.name, args: e.arguments } as unknown as CallSpot;
}

describe('recipe viewer form on 1.20', () => {
  it('writes JEI events on Forge', () => {
    setTarget(FORGE);
    expect(viewerActions()).toEqual(['removeEntries', 'addEntries', 'addInformation', 'removeCategories']);
    expect(wrap({ ...newViewerCall('removeEntries', 'event'), ids: ['minecraft:dirt'] })).toBe("JEIEvents.hideItems(event => {\n  event.hide('minecraft:dirt')\n})");
    expect(wrap({ ...newViewerCall('addInformation', 'event'), ids: ['minecraft:stick'], lines: ['A stick.', 'Wood.'] })).toBe(
      "JEIEvents.information(event => {\n  event.addItem('minecraft:stick', ['A stick.', 'Wood.'])\n})",
    );
    expect(wrap({ ...newViewerCall('removeCategories', 'event'), ids: ['minecraft:smelting', 'minecraft:blasting'] })).toBe(
      "JEIEvents.removeCategories(event => {\n  event.remove('minecraft:smelting', 'minecraft:blasting')\n})",
    );
  });

  it('writes REI events on Fabric, with groups', () => {
    setTarget(FABRIC);
    expect(viewerActions()).toContain('groupEntries');
    expect(wrap({ ...newViewerCall('removeEntries', 'event', 'fluid'), ids: ['minecraft:lava'] })).toBe("REIEvents.hide('fluid', event => {\n  event.hide('minecraft:lava')\n})");
    expect(writeViewer({ ...newViewerCall('addInformation', 'event'), ids: ['minecraft:stick'], lines: ['Stick', 'Made from planks.'] }).code).toBe(
      "event.addItem('minecraft:stick', 'Stick', ['Made from planks.'])",
    );
    expect(writeViewer({ ...newViewerCall('groupEntries', 'event'), ids: ['#c:gems'], groupId: 'kubejs:gems', title: 'Gems' }).code).toBe("event.groupItems('kubejs:gems', 'Gems', '#c:gems')");
  });

  it('follow the viewer mod the game has', () => {
    setTarget(FABRIC);
    setMods(['kubejs', 'jei']);
    // KubeJS 6 has JEI events on Forge only.
    expect(hasFeature('recipeViewer')).toBe(false);
    setMods(['kubejs', 'roughlyenoughitems']);
    expect(hasFeature('recipeViewer')).toBe(true);
    setTarget(FORGE);
    expect(legacyViewer()).toBe('REIEvents');
    setMods(['kubejs', 'jei', 'roughlyenoughitems']);
    expect(legacyViewer()).toBe('JEIEvents');
    setMods(['kubejs']);
    expect(hasFeature('recipeViewer')).toBe(false);
    setMods(null);
  });

  it('keeps every action on 1.21', () => {
    expect(viewerActions()).toHaveLength(7);
    expect(wrap({ ...newViewerCall('removeEntries', 'event'), ids: ['minecraft:dirt'] })).toBe("RecipeViewerEvents.removeEntries('item', event => {\n  event.remove('minecraft:dirt')\n})");
  });
});

describe('tool tiers on 1.20', () => {
  it('write the mining level and no base', () => {
    setTarget(FORGE);
    const tier = { ...newTier('event'), name: 'ruby', base: 'diamond', values: { ...newTier('event').values, uses: '1200', incorrectBlocksForDropsTag: 'minecraft:incorrect_for_diamond_tool' } };
    const code = writeTier(tier).code;
    expect(code).toBe("event.add('ruby', tier => {\n  tier.uses = 1200\n  tier.level = 3\n})");
    const back = readTier(spotOf(code), 'event', code)!;
    expect(back.values.incorrectBlocksForDropsTag).toBe('minecraft:incorrect_for_diamond_tool');
    expect(back.extra).toEqual([]);
  });
});

describe('drops on 1.20', () => {
  it('add a loot pool per drop and read it back', () => {
    setTarget(FORGE);
    const call = { ...newDropsCall('block', 'minecraft:stone'), tool: '#minecraft:pickaxes', playerOnly: true, add: [{ item: 'minecraft:diamond', count: 2, chance: 0.1 }] };
    const { code, missing } = writeDrops(call);
    expect(missing).toBe(false);
    expect(code).toBe(
      [
        'ServerEvents.blockLootTables(event => {',
        "  event.modifyBlock('minecraft:stone', table => {",
        '    table.addPool(pool => {',
        "      pool.addItem('2x minecraft:diamond')",
        '      pool.randomChance(0.1)',
        "      pool.addCondition({ condition: 'minecraft:match_tool', predicate: { tag: 'minecraft:pickaxes' } })",
        "      pool.addCondition({ condition: 'minecraft:entity_properties', entity: 'this', predicate: { type: 'minecraft:player' } })",
        '    })',
        '  })',
        '})',
      ].join('\n'),
    );
    const back = dropsAt(code, 5)!.call;
    expect(back).toMatchObject({ kind: 'block', target: 'minecraft:stone', tool: '#minecraft:pickaxes', playerOnly: true, extra: [] });
    expect(back.add).toEqual([{ item: 'minecraft:diamond', count: 2, chance: 0.1 }]);
  });

  it('need a mob for entity drops', () => {
    setTarget(FABRIC);
    expect(writeDrops({ ...newDropsCall('entity'), add: [{ item: 'minecraft:bone', count: 1, chance: 1 }] }).missing).toBe(true);
    const code = writeDrops({ ...newDropsCall('entity', 'minecraft:zombie'), playerOnly: true, add: [{ item: 'minecraft:bone', count: 1, chance: 1 }] }).code;
    expect(code).toContain('event.modifyEntity(\'minecraft:zombie\', table => {');
    expect(code).toContain('pool.killedByPlayer()');
    expect(dropsAt(code, 5)!.call.playerOnly).toBe(true);
  });
});

describe('explosion rules', () => {
  it('check the world in a line, not as a filter', () => {
    const code = writeRule({ ...newRule('explosionBefore'), target: 'minecraft:the_nether' }).code;
    expect(code.split('\n').slice(0, 3)).toEqual([
      'LevelEvents.beforeExplosion(event => {',
      '  const server = event.level.server',
      "  if (String(event.level.dimension) !== 'minecraft:the_nether') return",
    ]);
    expect(ruleAt(code, 5)?.call).toMatchObject({ trigger: 'explosionBefore', target: 'minecraft:the_nether', extra: [] });
  });
});

describe('creative tabs on 1.20', () => {
  it('call removeFromSearch removeSearch', () => {
    setTarget(FORGE);
    const code = writeCreative({ ...newCreativeCall('removeFromSearch', 'event', 'minecraft:ingredients'), items: ['minecraft:dirt'] }).code;
    expect(code).toBe("event.removeSearch('minecraft:dirt')");
    expect(readCreative(spotOf(code), 'event', 'minecraft:ingredients')?.op).toBe('removeFromSearch');
  });
});
