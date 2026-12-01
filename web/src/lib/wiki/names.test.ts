import { beforeAll, expect, test } from 'vitest';
import { hasKey, keysStartingWith, setLangMode } from '../i18n.svelte';
import { eventTitle, groupTitle, prettyId } from './names';

beforeAll(() => setLangMode('en'));

test('an event with a title key has its plain name', () => {
  expect(eventTitle('BlockEvents', 'broken')).toBe('When a block is broken');
});

test('an event without a title key has none', () => {
  expect(eventTitle('FooEvents', 'bar')).toBeUndefined();
});

test('a group without a key keeps its technical name', () => {
  expect(groupTitle('FooEvents')).toBe('FooEvents');
});

test('a group with a key has its plain name', () => {
  expect(groupTitle('BlockEvents')).toBe('Blocks');
});

test('every event with a description has a title', () => {
  const missing = keysStartingWith('wiki.ev.').filter((key) => !hasKey(key.replace('wiki.ev.', 'wiki.evTitle.')));
  expect(missing).toEqual([]);
});

test('every event group with descriptions has a plain name', () => {
  const groups = new Set(keysStartingWith('wiki.ev.').map((key) => key.split('.')[2]));
  expect([...groups].filter((g) => !hasKey(`wiki.group.${g}`))).toEqual([]);
});

test('ids read as words', () => {
  expect(prettyId('minecraft:blasting')).toBe('Blasting');
  expect(prettyId('create:sequenced_assembly')).toBe('Sequenced assembly');
  expect(prettyId('minecraft:worldgen/biome')).toBe('Worldgen / biome');
});
