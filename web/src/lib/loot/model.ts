// The loot table form's helpers. The form edits a copy of the table's JSON in place, so every key
// it has no field for stays as it was; these helpers only read and write the parts it shows.
import { dataIdOf, dataPath } from '../target/paths';
import { isLegacy } from '../target';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Json = any;

/** `data/minecraft/loot_table/blocks/stone.json` (or `loot_tables` on 1.20) → `minecraft:blocks/stone`; null for other files. */
export function lootIdOf(path: string): string | null {
  return dataIdOf('loot_table', path);
}

/** `minecraft:blocks/stone` → `data/minecraft/loot_table/blocks/stone.json` (`loot_tables` on 1.20): the file that replaces that table. */
export function lootPathOf(id: string): string {
  return dataPath('loot_table', id);
}

export const TABLE_TYPES = [
  'minecraft:empty',
  'minecraft:chest',
  'minecraft:command',
  'minecraft:selector',
  'minecraft:fishing',
  'minecraft:entity',
  'minecraft:equipment',
  'minecraft:archaeology',
  'minecraft:vault',
  'minecraft:gift',
  'minecraft:barter',
  'minecraft:shearing',
  'minecraft:block',
  'minecraft:generic',
];

/** Table types Minecraft 1.20 does not have yet. */
const NEW_IN_1_21 = new Set(['minecraft:equipment', 'minecraft:vault', 'minecraft:shearing']);

/** The table types of the target game. */
export const tableTypes = () => (isLegacy() ? TABLE_TYPES.filter((t) => !NEW_IN_1_21.has(t)) : TABLE_TYPES);

export const ENTRY_TYPES = [
  'minecraft:item',
  'minecraft:tag',
  'minecraft:loot_table',
  'minecraft:empty',
  'minecraft:dynamic',
  'minecraft:alternatives',
  'minecraft:group',
  'minecraft:sequence',
];

/** Entry types that hold other entries in `children`. */
export const COMPOSITE = new Set(['minecraft:alternatives', 'minecraft:group', 'minecraft:sequence']);

const withPrefix = (id: unknown) => (typeof id === 'string' && !id.includes(':') ? `minecraft:${id}` : id);

/** `minecraft:item` whether written with or without the namespace. */
export const typeOf = (node: Json, key = 'type'): string => (withPrefix(node?.[key]) as string) ?? '';

// ------------------------------------------------------------ number providers

export type ProviderMode = 'constant' | 'uniform' | 'binomial' | 'raw';

/** How a number provider is shown: a number, a range, a binomial, or JSON. */
export function providerMode(value: Json): ProviderMode {
  if (value === undefined || typeof value === 'number') return 'constant';
  const type = typeOf(value);
  if (type === 'minecraft:constant' && typeof value.value === 'number') return 'constant';
  if (type === 'minecraft:uniform' && typeof value.min === 'number' && typeof value.max === 'number') return 'uniform';
  if (type === 'minecraft:binomial' && typeof value.n === 'number' && typeof value.p === 'number') return 'binomial';
  return 'raw';
}

export function constantOf(value: Json): number | '' {
  if (typeof value === 'number') return value;
  if (value && typeOf(value) === 'minecraft:constant') return value.value;
  return '';
}

/** A fresh provider of a mode, keeping the numbers that carry over. */
export function switchProvider(value: Json, mode: ProviderMode): Json {
  const current = providerMode(value);
  if (mode === current) return value;
  const base = current === 'constant' ? constantOf(value) : current === 'uniform' ? value.min : 1;
  const n = typeof base === 'number' ? base : 1;
  if (mode === 'constant') return n;
  if (mode === 'uniform') return { type: 'minecraft:uniform', min: n, max: n };
  if (mode === 'binomial') return { type: 'minecraft:binomial', n: Math.max(1, Math.round(n)), p: 0.5 };
  return value ?? n;
}

// ------------------------------------------------------------ shortcuts in functions and conditions

const findIn = (list: Json[] | undefined, key: string, id: string) => (list ?? []).findIndex((x) => typeOf(x, key) === id);

