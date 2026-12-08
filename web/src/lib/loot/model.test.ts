import { describe, expect, it } from 'vitest';
import { lootIdOf, lootPathOf } from './model';

describe('loot table paths', () => {
  it('puts a table id where its file replaces it', () => {
    expect(lootPathOf('minecraft:blocks/stone')).toBe('data/minecraft/loot_tables/blocks/stone.json');
    expect(lootPathOf('farmersdelight:chests/village/fd_abandoned_mill')).toBe('data/farmersdelight/loot_tables/chests/village/fd_abandoned_mill.json');
  });

  it('reads the same id back from that path', () => {
    for (const id of ['minecraft:entities/zombie', 'lootr:chests/x']) expect(lootIdOf(lootPathOf(id))).toBe(id);
  });

  it('takes minecraft for an id without namespace', () => {
    expect(lootPathOf('blocks/dirt')).toBe('data/minecraft/loot_tables/blocks/dirt.json');
  });
});
