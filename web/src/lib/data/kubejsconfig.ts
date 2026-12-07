// KubeJS' own settings, `kubejs/config/common.json` and `client.json` (KubeJS 7: JSON, no longer
// `.properties`). The keys and their defaults are the ones of KubeJS' `CommonProperties` and
// `ClientProperties`; a key the form does not know is kept as it is. Developer settings live
// outside `kubejs/` (in `local/`), so they are not part of this.

export type ConfigFile = 'common' | 'client';
export type ConfigKind = 'bool' | 'int' | 'text' | 'item' | 'name';
export type ConfigValue = boolean | number | string;
export type ConfigValues = Record<string, ConfigValue>;

export interface ConfigField {
  key: string;
  kind: ConfigKind;
  def: ConfigValue;
}

/** `kind`: `item` is an item id written as KubeJS' icon object; `name` a text or null. */
export const CONFIG_FIELDS: Record<ConfigFile, ConfigField[]> = {
  common: [
    { key: 'packmode', kind: 'text', def: '' },
    { key: 'creative_mode_tab_name', kind: 'name', def: '' },
    { key: 'creative_mode_tab_icon', kind: 'item', def: '' },
    { key: 'default_max_stack_size', kind: 'int', def: 0 },
    { key: 'remove_slot_limit', kind: 'bool', def: false },
    { key: 'announce_reload', kind: 'bool', def: true },
    { key: 'hide_server_script_errors', kind: 'bool', def: false },
    { key: 'server_only', kind: 'bool', def: false },
    { key: 'startup_error_gui', kind: 'bool', def: true },
    { key: 'startup_error_report_url', kind: 'text', def: '' },
    { key: 'match_json_recipes', kind: 'bool', def: true },
    { key: 'ignore_custom_unique_recipe_ids', kind: 'bool', def: false },
    { key: 'allow_async_streams', kind: 'bool', def: true },
    { key: 'save_dev_properties_in_config', kind: 'bool', def: false },
  ],
  client: [
    { key: 'window_title', kind: 'text', def: '' },
    { key: 'disable_recipe_book', kind: 'bool', def: false },
    { key: 'custom_stack_size_text', kind: 'bool', def: true },
    { key: 'shrink_stack_size_text', kind: 'bool', def: true },
    { key: 'blur_scaled_pack_icon', kind: 'bool', def: true },
    { key: 'export_atlases', kind: 'bool', def: false },
  ],
};

export const MAX_STACK_SIZE = 1_000_000_000;

export const configPath = (file: ConfigFile) => `config/${file}.json`;

type Json = Record<string, unknown>;

/** The text of a creative tab name: a plain string, or a text component's `text`. */
function nameText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && typeof (value as Json).text === 'string') return (value as Json).text as string;
  return '';
}

function iconId(value: unknown): string {
  return value && typeof value === 'object' && typeof (value as Json).id === 'string' ? ((value as Json).id as string) : '';
}

/** The values of a file as the form shows them; missing keys have their default. */
export function readConfig(file: ConfigFile, json: Json | null): ConfigValues {
  const out: ConfigValues = {};
  for (const field of CONFIG_FIELDS[file]) {
    const raw = json?.[field.key];
    if (field.kind === 'bool') out[field.key] = typeof raw === 'boolean' ? raw : (field.def as boolean);
    else if (field.kind === 'int') out[field.key] = typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.min(MAX_STACK_SIZE, Math.trunc(raw))) : (field.def as number);
    else if (field.kind === 'name') out[field.key] = nameText(raw);
    else if (field.kind === 'item') out[field.key] = iconId(raw);
    else out[field.key] = typeof raw === 'string' ? raw : (field.def as string);
  }
  return out;
}

/** The file's JSON with these values written in; keys the form does not know stay, in their place. */
export function writeConfig(file: ConfigFile, values: ConfigValues, before: Json | null): string {
  const out: Json = { ...(before ?? {}) };
  for (const field of CONFIG_FIELDS[file]) {
    const value = values[field.key] ?? field.def;
    const old = before?.[field.key];
    if (field.kind === 'int') {
      out[field.key] = Math.max(0, Math.min(MAX_STACK_SIZE, Math.trunc(Number(value) || 0)));
    } else if (field.kind === 'name') {
      const text = String(value).trim();
      // A name set as a full text component stays as it is while its words are not changed.
      out[field.key] = text === '' ? null : text === nameText(old) && typeof old === 'object' && old !== null ? old : text;
    } else if (field.kind === 'item') {
      const id = String(value).trim();
      out[field.key] = id === '' ? {} : { ...(old && typeof old === 'object' ? (old as Json) : {}), id };
    } else {
      out[field.key] = value;
    }
  }
  return `${JSON.stringify(out, null, 2)}\n`;
}

/**
 * Whether writing the file would change anything: an existing file when a value differs from what
 * it holds, a missing one when a value is not the default.
 */
export function worthWriting(file: ConfigFile, values: ConfigValues, before: Json | null): boolean {
  const was = before === null ? null : readConfig(file, before);
  return CONFIG_FIELDS[file].some((f) => values[f.key] !== (was ? was[f.key] : f.def));
}
