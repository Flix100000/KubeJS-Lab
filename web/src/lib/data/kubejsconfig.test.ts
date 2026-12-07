import { describe, expect, it } from 'vitest';
import { configPath, readConfig, worthWriting, writeConfig } from './kubejsconfig';

const common = {
  hide_server_script_errors: false,
  server_only: false,
  announce_reload: true,
  packmode: '',
  default_max_stack_size: 0,
  creative_mode_tab_icon: {},
  creative_mode_tab_name: null,
  some_future_key: 5,
};

describe('KubeJS config', () => {
  it('has the file paths', () => {
    expect(configPath('common')).toBe('config/common.json');
    expect(configPath('client')).toBe('config/client.json');
  });

  it('reads defaults for a file that is not there', () => {
    const values = readConfig('common', null);
    expect(values.announce_reload).toBe(true);
    expect(values.default_max_stack_size).toBe(0);
    expect(values.packmode).toBe('');
    expect(values.creative_mode_tab_name).toBe('');
  });

  it('reads what the file says', () => {
    const values = readConfig('common', { ...common, packmode: 'hard', default_max_stack_size: 99, creative_mode_tab_icon: { id: 'minecraft:stone' }, creative_mode_tab_name: 'My Pack' });
    expect(values).toMatchObject({ packmode: 'hard', default_max_stack_size: 99, creative_mode_tab_icon: 'minecraft:stone', creative_mode_tab_name: 'My Pack' });
  });

  it('keeps unknown keys and the order of the file', () => {
    const values = readConfig('common', common);
    values.packmode = 'easy';
    const written = JSON.parse(writeConfig('common', values, common));
    expect(written.some_future_key).toBe(5);
    expect(written.packmode).toBe('easy');
    expect(Object.keys(written).slice(0, 3)).toEqual(['hide_server_script_errors', 'server_only', 'announce_reload']);
  });

  it('writes a name and an icon the way KubeJS reads them', () => {
    const values = readConfig('common', common);
    values.creative_mode_tab_name = 'My Pack';
    values.creative_mode_tab_icon = 'minecraft:diamond';
    const written = JSON.parse(writeConfig('common', values, common));
    expect(written.creative_mode_tab_name).toBe('My Pack');
    expect(written.creative_mode_tab_icon).toEqual({ id: 'minecraft:diamond' });
    values.creative_mode_tab_name = '';
    values.creative_mode_tab_icon = '';
    const cleared = JSON.parse(writeConfig('common', values, written));
    expect(cleared.creative_mode_tab_name).toBeNull();
    expect(cleared.creative_mode_tab_icon).toEqual({});
  });

  it('keeps a name set as a text component while its words stay', () => {
    const before = { creative_mode_tab_name: { text: 'My Pack', color: 'gold' } };
    const values = readConfig('common', before);
    expect(values.creative_mode_tab_name).toBe('My Pack');
    expect(JSON.parse(writeConfig('common', values, before)).creative_mode_tab_name).toEqual({ text: 'My Pack', color: 'gold' });
    values.creative_mode_tab_name = 'Other';
    expect(JSON.parse(writeConfig('common', values, before)).creative_mode_tab_name).toBe('Other');
  });

  it('keeps the stack size in the range KubeJS accepts', () => {
    const values = readConfig('common', null);
    values.default_max_stack_size = 5_000_000_000;
    expect(JSON.parse(writeConfig('common', values, null)).default_max_stack_size).toBe(1_000_000_000);
    values.default_max_stack_size = -4;
    expect(JSON.parse(writeConfig('common', values, null)).default_max_stack_size).toBe(0);
  });

  it('only writes a missing file when something is not the default', () => {
    const values = readConfig('client', null);
    expect(worthWriting('client', values, null)).toBe(false);
    values.window_title = 'My Pack';
    expect(worthWriting('client', values, null)).toBe(true);
  });

  it('writes an existing file only when a value changed', () => {
    const before = { window_title: 'My Pack' };
    const values = readConfig('client', before);
    expect(worthWriting('client', values, before)).toBe(false);
    values.window_title = 'Other';
    expect(worthWriting('client', values, before)).toBe(true);
  });
});
