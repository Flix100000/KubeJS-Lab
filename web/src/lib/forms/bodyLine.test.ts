import { describe, expect, it } from 'vitest';
import { spotAt } from './calls';
import { builderAt } from '../builders/model';
import { modifyAt } from './modify';
import { findAt } from '../recipes/model';

// A file the editor wrote, without a final newline: the cursor at its very end sits on the
// closing line, and a new line below it would land outside the event.
const recipes = "ServerEvents.recipes(event => {\n  event.remove({ id: 'minecraft:stick' })\n})";
const end = recipes.length;
const lineStart = (source: string, n: number) => source.split('\n').slice(0, n - 1).join('\n').length + (n > 1 ? 1 : 0);

describe('forms only join an event when the new line stays inside it', () => {
  it('recipes: not at the end of a file without a final newline', () => {
    expect(findAt(recipes, end, [], () => ({ kind: 'raw' }) as never).receiver).toBeNull();
    expect(findAt(recipes, lineStart(recipes, 3), [], () => ({ kind: 'raw' }) as never).receiver).toBeNull();
  });

  it('recipes: on the header line and on a line in the body', () => {
    expect(findAt(recipes, lineStart(recipes, 1) + 5, [], () => ({ kind: 'raw' }) as never).receiver).toBe('event');
    expect(findAt(recipes, lineStart(recipes, 2) + 4, [], () => ({ kind: 'raw' }) as never).receiver).toBe('event');
  });

  it('tags and other call forms', () => {
    const tags = "ServerEvents.tags('item', event => {\n  event.add('c:gems', 'minecraft:diamond')\n})";
    expect(spotAt(tags, tags.length, ['ServerEvents.tags']).event).toBeNull();
    // On a call it still reads that call, so it can be changed.
    expect(spotAt(tags, lineStart(tags, 2) + 4, ['ServerEvents.tags']).call?.method).toBe('add');
  });

  it('builders and modifications', () => {
    const items = "StartupEvents.registry('item', event => {\n  event.create('ruby')\n})";
    expect(builderAt(items, items.length).event).toBeNull();
    expect(builderAt(items, lineStart(items, 2) + 4).found).not.toBeNull();
    const modify = "ItemEvents.modification(event => {\n  event.modify('minecraft:stick', item => { item.maxStackSize = 16 })\n})";
    expect(modifyAt(modify, modify.length).event).toBeNull();
    expect(modifyAt(modify, lineStart(modify, 1) + 3).event).not.toBeNull();
  });
});
