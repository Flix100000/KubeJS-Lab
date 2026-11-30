import { expect, test, vi } from 'vitest';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });

const { clampLayout, setLayout, layout, LAYOUT_DEFAULTS } = await import('./layout.svelte');

test('sizes stay inside their range', () => {
  expect(clampLayout('aside', 20)).toBe(160);
  expect(clampLayout('aside', 9999)).toBe(560);
  expect(clampLayout('blocks', 50.4)).toBe(50);
});

test('a dragged size is kept', () => {
  setLayout('problems', 300);
  expect(layout.problems).toBe(300);
  expect(JSON.parse(store.get('kjslab.layout')!).problems).toBe(300);
});

test('defaults are inside their ranges', () => {
  for (const key of Object.keys(LAYOUT_DEFAULTS) as (keyof typeof LAYOUT_DEFAULTS)[]) {
    expect(clampLayout(key, LAYOUT_DEFAULTS[key])).toBe(LAYOUT_DEFAULTS[key]);
  }
});
