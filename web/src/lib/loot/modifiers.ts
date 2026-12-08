// Loot functions and conditions as form fields. Each known type (Minecraft 1.21.1, read from its
// codecs, with the 1.20.1 variants below) lists its fields as paths into the JSON object; the editor reads and writes those paths
// in place, so keys the form does not know stay as they are. Unknown types are edited as JSON.

import type { PickKind } from '../Picker.svelte';
import { typeOf, type Json } from './model';
import { getTarget, isLegacy } from '../target';

export type ModifierKind = 'function' | 'condition';

export type FieldKind =
  /** A number provider: number, from–to, binomial (like count or rolls). */
  | { kind: 'provider' }
  | { kind: 'number'; integer?: boolean; min?: number; max?: number; step?: number }
  /** A boolean; optional ones get "not set" as a third state. */
  | { kind: 'bool' }
  /** One id from a registry; `tags` also allows `#tag`. */
  | { kind: 'id'; pick: PickKind; registry?: string; tags?: boolean }
  /** A holder set: one id, one `#tag`, or a list of ids. */
  | { kind: 'ids'; pick: PickKind; registry?: string }
  | { kind: 'select'; options: string[] }
  /** A plain text, e.g. an id of a data pack file the game has no registry for. */
  | { kind: 'plain'; placeholder?: string }
  /** A text component: plain text with an optional colour and italic switch. */
  | { kind: 'text' }
  | { kind: 'texts' }
  /** An int range: one number or `{ min, max }`. */
  | { kind: 'range' }
  | { kind: 'numbers' }
  /** `{ "minecraft:sharpness": 3, ... }`: enchantment id to level (number provider). */
  | { kind: 'enchantMap' }
  /** A level-based value: a number, or base + per level above the first. */
  | { kind: 'levelValue' }
  /** `{ "age": "7" }` block state properties, written as `age=7` lines. */
  | { kind: 'properties' }
  | { kind: 'condition' }
  | { kind: 'conditions' }
  | { kind: 'json' };

export type FieldSpec = FieldKind & {
  /** Where the value sits in the object. */
  path: (string | number)[];
  /** Names the label `loot.field.<label>` and the help `help.loot.field.<label>`. */
  label: string;
  required?: boolean;
  /** Shown only while this is true, e.g. parameters of the chosen bonus formula. */
  when?: (node: Json) => boolean;
};

export interface ModifierSpec {
  /** Full id, e.g. minecraft:set_count. */
  id: string;
  kind: ModifierKind;
  fields: FieldSpec[];
  /** What a new one starts with besides its type. */
  init?: () => Json;
}

const ENCHANTMENT = { pick: 'other' as PickKind, registry: 'minecraft:enchantment' };
const ENTITY_TARGETS = ['this', 'attacker', 'direct_attacker', 'attacking_player'];
const formula = (id: string) => (node: Json) => (node.formula ?? '').replace(/^minecraft:/, '') === id;

const fn = (name: string, fields: FieldSpec[] = [], init?: () => Json): ModifierSpec => ({ id: `minecraft:${name}`, kind: 'function', fields, init });
const cond = (name: string, fields: FieldSpec[] = [], init?: () => Json): ModifierSpec => ({ id: `minecraft:${name}`, kind: 'condition', fields, init });

