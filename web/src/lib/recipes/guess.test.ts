import { describe, expect, it } from 'vitest';
import { missingField, resultIdOf } from './guess';

describe('resultIdOf', () => {
  it('finds the result in the usual shapes', () => {
    expect(resultIdOf({ result: { id: 'mod:gear', count: 2 } })).toBe('mod:gear');
    expect(resultIdOf({ output: 'mod:plate' })).toBe('mod:plate');
    expect(resultIdOf({ results: [{ item: 'mod:dust' }, { item: 'mod:other' }] })).toBe('mod:dust');
    expect(resultIdOf({ outputs: [{ fluid: 'mod:oil' }] })).toBe('mod:oil');
  });

  it('gives nothing for empty results, tags or no recipe', () => {
    expect(resultIdOf({ result: { id: '' } })).toBe('');
    expect(resultIdOf({ result: '#c:ingots' })).toBe('');
    expect(resultIdOf({ ingredients: [] })).toBe('');
    expect(resultIdOf(null)).toBe('');
  });
});

describe('missingField', () => {
  it('splits a path into its field and a position counted from 1', () => {
    expect(missingField('result')).toEqual({ name: 'result', position: null });
    expect(missingField('result.id')).toEqual({ name: 'result', position: null });
    expect(missingField('ingredients[1].item')).toEqual({ name: 'ingredients', position: 2 });
  });
});
