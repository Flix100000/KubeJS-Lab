import { beforeEach, expect, test, vi } from 'vitest';

const store = new Map<string, string>();
let failWrites = false;
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => {
    if (failWrites) throw new Error('quota');
    store.set(k, v);
  },
});

const { parseRecent, remember, forget, recent } = await import('./recent.svelte');

beforeEach(() => {
  recent.list = [];
  store.clear();
  failWrites = false;
});

test('garbage in storage gives an empty list', () => {
  expect(parseRecent(null)).toEqual([]);
  expect(parseRecent('garbage')).toEqual([]);
  expect(parseRecent('{"a":1}')).toEqual([]);
  expect(parseRecent('[{"kind":"x"}]')).toEqual([]);
});

test('keeps well-formed entries', () => {
  const raw = JSON.stringify([{ kind: 'file', path: 'server_scripts/a.js', line: 3, at: 5 }, { kind: 'form' }]);
  expect(parseRecent(raw)).toEqual([{ kind: 'file', path: 'server_scripts/a.js', line: 3, at: 5 }]);
});

test('keeps the newest six, newest first', () => {
  for (let i = 0; i < 8; i++) remember({ kind: 'file', path: `f${i}.js` }, i);
  expect(recent.list.map((e) => e.path)).toEqual(['f7.js', 'f6.js', 'f5.js', 'f4.js', 'f3.js', 'f2.js']);
});

test('the same file twice is one entry with the latest line', () => {
  remember({ kind: 'file', path: 'a.js', line: 1 }, 1);
  remember({ kind: 'file', path: 'b.js' }, 2);
  remember({ kind: 'file', path: 'a.js', line: 9 }, 3);
  expect(recent.list).toEqual([
    { kind: 'file', path: 'a.js', line: 9, at: 3 },
    { kind: 'file', path: 'b.js', at: 2 },
  ]);
});

test('a form and its file are separate entries', () => {
  remember({ kind: 'file', path: 'r.js' }, 1);
  remember({ kind: 'form', path: 'r.js', task: 'recipe' }, 2);
  expect(recent.list).toHaveLength(2);
});

test('persists and survives a storage that throws', () => {
  remember({ kind: 'file', path: 'a.js' }, 1);
  expect(JSON.parse(store.get('kjslab.recent')!)).toHaveLength(1);
  failWrites = true;
  expect(() => remember({ kind: 'file', path: 'b.js' }, 2)).not.toThrow();
  expect(recent.list).toHaveLength(2);
});

test('forget removes every entry of a path', () => {
  remember({ kind: 'file', path: 'a.js' }, 1);
  remember({ kind: 'form', path: 'a.js', task: 'tag' }, 2);
  remember({ kind: 'file', path: 'b.js' }, 3);
  forget('a.js');
  expect(recent.list.map((e) => e.path)).toEqual(['b.js']);
});
