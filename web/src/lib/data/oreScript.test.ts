import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_TARGET, setTarget } from '../target';
import { isOreScriptPath, newOre, orePaths, oreScript, readOre, readOreScript, writeOre, writeOreScript, type Ore } from './ore';

afterEach(() => setTarget(DEFAULT_TARGET));

const ruby: Ore = {
  ...newOre(),
  id: 'kubejs:ruby_ore',
  targets: [
    { replaces: 'stone', block: 'kubejs:ruby_ore' },
    { replaces: 'end', block: 'kubejs:end_ruby_ore' },
  ],
  biomes: 'minecraft:plains, minecraft:desert',
  frequency: 'rarity',
  rarity: '3',
  shape: 'uniform',
  min: '-60',
  max: '12',
  discard: '0.5',
  size: '5',
  step: 'underground_decoration',
};

describe('ore biomes as a Fabric API script (Fabric)', () => {
  it('is used on Fabric only', () => {
    setTarget({ minecraft: '1.20.1', loader: 'fabric' });
    expect(oreScript()).toBe(true);
    setTarget({ minecraft: '1.20.1', loader: 'forge' });
    expect(oreScript()).toBe(false);
  });

  it('goes to startup_scripts/ores', () => {
    expect(orePaths('kubejs:ruby_ore').script).toBe('startup_scripts/ores/ruby_ore.js');
    expect(orePaths('mypack:gems/ruby').script).toBe('startup_scripts/ores/mypack_gems_ruby.js');
    expect(isOreScriptPath('startup_scripts/ores/ruby_ore.js')).toBe(true);
    expect(isOreScriptPath('startup_scripts/items.js')).toBe(false);
  });

  it('adds the placed feature to a biome tag', () => {
    const text = writeOreScript({ ...newOre(), id: 'kubejs:tin' });
    expect(text).toContain("Java.loadClass('net.fabricmc.fabric.api.biome.v1.BiomeModifications')");
    expect(text).toContain("$BiomeSelectors.tag($TagKey.create($Registries.BIOME, 'minecraft:is_overworld'))");
    expect(text).toContain("'underground_ores'");
    expect(text).toContain("$ResourceKey.create($Registries.PLACED_FEATURE, 'kubejs:tin')");
    // Its own scope: several ore scripts share one global scope.
    expect(text).toMatch(/^\(\(\) => \{$/m);
  });

  it('adds it to single biomes by id', () => {
    expect(writeOreScript(ruby)).toContain(
      "$BiomeSelectors.includeByKey($ResourceKey.create($Registries.BIOME, 'minecraft:plains'), $ResourceKey.create($Registries.BIOME, 'minecraft:desert'))",
    );
  });

  it('reads biomes and step back, with the vein from the data files', () => {
    expect(readOreScript(writeOreScript(ruby))).toEqual({ id: 'kubejs:ruby_ore', biomes: 'minecraft:plains, minecraft:desert', step: 'underground_decoration' });
    const files = writeOre(ruby, { configured: null, placed: null, modifier: null });
    const back = readOre('kubejs:ruby_ore', { configured: JSON.parse(files.configured), placed: JSON.parse(files.placed), modifier: null, script: writeOreScript(ruby) });
    expect(back).toEqual(ruby);
  });

  it('ignores scripts that are no ore', () => {
    expect(readOreScript("StartupEvents.registry('item', event => {})")).toBeNull();
  });
});
