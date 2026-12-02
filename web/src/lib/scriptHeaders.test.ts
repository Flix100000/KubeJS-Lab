import { describe, expect, it } from 'vitest';
import { headerIssues, minimalEdit, readHeaders, withHeader } from './scriptHeaders';

const mods = new Set(['minecraft', 'create']);

describe('readHeaders', () => {
  it('reads headers the way KubeJS does, with and without a colon', () => {
    const text = '// priority: 10\n// requires create\n//ignored=true\nconst a = 1; // priority: 5\n// just a note here\n';
    // "just a note here" has three words, so KubeJS does not take it for a header.
    expect(readHeaders(text).map((h) => [h.name, h.value])).toEqual([
      ['priority', '10'],
      ['requires', 'create'],
      ['ignored', 'true'],
    ]);
  });

  it('gives the span of the comment line', () => {
    const text = 'let x;\n  // priority: 3\n';
    const [h] = readHeaders(text);
    expect(text.slice(h.start, h.end)).toBe('// priority: 3');
  });

  it('copes with Windows line ends', () => {
    const text = '// priority: 3\r\nlet x;\r\n// requires: create\r\n';
    const found = readHeaders(text);
    expect(found.map((h) => text.slice(h.start, h.end))).toEqual(['// priority: 3', '// requires: create']);
  });
});

describe('headerIssues', () => {
  it('accepts correct headers', () => {
    expect(headerIssues('// priority: -5\n// requires: create\n// requires: client\n// ignored: true\n// packmode: hard\n', mods)).toEqual([]);
  });

  it('flags a priority that is not a whole number', () => {
    const issues = headerIssues('// priority: high\n', mods);
    expect(issues.map((i) => i.kind)).toEqual(['priority']);
  });

  it('flags True instead of true', () => {
    expect(headerIssues('// ignored: True\n', mods).map((i) => i.kind)).toEqual(['ignored']);
    expect(headerIssues('// ignored: false\n// ignore: true\n', mods)).toEqual([]);
  });

  it('flags a required mod that is not installed, unless the mod list is unknown', () => {
    expect(headerIssues('// requires: mekanism\n', mods).map((i) => i.kind)).toEqual(['requires']);
    expect(headerIssues('// requires: mekanism\n', null)).toEqual([]);
  });

  it('suggests the real name for a near miss', () => {
    const [issue] = headerIssues('// priorty: 5\n', mods);
    expect(issue).toMatchObject({ kind: 'misspelled', suggestion: 'priority' });
    const [second] = headerIssues('// require: create\n', mods);
    expect(second).toMatchObject({ kind: 'misspelled', suggestion: 'requires' });
  });

  it('leaves ordinary comments alone', () => {
    expect(headerIssues('// note: this removes iron\n// TODO fix later\n// see https://example.com\n', mods)).toEqual([]);
  });
});

describe('withHeader', () => {
  it('adds a header at the top', () => {
    expect(withHeader('let a = 1;\n', 'priority', ['10'])).toBe('// priority: 10\nlet a = 1;\n');
  });

  it('replaces the value in place and keeps the rest', () => {
    const before = '// note\n// priority: 1\nlet a = 1;\n';
    expect(withHeader(before, 'priority', ['5'])).toBe('// note\n// priority: 5\nlet a = 1;\n');
  });

  it('removes a header with no values, and its duplicates', () => {
    expect(withHeader('// ignored: true\ncode();\n// ignored: true\n', 'ignored', [])).toBe('code();\n');
  });

  it('writes one line per required mod', () => {
    expect(withHeader('// requires: a\ncode();\n', 'requires', ['create', 'mekanism'])).toBe('// requires: create\n// requires: mekanism\ncode();\n');
  });

  it('keeps Windows line ends', () => {
    expect(withHeader('let a;\r\nlet b;\r\n', 'priority', ['2'])).toBe('// priority: 2\r\nlet a;\r\nlet b;\r\n');
  });

  it('does not touch other headers or comments with the same words', () => {
    const before = '// requires: create\n// priority is high here\nlet a;\n';
    expect(withHeader(before, 'priority', ['3'])).toBe('// priority: 3\n// requires: create\n// priority is high here\nlet a;\n');
  });
});

describe('minimalEdit', () => {
  it('finds the changed middle', () => {
    const edit = minimalEdit('aaa\nbbb\nccc', 'aaa\nBBB\nccc');
    expect(edit).toEqual({ start: 4, end: 7, text: 'BBB' });
  });

  it('is null for equal texts', () => {
    expect(minimalEdit('x', 'x')).toBeNull();
  });

  it('handles an insertion at the top', () => {
    const edit = minimalEdit('code\n', '// priority: 1\ncode\n')!;
    expect('code\n'.slice(0, edit.start) + edit.text + 'code\n'.slice(edit.end)).toBe('// priority: 1\ncode\n');
  });
});
