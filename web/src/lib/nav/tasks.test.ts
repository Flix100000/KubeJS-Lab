import { expect, test, vi } from 'vitest';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
vi.stubGlobal('navigator', { language: 'en' });

const { taskTitle, taskHint, canStartTask, searchTasks } = await import('./tasks');

test('a data file form can start when the player may write its folder', () => {
  expect(canStartTask('advancement', () => true)).toBe(true);
  expect(canStartTask('advancement', () => false)).toBe(false);
});

test('a preset task is judged by its base task', () => {
  expect(canStartTask('rule:blockBroken', (path) => path.startsWith('server_scripts/'))).toBe(true);
  expect(canStartTask('recipe:minecraft:smelting', (path) => path.startsWith('client_scripts/'))).toBe(false);
});

test('a task that only reads can always start, an unknown one never', () => {
  expect(canStartTask('translations', () => false)).toBe(true);
  expect(canStartTask('nope', () => true)).toBe(false);
});

test('a known task has its name', () => {
  expect(taskTitle('recipe')).not.toBe('recipe');
});

test('an unknown task id does not throw and comes back as it is', () => {
  expect(taskTitle('foo')).toBe('foo');
  expect(taskHint('foo')).toBe('');
});

test('the search finds a task by a word that is neither in its name nor in its hint', () => {
  expect(searchTasks('config').map((task) => task.id)).toContain('kubejsConfig');
  expect(searchTasks('jukebox').map((task) => task.id)).toContain('sound');
  expect(searchTasks('compost').map((task) => task.id)).toEqual(['compost']);
});