export const FUNCTIONS: ModifierSpec[] = [
  fn('set_count', [
    { kind: 'provider', path: ['count'], label: 'count', required: true },
    { kind: 'bool', path: ['add'], label: 'add' },
  ], () => ({ count: 1 })),
  fn('apply_bonus', [
    { kind: 'id', ...ENCHANTMENT, path: ['enchantment'], label: 'enchantment', required: true },
    { kind: 'select', options: ['minecraft:ore_drops', 'minecraft:uniform_bonus_count', 'minecraft:binomial_with_bonus_count'], path: ['formula'], label: 'formula', required: true },
    { kind: 'number', integer: true, path: ['parameters', 'bonusMultiplier'], label: 'bonusMultiplier', when: formula('uniform_bonus_count') },
    { kind: 'number', integer: true, path: ['parameters', 'extra'], label: 'extra', when: formula('binomial_with_bonus_count') },
    { kind: 'number', min: 0, max: 1, step: 0.05, path: ['parameters', 'probability'], label: 'probability', when: formula('binomial_with_bonus_count') },
  ], () => ({ enchantment: 'minecraft:fortune', formula: 'minecraft:ore_drops' })),
  fn('enchanted_count_increase', [
    { kind: 'id', ...ENCHANTMENT, path: ['enchantment'], label: 'enchantment', required: true },
    { kind: 'provider', path: ['count'], label: 'countPerLevel', required: true },
    { kind: 'number', integer: true, min: 0, path: ['limit'], label: 'limit' },
  ], () => ({ enchantment: 'minecraft:looting', count: { type: 'minecraft:uniform', min: 0, max: 1 } })),
  fn('explosion_decay'),
  fn('limit_count', [{ kind: 'range', path: ['limit'], label: 'limit', required: true }], () => ({ limit: { min: 1, max: 64 } })),
  fn('enchant_randomly', [
    { kind: 'ids', ...ENCHANTMENT, path: ['options'], label: 'enchantmentOptions' },
    { kind: 'bool', path: ['only_compatible'], label: 'onlyCompatible' },
  ]),
  fn('enchant_with_levels', [
    { kind: 'provider', path: ['levels'], label: 'levels', required: true },
    { kind: 'ids', ...ENCHANTMENT, path: ['options'], label: 'enchantmentOptions' },
  ], () => ({ levels: 30 })),
  fn('set_enchantments', [
    { kind: 'enchantMap', path: ['enchantments'], label: 'enchantments' },
    { kind: 'bool', path: ['add'], label: 'addLevels' },
  ], () => ({ enchantments: {} })),
  fn('set_name', [
    { kind: 'text', path: ['name'], label: 'name' },
    { kind: 'select', options: ['custom_name', 'item_name'], path: ['target'], label: 'nameTarget' },
  ], () => ({ name: '' })),
  fn('set_lore', [
    { kind: 'texts', path: ['lore'], label: 'lore', required: true },
    { kind: 'select', options: ['append', 'replace_all', 'insert'], path: ['mode'], label: 'loreMode', required: true },
  ], () => ({ lore: [''], mode: 'append' })),
  fn('set_damage', [
    { kind: 'provider', path: ['damage'], label: 'damage', required: true },
    { kind: 'bool', path: ['add'], label: 'add' },
  ], () => ({ damage: { type: 'minecraft:uniform', min: 0.5, max: 1 } })),
  fn('furnace_smelt'),
  fn('set_item', [{ kind: 'id', pick: 'item', path: ['item'], label: 'item', required: true }], () => ({ item: '' })),
  fn('set_potion', [{ kind: 'id', pick: 'other', registry: 'minecraft:potion', path: ['id'], label: 'potion', required: true }], () => ({ id: '' })),
  fn('set_custom_model_data', [{ kind: 'provider', path: ['value'], label: 'customModelData', required: true }], () => ({ value: 1 })),
  fn('copy_name', [{ kind: 'select', options: ['block_entity', 'this', 'attacking_entity', 'last_damage_player'], path: ['source'], label: 'nameSource', required: true }], () => ({ source: 'block_entity' })),
  fn('fill_player_head', [{ kind: 'select', options: ENTITY_TARGETS, path: ['entity'], label: 'entity', required: true }], () => ({ entity: 'this' })),
  fn('set_components', [{ kind: 'json', path: ['components'], label: 'components' }], () => ({ components: {} })),
  fn('reference', [{ kind: 'plain', placeholder: 'mypack:my_modifier', path: ['name'], label: 'reference', required: true }], () => ({ name: '' })),
];

