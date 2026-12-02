import { describe, expect, it } from 'vitest';
import { buildKeys, classify, roleOf, schemaJson, schemaPath } from './schemaGen';

describe('classify', () => {
  it('reads ingredients, item stacks and fluids', () => {
    expect(classify('input', { item: 'minecraft:stone' }).component).toBe('ingredient');
    expect(classify('input', { tag: 'c:ingots' }).component).toBe('ingredient');
    expect(classify('result', { id: 'minecraft:stone', count: 2 }).component).toBe('item_stack');
    expect(classify('fluid', { fluid: 'minecraft:water', amount: 250 }).component).toBe('flat_sized_fluid_ingredient');
    expect(classify('fluid', { fluid: 'minecraft:water' }).component).toBe('fluid_ingredient');
    expect(classify('out', { id: 'minecraft:water', amount: 250 }).component).toBe('fluid_stack');
    expect(classify('in', { count: 2, ingredient: { item: 'minecraft:stone' } }).component).toBe('sized_ingredient');
    expect(classify('in', { item: 'minecraft:stone', count: 2 }).component).toBe('flat_sized_ingredient');
  });

  it('reads plain values', () => {
    expect(classify('flag', true).component).toBe('boolean');
    expect(classify('processing_time', 100).component).toBe('ticks');
    expect(classify('amount', 5).component).toBe('non_negative_int');
    expect(classify('x', -5)).toEqual({ component: 'int', signed: true });
    expect(classify('chance', 0.25).component).toBe('non_negative_float');
    expect(classify('x', 'minecraft:stone').component).toBe('id');
    expect(classify('x', 'hello world').component).toBe('string');
    expect(classify('x', { odd: 1 }).component).toBe('ignore');
  });

  it('gives roles from names and contents', () => {
    expect(roleOf('result', 'item_stack')).toBe('output');
    expect(roleOf('results', 'ignore')).toBe('output');
    expect(roleOf('stuff', 'ingredient')).toBe('input');
    expect(roleOf('time', 'ticks')).toBe('other');
  });
});

const mixing = [
  { type: 'create:mixing', ingredients: [{ item: 'minecraft:iron_ingot' }, { item: 'minecraft:gold_ingot' }], results: [{ id: 'create:brass_ingot', count: 2 }], heat_requirement: 'heated', processing_time: 100 },
  { type: 'create:mixing', ingredients: [{ item: 'minecraft:copper_ingot' }], results: [{ id: 'create:brass_ingot' }] },
];

describe('buildKeys', () => {
  it('orders outputs, then inputs, then the rest, required before optional', () => {
    const keys = buildKeys(mixing);
    expect(keys.map((k) => k.name)).toEqual(['results', 'ingredients', 'heat_requirement', 'processing_time']);
    expect(keys[0]).toMatchObject({ role: 'output', component: 'item_stack', list: true, optional: false });
    expect(keys[1]).toMatchObject({ role: 'input', component: 'ingredient', list: true });
    expect(keys[2]).toMatchObject({ component: 'string', optional: true });
    expect(keys[3]).toMatchObject({ component: 'ticks', optional: true });
  });

  it('does not take the type or conditions for fields', () => {
    const keys = buildKeys([{ type: 'a:b', 'neoforge:conditions': [], x: 1 }]);
    expect(keys.map((k) => k.name)).toEqual(['x']);
  });

  it('reads a number that is sometimes whole as a fractional number', () => {
    const keys = buildKeys([{ experience: 0.1 }, { experience: 0 }, { experience: 1 }]);
    expect(keys[0]).toMatchObject({ component: 'non_negative_float', mixed: false });
  });

  it('keeps a value as it is where recipes disagree', () => {
    const keys = buildKeys([{ x: 1 }, { x: { odd: true } }]);
    expect(keys[0]).toMatchObject({ component: 'ignore', mixed: true });
  });
});

describe('schemaJson', () => {
  it('writes what KubeJS reads', () => {
    const json = JSON.parse(schemaJson(buildKeys(mixing)));
    expect(json.keys[0]).toEqual({ name: 'results', role: 'output', type: { type: 'list', component: 'item_stack' } });
    expect(json.keys[1]).toEqual({ name: 'ingredients', role: 'input', type: { type: 'list', component: 'ingredient' } });
    expect(json.keys[2]).toEqual({ name: 'heat_requirement', type: 'string', default_optional: true });
    expect(json.keys[3]).toEqual({ name: 'processing_time', type: 'ticks', optional: 0 });
  });

  it('writes a signed number as an object', () => {
    const json = JSON.parse(schemaJson(buildKeys([{ offset: -3 }])));
    expect(json.keys[0].type).toEqual({ type: 'int' });
  });
});

describe('schemaPath', () => {
  it('puts the file where KubeJS looks', () => {
    expect(schemaPath('create:mixing')).toBe('data/create/kubejs/recipe_schema/mixing.json');
    expect(schemaPath('ae2:inscriber')).toBe('data/ae2/kubejs/recipe_schema/inscriber.json');
  });
});
