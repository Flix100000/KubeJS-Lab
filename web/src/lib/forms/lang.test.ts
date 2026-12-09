import { describe, expect, it } from 'vitest';
import { langAt, newLangCall, writeLang } from './lang';

describe('names and texts per language', () => {
  it('writes renames and keys and reads them back', () => {
    const call = { ...newLangCall('de_de'), entries: [
      { kind: 'item' as const, target: 'minecraft:diamond', text: "Edler Stein's" },
      { kind: 'entity' as const, target: 'minecraft:zombie', text: 'Untoter' },
      { kind: 'key' as const, target: 'gui.kubejs.hello', text: 'Hallo' },
    ] };
    const { code, missing } = writeLang(call);
    expect(missing).toBe(false);
    expect(code).toBe(
      "ClientEvents.lang('de_de', event => {\n  event.renameItem('minecraft:diamond', 'Edler Stein\\\'s')\n  event.renameEntity('minecraft:zombie', 'Untoter')\n  event.add('gui.kubejs.hello', 'Hallo')\n})",
    );
    expect(langAt(code, 30)!.call).toEqual(call);
  });

  it('keeps other lines and needs a language', () => {
    const code = "ClientEvents.lang('en_us', event => {\n  event.addAll({ a: 'b' })\n  event.renameBlock('minecraft:stone', 'Rock')\n})";
    const found = langAt(code, 10)!;
    expect(found.call.extra).toEqual(["event.addAll({ a: 'b' })"]);
    expect(found.call.entries).toEqual([{ kind: 'block', target: 'minecraft:stone', text: 'Rock' }]);
    expect(writeLang({ ...found.call, lang: 'english' }).missing).toBe(true);
    expect(writeLang(found.call).code).toContain("event.addAll({ a: 'b' })");
  });
});
