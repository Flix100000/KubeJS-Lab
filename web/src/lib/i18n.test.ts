import { expect, test } from 'vitest';
import { locale, t } from './i18n.svelte';

locale.lang = 'en';

test('a count of one picks the singular text where there is one', () => {
  expect(t('tags.memberCount', { count: '1' })).toBe('1 entry');
  expect(t('tags.memberCount', { count: '2' })).toBe('2 entries');
  expect(t('tags.memberCount', { count: '0' })).toBe('0 entries');
});

test('keys without a singular text keep their plural one', () => {
  expect(t('browser.more', { count: '1' })).toBe('Show more (1 left)');
});

test('German has its own singular', () => {
  locale.lang = 'de';
  expect(t('tags.memberCount', { count: '1' })).toBe('1 Eintrag');
  locale.lang = 'en';
});
