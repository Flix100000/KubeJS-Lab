// KubeJS 6's own settings: `kubejs/config/common.properties`, `client.properties` and, when
// `saveDevPropertiesInConfig` is on, `dev.properties` (otherwise KubeJS keeps it in
// `local/kubejs/`, outside what the editor may write). Keys and defaults are the ones of
// `CommonProperties`, `ClientProperties` and `DevProperties`. Lines the form does not know, and
// comments, stay where they are.

export type ConfigFile = 'common' | 'client' | 'dev';
export type ConfigKind = 'bool' | 'int' | 'number' | 'text' | 'item' | 'color';
export type ConfigValue = boolean | number | string;
export type ConfigValues = Record<string, ConfigValue>;

export interface ConfigField {
  key: string;
  kind: ConfigKind;
  def: ConfigValue;
}

const bool = (key: string, def: boolean): ConfigField => ({ key, kind: 'bool', def });

export const CONFIG_FIELDS: Record<ConfigFile, ConfigField[]> = {
  common: [
    { key: 'packmode', kind: 'text', def: '' },
    { key: 'creativeModeTabIcon', kind: 'item', def: 'minecraft:purple_dye' },
    bool('announceReload', true),
    bool('hideServerScriptErrors', false),
    bool('serverOnly', false),
    bool('startupErrorGUI', true),
    { key: 'startupErrorReportUrl', kind: 'text', def: '' },
    bool('matchJsonRecipes', true),
    bool('ignoreCustomUniqueRecipeIds', false),
    bool('allowAsyncStreams', true),
    bool('saveDevPropertiesInConfig', false),
  ],
  client: [
    { key: 'title', kind: 'text', def: '' },
    bool('disableRecipeBook', false),
    bool('showTagNames', false),
    bool('blurScaledPackIcon', true),
    bool('exportAtlases', false),
    bool('overrideColors', false),
    { key: 'backgroundColor', kind: 'color', def: '2E3440' },
    { key: 'barColor', kind: 'color', def: 'ECEFF4' },
    { key: 'barBorderColor', kind: 'color', def: 'ECEFF4' },
    { key: 'fmlLogColor', kind: 'color', def: 'ECEFF4' },
    { key: 'fmlMemoryColor', kind: 'color', def: 'ECEFF4' },
    { key: 'menuBackgroundBrightness', kind: 'int', def: 64 },
    { key: 'menuInnerBackgroundBrightness', kind: 'int', def: 32 },
    { key: 'menuBackgroundScale', kind: 'number', def: 32 },
  ],
  dev: [
    bool('debugInfo', false),
    bool('dataPackOutput', false),
    bool('logAddedRecipes', false),
    bool('logRemovedRecipes', false),
    bool('logModifiedRecipes', false),
    bool('logSkippedRecipes', false),
    bool('logSkippedTags', false),
    bool('logErroringRecipes', true),
    bool('logInvalidRecipeHandlers', true),
    bool('logSkippedPlugins', true),
    bool('logGeneratedData', false),
    bool('strictTags', false),
    bool('alwaysCaptureErrors', false),
  ],
};

/** The colours of the loading screen only count with this on. */
export const COLOR_SWITCH = 'overrideColors';

export const configPath = (file: ConfigFile) => `config/${file}.properties`;

/** Java's `.properties` escaping for a value: `minecraft:x` is written `minecraft\:x`. */
const escape = (value: string) => value.replace(/\\/g, '\\\\').replace(/([:=#!])/g, '\\$1').replace(/^ /, '\\ ').replace(/\n/g, '\\n');
const unescape = (value: string) => value.replace(/\\(u[0-9a-fA-F]{4}|.)/g, (_, c: string) => (c.length === 5 ? String.fromCharCode(parseInt(c.slice(1), 16)) : c === 'n' ? '\n' : c === 't' ? '\t' : c));

/** `key=value` lines of a properties file (comments and blank lines skipped). */
export function parseProperties(text: string | null): Map<string, string> {
  const out = new Map<string, string>();
  for (const raw of (text ?? '').split(/\r?\n/)) {
    const line = raw.trimStart();
    if (!line || line.startsWith('#') || line.startsWith('!')) continue;
    const m = line.match(/^((?:[^\\:=\s]|\\.)+)\s*[:=\s]\s*(.*)$/) ?? line.match(/^((?:[^\\:=\s]|\\.)+)()$/);
    if (m) out.set(unescape(m[1]), unescape(m[2]));
  }
  return out;
}

const HEX = /^[0-9a-f]{6}$/i;

/** The values of a file as the form shows them; missing or unreadable keys have their default. */
export function readConfig(file: ConfigFile, text: string | null): ConfigValues {
  const props = parseProperties(text);
  const out: ConfigValues = {};
  for (const field of CONFIG_FIELDS[file]) {
    const raw = props.get(field.key);
    if (raw === undefined) out[field.key] = field.def;
    else if (field.kind === 'bool') out[field.key] = raw === 'true' ? true : raw === 'false' ? false : field.def;
    else if (field.kind === 'int' || field.kind === 'number') {
      const n = Number(raw);
      out[field.key] = raw.trim() !== '' && Number.isFinite(n) ? n : field.def;
    } else if (field.kind === 'color') out[field.key] = HEX.test(raw.replace(/^#/, '')) ? raw.replace(/^#/, '').toUpperCase() : field.def;
    else out[field.key] = raw;
  }
  return out;
}

function valueText(field: ConfigField, value: ConfigValue): string {
  if (field.kind === 'bool') return value ? 'true' : 'false';
  if (field.kind === 'int') return String(Math.trunc(Number(value) || 0));
  if (field.kind === 'number') {
    const n = Number(value) || 0;
    return Number.isInteger(n) ? n.toFixed(1) : String(n);
  }
  if (field.kind === 'color') {
    const hex = String(value).replace(/^#/, '').toUpperCase();
    return HEX.test(hex) ? hex : String(field.def);
  }
  return escape(String(value).trim());
}

/** The file with these values written in: known keys in place, missing ones appended, the rest kept. */
export function writeConfig(file: ConfigFile, values: ConfigValues, before: string | null): string {
  const fields = new Map(CONFIG_FIELDS[file].map((f) => [f.key, f]));
  const done = new Set<string>();
  const lines = (before ?? '').split(/\r?\n/);
  if (lines[lines.length - 1] === '') lines.pop();
  const out = lines.map((raw) => {
    const line = raw.trimStart();
    if (!line || line.startsWith('#') || line.startsWith('!')) return raw;
    const key = [...parseProperties(line).keys()][0];
    const field = key === undefined ? undefined : fields.get(key);
    if (!field || done.has(field.key)) return raw;
    done.add(field.key);
    return `${field.key}=${valueText(field, values[field.key] ?? field.def)}`;
  });
  if (out.length === 0) out.push(`#KubeJS ${file[0].toUpperCase()}${file.slice(1)} Properties`);
  for (const field of CONFIG_FIELDS[file]) if (!done.has(field.key)) out.push(`${field.key}=${valueText(field, values[field.key] ?? field.def)}`);
  return `${out.join('\n')}\n`;
}

/**
 * Whether writing the file would change anything: an existing file when a value differs from what
 * it holds, a missing one when a value is not the default.
 */
export function worthWriting(file: ConfigFile, values: ConfigValues, before: string | null): boolean {
  const was = readConfig(file, before);
  return CONFIG_FIELDS[file].some((f) => valueText(f, values[f.key] ?? f.def) !== valueText(f, was[f.key]));
}
