import { expect, test } from 'vitest';
import { taskTitle } from '../nav/tasks';
import { buildHref } from './route.svelte';
import { setLangMode } from '../i18n.svelte';
import { eventHits, goalHits, searchWiki, type WikiHit } from './search';

const hit = (label: string, kind: WikiHit['kind'] = 'event', extra: Partial<WikiHit> = {}): WikiHit => ({
  label,
  detail: '',
  href: `#/wiki/${kind}/${label}`,
  key: `${kind}:${label}`,
  kind,
  ...extra,
});

const all = () => true;

test('an exact name comes before names that only contain it', () => {
  const hits = [hit('ServerEvents.recipes'), hit('recipes', 'namespace')];
  expect(searchWiki('recipes', hits, all).map((h) => h.label)).toEqual(['recipes', 'ServerEvents.recipes']);
});

test('java classes come after script names', () => {
  const hits = [hit('Recipe', 'class'), hit('ServerEvents.recipes')];
  expect(searchWiki('recipe', hits, all).map((h) => h.kind)).toEqual(['event', 'class']);
});

test('a hidden script type is left out', () => {
  expect(searchWiki('broken', [hit('BlockEvents.broken', 'event', { types: ['server'] })], () => false)).toEqual([]);
});

test('a hit is found by what it does when its name does not match', () => {
  const found = searchWiki('chest opened', [hit('PlayerEvents.chestOpened', 'event', { text: 'a player opens a chest.' })], all);
  expect(found.map((h) => h.label)).toEqual(['PlayerEvents.chestOpened']);
});

test('goals and tasks are found by their translated names', () => {
  expect(goalHits(taskTitle('recipe')).some((h) => h.kind === 'task' && h.href === buildHref('recipe'))).toBe(true);
});

test("an event is found by its plain title", () => {
  setLangMode('en');
  const hits = eventHits([{ name: 'BlockEvents', events: [{ name: 'broken', scriptTypes: ['server'], hasResult: true, targetRequired: false }] }]);
  expect(searchWiki('block is broken', hits, all).map((h) => h.label)).toEqual(['BlockEvents.broken']);
});

test('blank query finds nothing', () => {
  expect(searchWiki('   ', [hit('x')], all)).toEqual([]);
  expect(goalHits('  ')).toEqual([]);
});
