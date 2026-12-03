import { describe, expect, it } from 'vitest';
import { newAdvancement, readAdvancement, writeAdvancement } from './advancement';

const roundTrip = (trigger: 'effect' | 'potion', value: string) => {
  const a = { ...newAdvancement(), id: 'kubejs:test', criteria: [{ name: 'done', trigger, value }] };
  const written = writeAdvancement(a, null, { title: false, description: false });
  const json = JSON.parse(typeof written === 'string' ? written : JSON.stringify(written));
  return { json, read: readAdvancement('kubejs:test', json).advancement };
};

describe('effect and potion criteria', () => {
  it('writes and reads an effect', () => {
    const { json, read } = roundTrip('effect', 'minecraft:speed');
    expect(json.criteria.done).toEqual({ trigger: 'minecraft:effects_changed', conditions: { effects: { 'minecraft:speed': {} } } });
    expect(read.criteria[0]).toMatchObject({ trigger: 'effect', value: 'minecraft:speed' });
  });

  it('writes and reads a potion', () => {
    const { json, read } = roundTrip('potion', 'minecraft:swiftness');
    expect(json.criteria.done).toEqual({ trigger: 'minecraft:brewed_potion', conditions: { potion: 'minecraft:swiftness' } });
    expect(read.criteria[0]).toMatchObject({ trigger: 'potion', value: 'minecraft:swiftness' });
  });
});
