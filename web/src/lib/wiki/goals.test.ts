import { expect, test } from 'vitest';
import { existingRefs, goalText, goalTitle, GOALS, type WikiRef } from './goals';

test('every start group but "look" is a goal, in menu order', () => {
  expect(GOALS.map((g) => g.id)).toEqual(['objects', 'recipes', 'reactions', 'world', 'progress', 'looks']);
});

test('a goal has a translated title and text', () => {
  for (const g of GOALS) {
    expect(goalTitle(g.id)).not.toBe(`start.group.${g.id}`);
    expect(goalText(g.id)).not.toContain('wiki.goal');
  }
});

test("a goal's icon is its first task's icon", () => {
  for (const g of GOALS) expect(g.icon).toBe(g.tasks[0].icon);
});

test('refs to things the pack does not have are dropped', () => {
  const refs: WikiRef[] = [
    { kind: 'registry', id: 'minecraft:item' },
    { kind: 'registry', id: 'nope:x' },
    { kind: 'event', id: 'ServerEvents.recipes' },
    { kind: 'group', id: 'MissingEvents' },
  ];
  expect(existingRefs(refs, { groups: [], events: ['ServerEvents.recipes'], registries: ['minecraft:item'], namespaces: [] })).toEqual([refs[0], refs[2]]);
});
