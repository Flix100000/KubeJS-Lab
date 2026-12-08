// "Extra loot": items added to existing loot tables (chests, mobs, blocks) without replacing them,
// through a NeoForge global loot modifier.
//
//   data/<ns>/loot_table/loot_modifiers/<name>.json            the extra items, each with a chance
//   data/<ns>/loot_modifiers/<name>.json                       adds that table to the target tables
//   data/neoforge/loot_modifiers/global_loot_modifiers.json    turns the modifier on

import { dataPath } from '../target/paths';

type Json = Record<string, unknown>;

export interface LootAdd {
  item: string;
  min: number;
  max: number;
  /** 0–1; 1 = always. */
  chance: number;
}

export interface LootMod {
  id: string;
  /** Loot table ids, e.g. minecraft:chests/simple_dungeon. */
  targets: string[];
  adds: LootAdd[];
}

export const GLOBAL_LIST_PATH = 'data/neoforge/loot_modifiers/global_loot_modifiers.json';

/** Tables people add to most; any other can be picked. */
export const COMMON_TABLES = [
  'minecraft:chests/simple_dungeon',
  'minecraft:chests/abandoned_mineshaft',
  'minecraft:chests/desert_pyramid',
  'minecraft:chests/jungle_temple',
  'minecraft:chests/stronghold_corridor',
  'minecraft:chests/village/village_weaponsmith',
  'minecraft:chests/nether_bridge',
  'minecraft:chests/bastion_treasure',
  'minecraft:chests/end_city_treasure',
  'minecraft:chests/ancient_city',
  'minecraft:entities/zombie',
  'minecraft:entities/creeper',
];

const split = (id: string) => (id.includes(':') ? id.split(':', 2) : ['kubejs', id]);
export const modifierPath = (id: string) => `data/${split(id)[0]}/loot_modifiers/${split(id)[1]}.json`;
export const extraTablePath = (id: string) => dataPath('loot_table', extraTableId(id));
const extraTableId = (id: string) => `${split(id)[0]}:loot_modifiers/${split(id)[1]}`;

export function lootModIdOf(path: string): string | null {
  const m = path.match(/^data\/([^/]+)\/loot_modifiers\/(.+)\.json$/);
  if (!m || (m[1] === 'neoforge' && m[2] === 'global_loot_modifiers')) return null;
  return `${m[1]}:${m[2]}`;
}

export const validLootModId = (id: string) => /^[a-z0-9_.-]+:[a-z0-9_.-]+$/.test(id);
export const newLootAdd = (): LootAdd => ({ item: '', min: 1, max: 1, chance: 0.25 });
export const newLootMod = (): LootMod => ({ id: 'kubejs:', targets: [''], adds: [newLootAdd()] });

const parse = (text: string | null): Json | null => {
  if (!text?.trim()) return null;
  try {
    const v = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
};
const obj = (v: unknown): Json => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** The table ids of `neoforge:loot_table_id` conditions, also inside an `any_of`. */
function targetsOf(conditions: unknown): string[] {
  const out: string[] = [];
  for (const c of arr(conditions).map(obj)) {
    if (c.condition === 'neoforge:loot_table_id' && typeof c.loot_table_id === 'string') out.push(c.loot_table_id);
    if (c.condition === 'minecraft:any_of') out.push(...targetsOf(c.terms));
  }
  return out;
}

export function readLootMod(id: string, modifier: string | null, table: string | null): LootMod {
  const mod = { ...newLootMod(), id };
  const targets = targetsOf(parse(modifier)?.conditions);
  if (targets.length) mod.targets = targets;
  const adds: LootAdd[] = [];
  for (const pool of arr(parse(table)?.pools).map(obj)) {
    const entry = obj(arr(pool.entries)[0]);
    if (typeof entry.name !== 'string') continue;
    const add = { ...newLootAdd(), item: entry.name, chance: 1 };
    for (const f of arr(entry.functions).map(obj)) {
      if (f.function !== 'minecraft:set_count') continue;
      const count = f.count;
      if (typeof count === 'number') add.min = add.max = count;
      else if (obj(count).type === 'minecraft:uniform') {
        add.min = Number(obj(count).min) || 1;
        add.max = Number(obj(count).max) || add.min;
      }
    }
    for (const c of arr(pool.conditions).map(obj)) if (c.condition === 'minecraft:random_chance' && typeof c.chance === 'number') add.chance = c.chance;
    adds.push(add);
  }
  if (adds.length) mod.adds = adds;
  return mod;
}

export function lootModMissing(mod: LootMod): boolean {
  return !validLootModId(mod.id) || !mod.targets.some((t) => t.trim()) || !mod.adds.some((a) => a.item.trim());
}

const text = (j: unknown) => `${JSON.stringify(j, null, 2)}\n`;
const n = (v: number | string, fallback: number) => (Number.isFinite(Number(v)) ? Number(v) : fallback);

/** The three files; `before` holds the current texts (null = no file yet). */
export function writeLootMod(mod: LootMod, before: { modifier: string | null; table: string | null; list: string | null }): { path: string; content: string }[] {
  const targets = [...new Set(mod.targets.map((t) => t.trim()).filter(Boolean))];
  const conditionOf = (t: string) => ({ condition: 'neoforge:loot_table_id', loot_table_id: t });
  const conditions = targets.length === 1 ? [conditionOf(targets[0])] : [{ condition: 'minecraft:any_of', terms: targets.map(conditionOf) }];
  const modifier = { ...(parse(before.modifier) ?? {}), type: 'neoforge:add_table', conditions, table: extraTableId(mod.id) };

  // One pool per item, so each has its own chance.
  const pools = mod.adds
    .filter((a) => a.item.trim())
    .map((a) => {
      const min = Math.max(1, Math.round(n(a.min, 1)));
      const max = Math.max(min, Math.round(n(a.max, min)));
      const chance = Math.max(0, Math.min(1, n(a.chance, 1)));
      return {
        rolls: 1,
        entries: [
          {
            type: 'minecraft:item',
            name: a.item.trim(),
            ...(max > 1 ? { functions: [{ function: 'minecraft:set_count', count: min === max ? min : { type: 'minecraft:uniform', min, max } }] } : {}),
          },
        ],
        ...(chance < 1 ? { conditions: [{ condition: 'minecraft:random_chance', chance }] } : {}),
      };
    });
  const table = { ...(parse(before.table) ?? {}), type: 'minecraft:generic', pools };

  // The list is shared: only this modifier's entry is added, `replace` stays off.
  const list = parse(before.list) ?? { replace: false, entries: [] };
  const entries = arr(list.entries).filter((e) => e !== mod.id);
  entries.push(mod.id);

  return [
    { path: modifierPath(mod.id), content: text(modifier) },
    { path: extraTablePath(mod.id), content: text(table) },
    { path: GLOBAL_LIST_PATH, content: text({ ...list, entries }) },
  ];
}
