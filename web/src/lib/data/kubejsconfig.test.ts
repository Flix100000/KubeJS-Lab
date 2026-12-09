import { describe, expect, it } from 'vitest';
import { configPath, readConfig, worthWriting, writeConfig } from './kubejsconfig';

const common = '#KubeJS Common Properties\n#Tue Dec 08 12:36:00 CET 2026\nannounceReload=true\npackmode=\ncreativeModeTabIcon=minecraft\\:purple_dye\nfutureKey=5\n';

describe('KubeJS 6 settings', () => {
  it('has the file paths', () => {
    expect(configPath('common')).toBe('config/common.properties');
    expect(configPath('dev')).toBe('config/dev.properties');
  });

  it('reads defaults and what the file says', () => {
    expect(readConfig('common', null).announceReload).toBe(true);
    const values = readConfig('common', common);
    expect(values.creativeModeTabIcon).toBe('minecraft:purple_dye');
    expect(readConfig('client', 'backgroundColor=ff0000\nmenuBackgroundScale=16.0').backgroundColor).toBe('FF0000');
    expect(readConfig('client', 'menuBackgroundScale=16.0').menuBackgroundScale).toBe(16);
  });

  it('writes values in place, keeps comments and unknown keys, appends missing ones', () => {
    const values = { ...readConfig('common', common), packmode: 'hard', creativeModeTabIcon: 'minecraft:stone', announceReload: false };
    const out = writeConfig('common', values, common);
    expect(out.startsWith('#KubeJS Common Properties\n#Tue Dec 08')).toBe(true);
    expect(out).toContain('announceReload=false\npackmode=hard\ncreativeModeTabIcon=minecraft\\:stone\nfutureKey=5\n');
    expect(out).toContain('\nsaveDevPropertiesInConfig=false\n');
    expect(readConfig('common', out)).toEqual(values);
  });

  it('only writes when something changes', () => {
    expect(worthWriting('common', readConfig('common', common), common)).toBe(false);
    expect(worthWriting('client', readConfig('client', null), null)).toBe(false);
    expect(worthWriting('client', { ...readConfig('client', null), title: 'My Pack' }, null)).toBe(true);
  });
});
