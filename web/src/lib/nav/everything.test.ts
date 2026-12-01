import { describe, expect, it } from 'vitest';
import { rank, score } from './everything';

describe('score', () => {
  it('matches nothing for an empty query', () => {
    expect(score('  ', 'Diamond', 'minecraft:diamond')).toBeNull();
  });

  it('needs every word in the name or the id', () => {
    expect(score('diamond sword', 'Diamond Sword', 'minecraft:diamond_sword')).not.toBeNull();
    expect(score('diamond axe', 'Diamond Sword', 'minecraft:diamond_sword')).toBeNull();
  });

  it('is case-insensitive', () => {
    expect(score('DIAMOND', 'Diamond', 'minecraft:diamond')).toBe(score('diamond', 'Diamond', 'minecraft:diamond'));
  });

  it('puts an exact name or id before a prefix, a prefix before a name match, a name match before an id-only match', () => {
    const exact = score('diamond', 'Diamond', 'minecraft:diamond')!;
    const exactPath = score('diamond', 'Diamant', 'minecraft:diamond')!;
    const prefix = score('diamond', 'Diamond Sword', 'minecraft:diamond_sword')!;
    const inName = score('diamond', 'Block of Diamond', 'mymod:shiny_block')!;
    const inId = score('diamond', 'Glitter', 'mymod:raw_diamond')!;
    expect(exact).toBeLessThan(prefix);
    expect(exactPath).toBeLessThan(prefix);
    expect(prefix).toBeLessThan(inName);
    expect(inName).toBeLessThan(inId);
  });

  it('prefers shorter names within the same tier', () => {
    expect(score('diamond', 'Diamond Axe', 'a')!).toBeLessThan(score('diamond', 'Diamond Pickaxe', 'b')!);
  });
});

describe('rank', () => {
  const items = [
    { value: 'block', name: 'Block of Diamond', id: 'minecraft:diamond_block' },
    { value: 'diamond', name: 'Diamond', id: 'minecraft:diamond' },
    { value: 'sword', name: 'Diamond Sword', id: 'minecraft:diamond_sword' },
    { value: 'stick', name: 'Stick', id: 'minecraft:stick' },
  ];

  it('sorts best first and drops what does not match', () => {
    expect(rank('diamond', items, 10)).toEqual({ hits: ['diamond', 'sword', 'block'], total: 3 });
  });

  it('cuts to the limit but counts all matches', () => {
    expect(rank('diamond', items, 2)).toEqual({ hits: ['diamond', 'sword'], total: 3 });
  });
});
