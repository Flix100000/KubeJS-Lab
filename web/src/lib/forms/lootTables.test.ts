import { describe, expect, it } from 'vitest';
import { dropsAt, newDropsCall, writeDrops } from './drops';

const diamond = [{ item: 'minecraft:diamond', count: 1, chance: 0.5 }];

describe('loot tables by script', () => {
  it('write chest tables without the chests folder and read the full id back', () => {
    const { code, missing } = writeDrops({ ...newDropsCall('chest', 'minecraft:chests/simple_dungeon'), add: diamond });
    expect(missing).toBe(false);
    expect(code).toBe(
      [
        'ServerEvents.chestLootTables(event => {',
        "  event.modify('minecraft:simple_dungeon', table => {",
        '    table.addPool(pool => {',
        "      pool.addItem('minecraft:diamond')",
        '      pool.randomChance(0.5)',
        '    })',
        '  })',
        '})',
      ].join('\n'),
    );
    const back = dropsAt(code, 5)!.call;
    expect(back).toMatchObject({ kind: 'chest', target: 'minecraft:chests/simple_dungeon', replace: false, clear: false, extra: [] });
    expect(back.add).toEqual(diamond);
  });

  it('clear a table before adding and keep the flag', () => {
    const code = writeDrops({ ...newDropsCall('fishing', 'minecraft:gameplay/fishing/junk'), clear: true, add: [{ item: '', count: 1, chance: 1 }] }).code;
    expect(code).toContain("event.modify('minecraft:junk', table => {");
    expect(code).toContain('table.clearPools()');
    const back = dropsAt(code, 5)!.call;
    expect(back).toMatchObject({ kind: 'fishing', target: 'minecraft:gameplay/fishing/junk', clear: true, extra: [] });
  });

  it('replace a table with the add call of its kind', () => {
    const gift = writeDrops({ ...newDropsCall('gift', 'minecraft:gameplay/hero_of_the_village/cleric_gift'), replace: true, add: diamond });
    expect(gift.code).toContain("event.addGift('minecraft:cleric_gift', table => {");
    expect(dropsAt(gift.code, 5)!.call).toMatchObject({ replace: true, target: 'minecraft:gameplay/hero_of_the_village/cleric_gift' });
    const generic = writeDrops({ ...newDropsCall('generic', 'minecraft:gameplay/piglin_bartering'), replace: true, add: diamond }).code;
    expect(generic).toContain("ServerEvents.genericLootTables(event => {\n  event.addGeneric('minecraft:gameplay/piglin_bartering', table => {");
    const block = writeDrops({ ...newDropsCall('block', 'minecraft:stone'), replace: true, add: diamond }).code;
    expect(block).toContain("event.addBlock('minecraft:stone', table => {");
    expect(dropsAt(block, 5)!.call.replace).toBe(true);
  });

  it('allow an empty replacement or clear, but not an empty change', () => {
    const empty = [{ item: '', count: 1, chance: 1 }];
    expect(writeDrops({ ...newDropsCall('chest', 'minecraft:chests/igloo_chest'), add: empty }).missing).toBe(true);
    expect(writeDrops({ ...newDropsCall('chest', 'minecraft:chests/igloo_chest'), add: empty, clear: true }).missing).toBe(false);
    expect(writeDrops({ ...newDropsCall('chest', 'minecraft:chests/igloo_chest'), add: empty, replace: true }).missing).toBe(false);
  });

  it('leave out player and tool conditions for tables', () => {
    const code = writeDrops({ ...newDropsCall('chest', 'minecraft:chests/igloo_chest'), playerOnly: true, tool: 'minecraft:shears', add: diamond }).code;
    expect(code).not.toContain('entity_properties');
    expect(code).not.toContain('match_tool');
  });
});
