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

  it('finds NBT strings and calls', () => {
    const text = "Item.of('minecraft:stick', '{display:{Name:1}}');\nItem.of('minecraft:stick', 3, '{a:1}');\nstack.withNBT({a: 1});\nx.nbt({});";
    expect(oldSyntaxIssues(text).filter((i) => i.kind === 'nbt')).toHaveLength(4);
  });

  it('does not take components for NBT', () => {
    expect(oldSyntaxIssues("Item.of('minecraft:stick', '[custom_name=\"x\"]');\nItem.of('minecraft:stick', 3);")).toEqual([]);
  });

  it('finds loot events', () => {
    const [issue] = oldSyntaxIssues("LootEvents.modifyBlock('x', () => {});");
    expect(issue.kind).toBe('lootEvents');
  });

  it('leaves current code alone', () => {
    expect(oldSyntaxIssues("ServerEvents.recipes(event => { event.shaped('minecraft:stick', ['A'], { A: 'minecraft:oak_planks' }); });")).toEqual([]);
  });

  describe('on KubeJS 6', () => {
    it('takes NBT and loot events as they are', () => {
      expect(oldSyntaxIssues("Item.of('minecraft:stick', '{a:1}');\nLootEvents.modifyBlock('x', () => {});", true)).toEqual([]);
    });

    it('finds data components', () => {
      const text = "event.shaped('2x minecraft:stick[custom_name=\"x\"]', ['A'], {});\nItem.of('minecraft:stick', 3, '[damage=1]');";
      expect(oldSyntaxIssues(text, true).map((i) => i.kind)).toEqual(['components', 'components']);
    });

    it('still finds onEvent', () => {
      expect(oldSyntaxIssues("onEvent('recipes', event => {});", true)[0].kind).toBe('onEvent');
    });
  });
});
