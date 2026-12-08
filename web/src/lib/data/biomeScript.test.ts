import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_TARGET, setTarget } from '../target';
import { biomeChangePath, newBiomeChange, writeBiomeChange } from './biome';

afterEach(() => setTarget(DEFAULT_TARGET));

describe('biome changes', () => {
  it('are NeoForge and Forge data files', () => {
    expect(biomeChangePath('kubejs:more_pigs')).toBe('data/kubejs/neoforge/biome_modifier/more_pigs.json');
    setTarget({ minecraft: '1.20.1', kubejs: 6, loader: 'forge' });
    expect(biomeChangePath('kubejs:more_pigs')).toBe('data/kubejs/forge/biome_modifier/more_pigs.json');
    expect(JSON.parse(writeBiomeChange({ ...newBiomeChange('removeSpawns'), id: 'kubejs:x', ids: ['minecraft:zombie'] }, null)).type).toBe('forge:remove_spawns');
  });

  it('are WorldgenEvents scripts on Fabric 1.20', () => {
    setTarget({ minecraft: '1.20.1', kubejs: 6, loader: 'fabric' });
    expect(biomeChangePath('kubejs:more_pigs')).toBe('startup_scripts/biomes/more_pigs.js');
    const add = writeBiomeChange({ ...newBiomeChange('addSpawns'), id: 'kubejs:more_pigs', biomes: '#minecraft:is_forest', spawns: [{ entity: 'minecraft:pig', weight: '10', min: '2', max: '1' }] }, null);
    expect(add).toBe(
      [
        "// kubejs:more_pigs: made with KubeJS Lab's biome form",
        'WorldgenEvents.add(event => {',
        '  event.addSpawn(spawn => {',
        "    spawn.biomes = '#minecraft:is_forest'",
        "    spawn.entity = 'minecraft:pig'",
        '    spawn._category = spawn._entity.getCategory()',
        '    spawn.weight = 10',
        '    spawn.minCount = 2',
        '    spawn.maxCount = 2',
        '  })',
        '})',
        '',
      ].join('\n'),
    );
    const remove = writeBiomeChange({ ...newBiomeChange('removeFeatures'), id: 'kubejs:no_diamonds', biomes: 'minecraft:plains, minecraft:desert', ids: ['minecraft:ore_diamond'], step: 'underground_ores' }, null);
    expect(remove).toContain("event.removeFeatureById(['minecraft:plains', 'minecraft:desert'], 'underground_ores', ['minecraft:ore_diamond'])");
  });
});
