import { describe, expect, it } from 'vitest';
import { mergeIntoEvent } from './mergeEvent';

const items = "StartupEvents.registry('item', event => {\n  event.create('ruby')\n})\n";

describe('mergeIntoEvent', () => {
  it('joins a new item into the existing item block, below its last line', () => {
    const merge = mergeIntoEvent(items, "StartupEvents.registry('item', event => {\n  event.create('sapphire')\n    .maxStackSize(16)\n})");
    expect(merge).toEqual({ line: 2, indent: '  ', code: "event.create('sapphire')\n  .maxStackSize(16)" });
  });

  it('takes the last of several matching blocks', () => {
    const source = `${items}\n${items}`;
    expect(mergeIntoEvent(source, "StartupEvents.registry('item', event => {\n  event.create('x')\n})")?.line).toBe(6);
  });

  it('leaves other events, targets and receivers alone', () => {
    expect(mergeIntoEvent(items, "StartupEvents.registry('block', event => {\n  event.create('x')\n})")).toBeNull();
    expect(mergeIntoEvent(items, "StartupEvents.registry('item', e => {\n  e.create('x')\n})")).toBeNull();
    expect(mergeIntoEvent(items, "ServerEvents.recipes(event => {\n  event.shaped('x', ['A'], { A: 'y' })\n})")).toBeNull();
  });

  it('never joins code with declarations, conditions or a return (rules)', () => {
    const rules = "PlayerEvents.loggedIn(event => {\n  event.player.tell('hi')\n})\n";
    expect(mergeIntoEvent(rules, "PlayerEvents.loggedIn(event => {\n  const player = event.player\n  player.tell('x')\n})")).toBeNull();
    expect(mergeIntoEvent(rules, "PlayerEvents.loggedIn(event => {\n  if (!event.player) return\n})")).toBeNull();
  });

  it('skips blank lines before the closing brace and keeps a deeper indent', () => {
    const source = "ServerEvents.recipes(event => {\n    event.remove({ id: 'a' })\n\n})\n";
    expect(mergeIntoEvent(source, "ServerEvents.recipes(event => {\n  event.remove({ id: 'b' })\n})")).toEqual({ line: 2, indent: '    ', code: "event.remove({ id: 'b' })" });
  });

  it('uses an empty block below its header, but not a block on one line or broken code', () => {
    expect(mergeIntoEvent("ServerEvents.recipes(event => {\n})\n", "ServerEvents.recipes(event => {\n  event.remove({ id: 'b' })\n})")).toEqual({ line: 1, indent: '  ', code: "event.remove({ id: 'b' })" });
    expect(mergeIntoEvent('ServerEvents.recipes(event => {})\n', "ServerEvents.recipes(event => {\n  event.remove({ id: 'b' })\n})")).toBeNull();
    expect(mergeIntoEvent('ServerEvents.recipes(event => {\n', "ServerEvents.recipes(event => {\n  event.remove({ id: 'b' })\n})")).toBeNull();
  });

  it('only looks at blocks at the top level of the file', () => {
    const nested = "if (Platform.isLoaded('x')) {\n  StartupEvents.registry('item', event => {\n    event.create('a')\n  })\n}\n";
    expect(mergeIntoEvent(nested, "StartupEvents.registry('item', event => {\n  event.create('b')\n})")).toBeNull();
  });
});
