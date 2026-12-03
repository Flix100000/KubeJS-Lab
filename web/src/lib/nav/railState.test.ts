import { expect, test } from 'vitest';

const { rail, setRailCollapsed } = await import('./railState.svelte');

test('the rail starts open and remembers being folded to icons', () => {
  expect(rail.collapsed).toBe(false);
  setRailCollapsed(true);
  expect(rail.collapsed).toBe(true);
  expect(localStorage.getItem('kjslab.rail')).toBe('icons');
  setRailCollapsed(false);
  expect(localStorage.getItem('kjslab.rail')).toBe('open');
});