/** The count of `set_count`, if an entry has one with a plain (not `add`) count. */
export function countOf(entry: Json): Json | undefined {
  const i = findIn(entry.functions, 'function', 'minecraft:set_count');
  const fn = i >= 0 ? entry.functions[i] : undefined;
  return fn && !fn.add && !fn.conditions ? fn.count : undefined;
}

/** Sets or removes (undefined) the plain `set_count` of an entry. */
export function setCount(entry: Json, count: Json | undefined) {
  const i = findIn(entry.functions, 'function', 'minecraft:set_count');
  if (count === undefined || count === 1) {
    if (i >= 0 && !entry.functions[i].add && !entry.functions[i].conditions) entry.functions.splice(i, 1);
  } else if (i >= 0) {
    entry.functions[i].count = count;
  } else {
    // First, as vanilla writes it: functions run in order, and fortune or looting must apply to the
    // count set here rather than be overwritten by it.
    entry.functions = [{ function: 'minecraft:set_count', count }, ...(entry.functions ?? [])];
  }
  if (entry.functions?.length === 0) delete entry.functions;
}

/** Whether a set_count shortcut can be shown: none, or a plain one. */
export function countEditable(entry: Json): boolean {
  const i = findIn(entry.functions, 'function', 'minecraft:set_count');
  return i < 0 || (!entry.functions[i].add && !entry.functions[i].conditions);
}

/** The `random_chance` of a pool or entry, when it is a plain number. */
export function chanceOf(node: Json): number | '' {
  const i = findIn(node.conditions, 'condition', 'minecraft:random_chance');
  const chance = i >= 0 ? node.conditions[i].chance : undefined;
  return typeof chance === 'number' ? chance : '';
}

export function setChance(node: Json, chance: number | '') {
  const i = findIn(node.conditions, 'condition', 'minecraft:random_chance');
  if (chance === '' || chance >= 1) {
    if (i >= 0 && typeof node.conditions[i].chance === 'number') node.conditions.splice(i, 1);
  } else if (i >= 0) {
    node.conditions[i].chance = chance;
  } else {
    node.conditions = [...(node.conditions ?? []), { condition: 'minecraft:random_chance', chance }];
  }
  if (node.conditions?.length === 0) delete node.conditions;
}

export function hasCondition(node: Json, id: string): boolean {
  return findIn(node.conditions, 'condition', id) >= 0;
}

export function toggleCondition(node: Json, id: string, on: boolean) {
  const i = findIn(node.conditions, 'condition', id);
  if (on && i < 0) node.conditions = [...(node.conditions ?? []), { condition: id }];
  if (!on && i >= 0) node.conditions.splice(i, 1);
  if (node.conditions?.length === 0) delete node.conditions;
}

/** Functions and conditions besides the shortcuts above, which get a card each. */
export function others(list: Json[] | undefined, key: 'function' | 'condition'): Json[] {
  return (list ?? []).filter((x) => {
    const id = typeOf(x, key);
    if (key === 'function') return !(id === 'minecraft:set_count' && !x.add && !x.conditions);
    if (id === 'minecraft:random_chance') return typeof x.chance !== 'number';
    return id !== 'minecraft:survives_explosion';
  });
}

/** Conditions with a field of their own on entries and pools: a plain chance, survives explosion. */
export const SHORTCUT_CONDITIONS = ['minecraft:random_chance', 'minecraft:survives_explosion'];
export const conditionShortcut = (item: Json) => others([item], 'condition').length === 0;

export function newEntry(): Json {
  return { type: 'minecraft:item', name: '' };
}

export function newPool(): Json {
  return { rolls: 1, bonus_rolls: 0, entries: [newEntry()] };
}

/** The table as a data pack file holds it. */
export function formatTable(table: Json): string {
  return `${JSON.stringify(table, null, 2)}\n`;
}

/** Entries that need an id and have none, for a warning before applying. */
export function missingNames(table: Json): number {
  let missing = 0;
  const visit = (entries: Json[] | undefined) => {
    for (const entry of entries ?? []) {
      const type = typeOf(entry);
      if ((type === 'minecraft:item' || type === 'minecraft:tag' || type === 'minecraft:loot_table') && !entry.name && !entry.value) missing++;
      if (COMPOSITE.has(type)) visit(entry.children);
    }
  };
  for (const pool of table.pools ?? []) visit(pool.entries);
  return missing;
}
