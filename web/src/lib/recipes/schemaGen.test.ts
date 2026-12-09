import { describe, expect, it } from 'vitest';
import { buildKeys, schemaPath, schemaScript } from './schemaGen';

describe('teaching KubeJS 6 a recipe type', () => {
  const samples = [
    { type: 'x:grind', ingredient: { item: 'minecraft:cobblestone' }, result: { item: 'minecraft:gravel', count: 2 }, time: 100 },
    { type: 'x:grind', ingredient: { tag: 'c:ores' }, result: { item: 'minecraft:sand' }, time: 80, xp: 0.5, extras: [{ item: 'minecraft:flint' }] },
  ];

  it('guesses components, roles and optional keys', () => {
    const keys = buildKeys(samples);
    expect(keys.map((k) => [k.name, k.component, k.role, k.list, k.optional])).toEqual([
      ['result', 'outputItem', 'output', false, false],
      ['ingredient', 'inputItem', 'input', false, false],
      ['time', 'ticks', 'other', false, false],
      ['extras', 'inputItem', 'input', true, true],
      ['xp', 'floatNumber', 'other', false, true],
    ]);
  });

  it('writes a startup script with registerBasic', () => {
    const code = schemaScript('x:grind', buildKeys(samples));
    expect(code).toContain("event.namespace('x').registerBasic('grind',");
    expect(code).toContain("    Components.get('outputItem')().key('result'),");
    expect(code).toContain("    Components.get('inputItemArray')().key('extras').defaultOptional(),");
    expect(code).toContain("    Components.get('floatNumber')().key('xp').optional(0)\n  )");
    expect(schemaPath('x:grind/fast')).toBe('startup_scripts/recipe_schemas/x_grind_fast.js');
  });

  it('leaves out keys the recipes disagree on', () => {
    const keys = buildKeys([{ a: 1 }, { a: { item: 'minecraft:stone' } }]);
    expect(keys[0]).toMatchObject({ component: 'ignore', mixed: true });
    expect(schemaScript('x:y', keys)).not.toContain("key('a')");
  });
});
