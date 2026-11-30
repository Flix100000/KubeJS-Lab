import { expect, test, vi } from 'vitest';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
vi.stubGlobal('navigator', { language: 'en' });

const { taskTitle, taskHint } = await import('./tasks');

test('a known task has its name', () => {
  expect(taskTitle('recipe')).not.toBe('recipe');
});

test('an unknown task id does not throw and comes back as it is', () => {
  expect(taskTitle('foo')).toBe('foo');
  expect(taskHint('foo')).toBe('');
});