export const CONDITIONS: ModifierSpec[] = [
  cond('random_chance', [{ kind: 'provider', path: ['chance'], label: 'chance', required: true }], () => ({ chance: 0.5 })),
  cond('random_chance_with_enchanted_bonus', [
    { kind: 'id', ...ENCHANTMENT, path: ['enchantment'], label: 'enchantment', required: true },
    { kind: 'number', min: 0, max: 1, step: 0.01, path: ['unenchanted_chance'], label: 'unenchantedChance', required: true },
    { kind: 'levelValue', path: ['enchanted_chance'], label: 'enchantedChance', required: true },
  ], () => ({ enchantment: 'minecraft:looting', unenchanted_chance: 0.025, enchanted_chance: { type: 'minecraft:linear', base: 0.035, per_level_above_first: 0.01 } })),
  cond('killed_by_player'),
  cond('survives_explosion'),
  cond('match_tool', [
    { kind: 'ids', pick: 'item', path: ['predicate', 'items'], label: 'toolItems' },
    { kind: 'id', ...ENCHANTMENT, path: ['predicate', 'predicates', 'minecraft:enchantments', 0, 'enchantments'], label: 'toolEnchantment' },
    { kind: 'number', integer: true, min: 1, path: ['predicate', 'predicates', 'minecraft:enchantments', 0, 'levels', 'min'], label: 'minLevel' },
  ], () => ({ predicate: {} })),
  cond('table_bonus', [
    { kind: 'id', ...ENCHANTMENT, path: ['enchantment'], label: 'enchantment', required: true },
    { kind: 'numbers', path: ['chances'], label: 'chancesPerLevel', required: true },
  ], () => ({ enchantment: 'minecraft:fortune', chances: [0.05, 0.0625, 0.083, 0.1] })),
  cond('weather_check', [
    { kind: 'bool', path: ['raining'], label: 'raining' },
    { kind: 'bool', path: ['thundering'], label: 'thundering' },
  ]),
  cond('time_check', [
    { kind: 'range', path: ['value'], label: 'time', required: true },
    { kind: 'number', integer: true, min: 1, path: ['period'], label: 'period' },
  ], () => ({ value: { min: 0, max: 12000 }, period: 24000 })),
  cond('block_state_property', [
    { kind: 'id', pick: 'block', path: ['block'], label: 'block', required: true },
    { kind: 'properties', path: ['properties'], label: 'properties' },
  ], () => ({ block: '' })),
  cond('entity_properties', [
    { kind: 'select', options: ENTITY_TARGETS, path: ['entity'], label: 'entity', required: true },
    { kind: 'json', path: ['predicate'], label: 'entityPredicate' },
  ], () => ({ entity: 'this', predicate: {} })),
  cond('location_check', [
    { kind: 'ids', pick: 'other', registry: 'minecraft:worldgen/biome', path: ['predicate', 'biomes'], label: 'biomes' },
    { kind: 'id', pick: 'other', registry: 'minecraft:dimension', path: ['predicate', 'dimension'], label: 'dimension' },
  ], () => ({ predicate: {} })),
  cond('inverted', [{ kind: 'condition', path: ['term'], label: 'term', required: true }], () => ({ term: { condition: 'minecraft:killed_by_player' } })),
  cond('any_of', [{ kind: 'conditions', path: ['terms'], label: 'terms', required: true }], () => ({ terms: [] })),
  cond('all_of', [{ kind: 'conditions', path: ['terms'], label: 'terms', required: true }], () => ({ terms: [] })),
  cond('damage_source_properties', [{ kind: 'json', path: ['predicate'], label: 'damagePredicate' }], () => ({ predicate: {} })),
  // NeoForge: "can the tool do this", e.g. shears_dig instead of a list of shears items.
  {
    id: 'neoforge:can_item_perform_ability',
    kind: 'condition',
    fields: [{ kind: 'select', options: ['shears_dig', 'axe_dig', 'pickaxe_dig', 'shovel_dig', 'hoe_dig', 'sword_dig', 'shears_harvest', 'axe_strip', 'till', 'brush_brush'], path: ['ability'], label: 'ability', required: true }],
    init: () => ({ ability: 'shears_dig' }),
  },
  cond('reference', [{ kind: 'plain', placeholder: 'mypack:my_predicate', path: ['name'], label: 'reference', required: true }], () => ({ name: '' })),
];

