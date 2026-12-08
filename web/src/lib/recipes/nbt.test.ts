import { describe, expect, it } from 'vitest';
import { readNbt, writeNbt } from './nbt';
import { plainText } from './components';

describe('item NBT (1.20)', () => {
  it('reads and writes names, lore, enchantments and flags', () => {
    const text = `{display:{Name:'{"text":"Ruby","color":"red"}',Lore:['{"text":"shiny"}']},Enchantments:[{id:"minecraft:sharpness",lvl:3s}],Unbreakable:1b,CustomModelData:7,Damage:5}`;
    const model = readNbt(text);
    expect(model.customName).toEqual({ text: 'Ruby', color: 'red', italic: null, bold: false });
    expect(model.lore.map((l) => l.text)).toEqual(['shiny']);
    expect(model.enchantments).toEqual([{ id: 'minecraft:sharpness', level: 3 }]);
    expect(model.unbreakable).toBe(true);
    expect(model.customModelData).toBe(7);
    expect(model.damage).toBe(5);
    expect(model.other).toEqual([]);
    expect(writeNbt(model)).toBe(text);
  });

  it('keeps tags it does not know, also inside display', () => {
    const model = readNbt(`{display:{color:16711680},HideFlags:2,BlockEntityTag:{Items:[]}}`);
    model.customName = plainText('Red');
    expect(writeNbt(model)).toBe(`{display:{Name:'{"text":"Red"}',color:16711680},HideFlags:2,BlockEntityTag:{Items:[]}}`);
  });

  it('writes attribute modifiers with a stable UUID', () => {
    const model = readNbt('');
    model.attributes = [{ attribute: 'minecraft:generic.attack_damage', amount: 5, operation: 'add_value', slot: 'mainhand', id: '' }];
    const out = writeNbt(model);
    expect(out).toMatch(/^\{AttributeModifiers:\[\{AttributeName:"minecraft:generic.attack_damage",Name:"kubejs:attack_damage_0",Amount:5d,Operation:0,UUID:\[I;-?\d+,-?\d+,-?\d+,-?\d+\],Slot:"mainhand"\}\]\}$/);
    expect(writeNbt(readNbt(out))).toBe(out);
    expect(readNbt(out).attributes[0]).toMatchObject({ attribute: 'minecraft:generic.attack_damage', amount: 5, slot: 'mainhand' });
  });

  it('writes nothing for an empty model and refuses non-compounds', () => {
    expect(writeNbt(readNbt(''))).toBe('');
    expect(() => readNbt('[a=1]')).toThrow();
  });
});
