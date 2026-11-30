import { beforeEach, expect, test } from 'vitest';
import { geodeUrl, loadGeodeTextures, resetGeodeCache } from './geode';

beforeEach(() => resetGeodeCache());

test('all textures load → true', async () => {
  expect(await loadGeodeTextures(async () => true)).toBe(true);
});

test('one texture missing → false (fallback)', async () => {
  expect(await loadGeodeTextures(async (u) => !u.includes('calcite'))).toBe(false);
});

test('a probe that throws counts as missing', async () => {
  expect(
    await loadGeodeTextures(async () => {
      throw new Error('offline');
    }),
  ).toBe(false);
});

test('urls go through the icon endpoint', () => {
  expect(geodeUrl('amethyst_block')).toBe('/icons/texture/minecraft/block/amethyst_block.png');
});