// ------------------------------------------------------------ Minecraft 1.20

/** Minecraft 1.20's own variants: where a 1.21 type is missing or named or shaped differently. */
const LEGACY_FUNCTIONS: Record<string, ModifierSpec | null> = {
  'minecraft:enchanted_count_increase': fn('looting_enchant', [
    { kind: 'provider', path: ['count'], label: 'countPerLevel', required: true },
    { kind: 'number', integer: true, min: 0, path: ['limit'], label: 'limit' },
  ], () => ({ count: { type: 'minecraft:uniform', min: 0, max: 1 } })),
  'minecraft:enchant_randomly': fn('enchant_randomly', [{ kind: 'ids', ...ENCHANTMENT, path: ['enchantments'], label: 'enchantmentOptions' }]),
  'minecraft:enchant_with_levels': fn('enchant_with_levels', [
    { kind: 'provider', path: ['levels'], label: 'levels', required: true },
    { kind: 'bool', path: ['treasure'], label: 'treasure' },
  ], () => ({ levels: 30 })),
  'minecraft:set_name': fn('set_name', [{ kind: 'text', path: ['name'], label: 'name' }], () => ({ name: '' })),
  'minecraft:set_lore': fn('set_lore', [
    { kind: 'texts', path: ['lore'], label: 'lore', required: true },
    { kind: 'bool', path: ['replace'], label: 'replaceLore' },
  ], () => ({ lore: [''] })),
  'minecraft:set_components': fn('set_nbt', [{ kind: 'plain', placeholder: '{Damage:5}', path: ['tag'], label: 'nbtTag', required: true }], () => ({ tag: '{}' })),
  'minecraft:set_item': null,
  'minecraft:set_custom_model_data': null,
};

const LEGACY_CONDITIONS: Record<string, ModifierSpec | null> = {
  'minecraft:random_chance': cond('random_chance', [{ kind: 'number', min: 0, max: 1, step: 0.05, path: ['chance'], label: 'chance', required: true }], () => ({ chance: 0.5 })),
  'minecraft:random_chance_with_enchanted_bonus': cond('random_chance_with_looting', [
    { kind: 'number', min: 0, max: 1, step: 0.01, path: ['chance'], label: 'chance', required: true },
    { kind: 'number', min: 0, step: 0.01, path: ['looting_multiplier'], label: 'lootingMultiplier', required: true },
  ], () => ({ chance: 0.025, looting_multiplier: 0.01 })),
  'minecraft:match_tool': cond('match_tool', [
    { kind: 'ids', pick: 'item', path: ['predicate', 'items'], label: 'toolItems' },
    { kind: 'id', ...ENCHANTMENT, path: ['predicate', 'enchantments', 0, 'enchantment'], label: 'toolEnchantment' },
    { kind: 'number', integer: true, min: 1, path: ['predicate', 'enchantments', 0, 'levels', 'min'], label: 'minLevel' },
  ], () => ({ predicate: {} })),
  'minecraft:location_check': cond('location_check', [
    { kind: 'id', pick: 'other', registry: 'minecraft:worldgen/biome', path: ['predicate', 'biome'], label: 'biome' },
    { kind: 'id', pick: 'other', registry: 'minecraft:dimension', path: ['predicate', 'dimension'], label: 'dimension' },
  ], () => ({ predicate: {} })),
  'neoforge:can_item_perform_ability': null,
};

/** Forge 1.20's "can the tool do this" condition. */
const FORGE_TOOL_ACTION: ModifierSpec = {
  id: 'forge:can_tool_perform_action',
  kind: 'condition',
  fields: [{ kind: 'select', options: ['shears_dig', 'axe_dig', 'pickaxe_dig', 'shovel_dig', 'hoe_dig', 'sword_dig', 'shears_harvest', 'axe_strip', 'till'], path: ['action'], label: 'ability', required: true }],
  init: () => ({ action: 'shears_dig' }),
};

