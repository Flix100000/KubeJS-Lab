import { describe, expect, it } from 'vitest';
import { oldSyntaxIssues } from './oldSyntax';

describe('oldSyntaxIssues', () => {
  it('maps onEvent("recipes", …) to ServerEvents.recipes(…)', () => {
    const text = "onEvent('recipes', event => {\n  event.remove({ id: 'x' });\n});";
    const [issue] = oldSyntaxIssues(text);
    expect(issue).toMatchObject({ kind: 'onEvent', oldName: 'recipes', replacement: 'ServerEvents.recipes(', call: 'ServerEvents.recipes' });
    expect(text.slice(0, issue.start) + 'ServerEvents.recipes(' + text.slice(issue.end)).toBe(
      'ServerEvents.recipes(event => {\n  event.remove({ id: \'x\' });\n});',
    );
  });

  it('keeps the registry of tag events as the first argument', () => {
    const [issue] = oldSyntaxIssues('onEvent("tags.items", e => { })');
    expect(issue).toMatchObject({ replacement: "ServerEvents.tags('item', ", call: 'ServerEvents.tags' });
  });

  it('reports an unknown old name without a replacement', () => {
    const [issue] = oldSyntaxIssues("onEvent('some.mod.thing', e => {})");
    expect(issue).toMatchObject({ kind: 'onEvent', replacement: null, call: null });
  });

  it('takes NBT and loot events as they are', () => {
    expect(oldSyntaxIssues("Item.of('minecraft:stick', '{a:1}');\nLootEvents.modifyBlock('x', () => {});")).toEqual([]);
  });

  it('leaves current code alone', () => {
    expect(oldSyntaxIssues("ServerEvents.recipes(event => { event.shaped('minecraft:stick', ['A'], { A: 'minecraft:oak_planks' }); });")).toEqual([]);
  });

  it('finds data components', () => {
    const text = "event.shaped('2x minecraft:stick[custom_name=\"x\"]', ['A'], {});\nItem.of('minecraft:stick', 3, '[damage=1]');";
    expect(oldSyntaxIssues(text).map((i) => i.kind)).toEqual(['components', 'components']);
  });
});
