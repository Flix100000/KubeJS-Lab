import { expect, test, vi } from 'vitest';

// route.svelte.ts reads the hash and listens for changes on import.
vi.stubGlobal('location', { hash: '' });
vi.stubGlobal('addEventListener', () => {});

const { parseHash, buildHref } = await import('./route.svelte');

test('no hash and #/start land on the main menu', () => {
  expect(parseHash('').mode).toBe('start');
  expect(parseHash('#/start').mode).toBe('start');
});

test('#/ is the code editor', () => {
  expect(parseHash('#/').mode).toBe('editor');
});

test('#/build is the task list', () => {
  expect(parseHash('#/build')).toEqual({ mode: 'build', kind: 'home', id: '' });
});

test('#/build/<task> keeps presets with colons', () => {
  expect(parseHash('#/build/recipe%3Aminecraft%3Asmelting')).toEqual({ mode: 'build', kind: 'home', id: 'recipe:minecraft:smelting' });
  expect(parseHash(buildHref('rule:blockBroken'))).toEqual({ mode: 'build', kind: 'home', id: 'rule:blockBroken' });
});

test('goal and mods pages have their own routes', () => {
  expect(parseHash('#/wiki/goal/recipes')).toEqual({ mode: 'wiki', kind: 'goal', id: 'recipes' });
  expect(parseHash('#/wiki/mods')).toEqual({ mode: 'wiki', kind: 'mods', id: '' });
});

test('recipe browser and wiki routes stay as they were', () => {
  expect(parseHash('#/recipes/minecraft%3Ablasting')).toEqual({ mode: 'recipes', kind: 'home', id: 'minecraft:blasting' });
  expect(parseHash('#/wiki/event/ServerEvents.recipes')).toEqual({ mode: 'wiki', kind: 'event', id: 'ServerEvents.recipes' });
});
