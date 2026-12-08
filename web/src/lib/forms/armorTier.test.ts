import { describe, expect, it } from 'vitest';
import { parse, type AnyNode } from 'acorn';
import { armorTiersIn, newArmorTier, readArmorTier, wrapArmorTier, writeArmorTier, type ArmorTierCall } from './armorTier';
import type { CallSpot } from './calls';

/** The first `event.add(…)` call of a script, as the editor hands it to the reader. */
function spotOf(source: string): CallSpot {
  let found: CallSpot | null = null;
  const visit = (node: AnyNode) => {
    if (found || !node || typeof node !== 'object') return;
    if (node.type === 'CallExpression' && node.callee.type === 'MemberExpression' && node.callee.property.type === 'Identifier' && node.callee.property.name === 'add') {
      found = { method: 'add', args: node.arguments, start: node.start, end: node.end } as unknown as CallSpot;
      return;
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach((v) => visit(v as AnyNode));
      else if (value && typeof value === 'object' && 'type' in value) visit(value as AnyNode);
    }
  };
  visit(parse(source, { ecmaVersion: 'latest' }) as unknown as AnyNode);
  return found!;
}

const ruby: ArmorTierCall = {
  ...newArmorTier('event'),
  name: 'ruby',
  base: 'diamond',
  values: { durabilityMultiplier: '30', enchantmentValue: '18', toughness: '1.5', knockbackResistance: '0.05', equipSound: 'minecraft:item.armor.equip_gold', repairIngredient: '#forge:gems/ruby' },
  slots: ['3', '6', '7', '3'],
};

describe('armor materials (ItemEvents.armorTierRegistry)', () => {
  it('writes every value, protection in slot order', () => {
    const { code, missing } = writeArmorTier(ruby);
    expect(missing).toBe(false);
    expect(code).toBe(
      [
        "event.add('ruby', 'diamond', tier => {",
        '  tier.durabilityMultiplier = 30',
        '  tier.enchantmentValue = 18',
        '  tier.toughness = 1.5',
        '  tier.knockbackResistance = 0.05',
        "  tier.equipSound = 'minecraft:item.armor.equip_gold'",
        "  tier.repairIngredient = '#forge:gems/ruby'",
        '  tier.slotProtections = [3, 6, 7, 3]',
        '})',
      ].join('\n'),
    );
  });

  it('leaves out the base and empty values', () => {
    const { code } = writeArmorTier({ ...newArmorTier('event'), name: 'tin', values: { ...newArmorTier('event').values, toughness: '1' } });
    expect(code).toBe("event.add('tin', tier => {\n  tier.toughness = 1\n})");
  });

  it('needs a name', () => {
    expect(writeArmorTier(newArmorTier('event')).missing).toBe(true);
  });

  it('reads what it wrote, and setters and unknown lines', () => {
    const source = wrapArmorTier('event', writeArmorTier(ruby).code);
    expect(readArmorTier(spotOf(source), 'event', source)).toEqual(ruby);
    const other = "ItemEvents.armorTierRegistry(e => {\n  e.add('jade', t => {\n    t.setToughness(2)\n    t.setSlotProtections([1, 2, 3, 4])\n    console.log('hi')\n  })\n})";
    const read = readArmorTier(spotOf(other), 'e', other)!;
    expect(read.values.toughness).toBe('2');
    expect(read.slots).toEqual(['1', '2', '3', '4']);
    expect(read.extra).toEqual(["console.log('hi')"]);
    expect(read.base).toBe('');
  });

  it('lists the names a script defines', () => {
    expect(armorTiersIn(wrapArmorTier('event', writeArmorTier(ruby).code))).toEqual(['ruby']);
    expect(armorTiersIn("ServerEvents.recipes(e => { e.add('x') })")).toEqual([]);
  });
});
