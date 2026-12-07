import { describe, expect, it } from 'vitest';
import { valueCode } from './model';

describe('valueCode of a code field', () => {
  it('quotes a bare id, which would not be valid code', () => {
    expect(valueCode({ kind: 'code', code: 'kubejs:qa_ruby' })).toBe("'kubejs:qa_ruby'");
    expect(valueCode({ kind: 'code', code: ' 2x minecraft:stone ' })).toBe("'2x minecraft:stone'");
    expect(valueCode({ kind: 'code', code: '#c:gems' })).toBe("'#c:gems'");
  });

  it('keeps real code as it is', () => {
    expect(valueCode({ kind: 'code', code: "Item.of('minecraft:stone', 2)" })).toBe("Item.of('minecraft:stone', 2)");
    expect(valueCode({ kind: 'code', code: "'kubejs:qa_ruby'" })).toBe("'kubejs:qa_ruby'");
    expect(valueCode({ kind: 'code', code: '{ item: "minecraft:stone", chance: 0.5 }' })).toBe('{ item: "minecraft:stone", chance: 0.5 }');
    expect(valueCode({ kind: 'code', code: '' })).toBe('null');
  });
});