const swapped = (list: ModifierSpec[], legacy: Record<string, ModifierSpec | null>) =>
  list.flatMap((spec) => (spec.id in legacy ? (legacy[spec.id] ? [legacy[spec.id]!] : []) : [spec]));
const LEGACY_FUNCTION_LIST = swapped(FUNCTIONS, LEGACY_FUNCTIONS);
const LEGACY_CONDITION_LIST = swapped(CONDITIONS, LEGACY_CONDITIONS);

/** The loot functions or conditions of the target game. */
export function specsOf(kind: ModifierKind): ModifierSpec[] {
  if (!isLegacy()) return kind === 'function' ? FUNCTIONS : CONDITIONS;
  if (kind === 'function') return LEGACY_FUNCTION_LIST;
  return getTarget().loader === 'forge' ? [...LEGACY_CONDITION_LIST.slice(0, -1), FORGE_TOOL_ACTION, ...LEGACY_CONDITION_LIST.slice(-1)] : LEGACY_CONDITION_LIST;
}

/** The key that names the type: `function` or `condition`. */
export const typeKey = (kind: ModifierKind) => kind;

export function specOf(kind: ModifierKind, node: Json): ModifierSpec | null {
  const id = typeOf(node, typeKey(kind));
  return specsOf(kind).find((s) => s.id === id) ?? null;
}

/** A new function or condition of a type, with what it needs to be valid. */
export function create(spec: ModifierSpec): Json {
  return { [typeKey(spec.kind)]: spec.id, ...(spec.init?.() ?? {}) };
}

/** The short name, minecraft:set_count → set_count, as the label keys use it. */
export const shortName = (id: string) => id.replace(/^minecraft:/, '');

// ------------------------------------------------------------ paths

export function getAt(node: Json, path: (string | number)[]): Json {
  let at = node;
  for (const key of path) {
    if (at === null || typeof at !== 'object') return undefined;
    at = at[key];
  }
  return at;
}

/**
 * Writes a value at a path, creating objects (or arrays for number keys) on the way. `undefined`
 * removes it, and parents left empty by that go too.
 */
export function setAt(node: Json, path: (string | number)[], value: Json): void {
  if (value === undefined) {
    removeAt(node, path);
    return;
  }
  let at = node;
  for (let i = 0; i < path.length - 1; i++) {
    const key = path[i];
    if (at[key] === null || typeof at[key] !== 'object') at[key] = typeof path[i + 1] === 'number' ? [] : {};
    at = at[key];
  }
  at[path[path.length - 1]] = value;
}

function removeAt(node: Json, path: (string | number)[]): void {
  const parents: Json[] = [node];
  let at = node;
  for (let i = 0; i < path.length - 1; i++) {
    at = at?.[path[i]];
    if (at === null || typeof at !== 'object') return;
    parents.push(at);
  }
  const last = path[path.length - 1];
  if (Array.isArray(at) && typeof last === 'number') at.splice(last, 1);
  else delete at[last];
  // Empty parents only mean something to the game where the form made them, never the node itself.
  for (let i = parents.length - 1; i > 0; i--) {
    const parent = parents[i];
    const empty = Array.isArray(parent) ? parent.length === 0 : Object.keys(parent).length === 0;
    if (!empty) break;
    const holder = parents[i - 1];
    const key = path[i - 1];
    if (Array.isArray(holder) && typeof key === 'number') holder.splice(key, 1);
    else delete holder[key];
  }
}

// ------------------------------------------------------------ values

/** A holder set as a list: `'a'`, `'#t'` or `['a', 'b']` → strings. */
export const idsOf = (value: Json): string[] => (typeof value === 'string' ? [value] : Array.isArray(value) ? value.filter((v) => typeof v === 'string') : []);

