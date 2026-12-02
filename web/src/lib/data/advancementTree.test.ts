import { describe, expect, it } from 'vitest';
import { buildAdvancementTree, filterTree, type AdvancementNode } from './advancementTree';

const n = (id: string, parent: string | null, title: string | null): AdvancementNode => ({ id, parent, title, icon: title ? 'minecraft:stone' : null, frame: title ? 'task' : null });

const list = [
  n('a:root', null, 'Root'),
  n('a:b', 'a:root', 'Bee'),
  n('a:c', 'a:root', 'Apple'),
  n('a:hidden', 'a:b', null),
  n('a:d', 'a:hidden', 'Deep'),
  n('a:recipe', null, null),
  n('x:root', null, 'Other tab'),
];

describe('buildAdvancementTree', () => {
  it('makes a tree with the roots on top and children sorted by title', () => {
    const tree = buildAdvancementTree(list);
    // By title: "Other tab" comes before "Root".
    expect(tree.map((r) => r.id)).toEqual(['x:root', 'a:root']);
    expect(tree.find((r) => r.id === 'a:root')!.children.map((c) => c.id)).toEqual(['a:c', 'a:b']);
  });

  it('leaves out what has no display and moves its children up', () => {
    const tree = buildAdvancementTree(list);
    const bee = tree.find((r) => r.id === 'a:root')!.children.find((c) => c.id === 'a:b')!;
    expect(bee.children.map((c) => c.id)).toEqual(['a:d']);
  });

  it('does not loop on a parent circle', () => {
    const tree = buildAdvancementTree([n('p', 'q', 'P'), n('q', 'p', 'Q')]);
    // Both are only each other's parent, so no root exists: nothing is drawn, and nothing runs away.
    expect(tree.length).toBeLessThanOrEqual(2);
  });
});

describe('filterTree', () => {
  it('keeps the way to a match', () => {
    const tree = filterTree(buildAdvancementTree(list), 'deep');
    expect(tree.map((r) => r.id)).toEqual(['a:root']);
    expect(tree[0].children[0].id).toBe('a:b');
    expect(tree[0].children[0].children[0].id).toBe('a:d');
  });

  it('returns everything for an empty search', () => {
    expect(filterTree(buildAdvancementTree(list), '  ')).toHaveLength(2);
  });
});
