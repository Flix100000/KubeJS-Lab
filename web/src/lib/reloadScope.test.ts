import { describe, expect, it, test } from 'vitest';
import { canReloadScriptsOnly, needsRestart } from './reloadScope';

describe('canReloadScriptsOnly', () => {
  it('accepts a script of live events in server_scripts', () => {
    expect(canReloadScriptsOnly('server_scripts/rules.js', "PlayerEvents.loggedIn(e => {});\nBlockEvents.broken(e => {});\nServerEvents.tick(() => {});")).toBe(true);
  });

  it('wants a full reload when data is read', () => {
    expect(canReloadScriptsOnly('server_scripts/r.js', "ServerEvents.recipes(e => {});")).toBe(false);
    expect(canReloadScriptsOnly('server_scripts/r.js', "PlayerEvents.loggedIn(e => {});\nServerEvents.tags('item', e => {});")).toBe(false);
    expect(canReloadScriptsOnly('server_scripts/c.js', "ServerEvents.commandRegistry(e => {});")).toBe(false);
  });

  it('wants a full reload for a file that listens to nothing, or is not a server script', () => {
    expect(canReloadScriptsOnly('server_scripts/lib.js', 'const a = 1;')).toBe(false);
    expect(canReloadScriptsOnly('client_scripts/x.js', 'PlayerEvents.tick(() => {});')).toBe(false);
    expect(canReloadScriptsOnly('startup_scripts/x.js', 'ItemEvents.modification(() => {});')).toBe(false);
  });
});

test('startup scripts and registry data need a restart, other data and scripts do not', () => {
  for (const path of ['startup_scripts/items.js', 'data/kubejs/worldgen/configured_feature/ore.json', 'data/kubejs/neoforge/biome_modifier/ore.json', 'data/kubejs/enchantment/lifesteal.json', 'data/kubejs/damage_type/radiation.json', 'data/kubejs/painting_variant/sunset.json']) {
    expect(needsRestart(path), path).toBe(true);
  }
  for (const path of ['server_scripts/recipes.js', 'data/kubejs/advancement/a.json', 'data/kubejs/loot_table/blocks/x.json', 'data/kubejs/neoforge/loot_modifiers/x.json', 'assets/kubejs/lang/en_us.json', 'client_scripts/tooltips.js']) {
    expect(needsRestart(path), path).toBe(false);
  }
});