/** Back to a holder set: one string for one id or tag, a list for several, nothing for none. */
export function idsValue(ids: string[]): Json {
  const set = ids.map((id) => id.trim()).filter(Boolean);
  if (set.length === 0) return undefined;
  return set.length === 1 ? set[0] : set;
}

/** Whether a text component is simple enough for the text field: a string, or text with colour/italic/bold. */
export function simpleText(value: Json): boolean {
  if (value === undefined || typeof value === 'string') return true;
  if (typeof value !== 'object' || Array.isArray(value) || typeof value.text !== 'string') return false;
  return Object.keys(value).every((k) => ['text', 'color', 'italic', 'bold'].includes(k));
}

export interface PlainText {
  text: string;
  color: string;
  italic: boolean | null;
  bold: boolean;
}

export function readText(value: Json): PlainText {
  if (typeof value === 'string' || value === undefined) return { text: value ?? '', color: '', italic: null, bold: false };
  return { text: value.text ?? '', color: value.color ?? '', italic: typeof value.italic === 'boolean' ? value.italic : null, bold: value.bold === true };
}

/** Plain text stays a string; with any style it becomes a component object. */
export function writeText(text: PlainText): Json {
  if (!text.color && text.italic === null && !text.bold) return text.text;
  const out: Json = { text: text.text };
  if (text.color) out.color = text.color;
  if (text.italic !== null) out.italic = text.italic;
  if (text.bold) out.bold = true;
  return out;
}

/** The named colours of text components. */
export const TEXT_COLORS = [
  'black', 'dark_blue', 'dark_green', 'dark_aqua', 'dark_red', 'dark_purple', 'gold', 'gray',
  'dark_gray', 'blue', 'green', 'aqua', 'red', 'light_purple', 'yellow', 'white',
];

/** An int range as min and max ('' = open). */
export function readRange(value: Json): { min: number | ''; max: number | '' } {
  if (typeof value === 'number') return { min: value, max: value };
  return { min: typeof value?.min === 'number' ? value.min : '', max: typeof value?.max === 'number' ? value.max : '' };
}

export function writeRange(min: number | '', max: number | ''): Json {
  if (min === '' && max === '') return undefined;
  if (min !== '' && min === max) return min;
  const out: Json = {};
  if (min !== '') out.min = min;
  if (max !== '') out.max = max;
  return out;
}

/** Block state properties as `key=value` lines. */
export const readProperties = (value: Json): string =>
  value && typeof value === 'object' ? Object.entries(value).map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`).join('\n') : '';

export function writeProperties(text: string): Json {
  const out: Json = {};
  for (const line of text.split(/\n|,/)) {
    const [key, ...rest] = line.split('=');
    if (key.trim() && rest.length) out[key.trim()] = rest.join('=').trim();
  }
  return Object.keys(out).length ? out : undefined;
}

/** A level-based value as base and per-level step, or null when it is something else. */
export function readLevelValue(value: Json): { base: number | ''; perLevel: number | '' } | null {
  if (value === undefined) return { base: '', perLevel: '' };
  if (typeof value === 'number') return { base: value, perLevel: 0 };
  if (typeOf(value) === 'minecraft:linear') return { base: value.base ?? '', perLevel: value.per_level_above_first ?? '' };
  return null;
}

export function writeLevelValue(base: number | '', perLevel: number | ''): Json {
  if (base === '' && perLevel === '') return undefined;
  if (perLevel === '' || perLevel === 0) return base === '' ? 0 : base;
  return { type: 'minecraft:linear', base: base === '' ? 0 : base, per_level_above_first: perLevel };
}

/** Required fields without a value, for a warning on the card. */
export function missingFields(spec: ModifierSpec, node: Json): FieldSpec[] {
  return spec.fields.filter((f) => f.required && (!f.when || f.when(node)) && isBlank(getAt(node, f.path)));
}

const isBlank = (value: Json) => value === undefined || value === '' || (Array.isArray(value) && value.length === 0);
