import { expect, test } from 'vitest';
import { countLabel } from './count';

test('a part still loading or failed shows … instead of 0', () => {
  expect(countLabel(0, 'loading')).toBe('…');
  expect(countLabel(0, 'failed')).toBe('…');
});

test('a loaded part shows its number, also 0', () => {
  expect(countLabel(14, 'loaded')).toBe(14);
  expect(countLabel(0, 'loaded')).toBe(0);
});
