// Enchantments (data-driven since 1.21: `data/<ns>/enchantment/<name>.json`) and damage types
// (`data/<ns>/damage_type/<name>.json`) as forms. Effects the form does not know are kept.

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {});
const num = (v: unknown, fallback = '') => (typeof v === 'number' ? String(v) : fallback);
const n = (v: string | number) => Number(String(v).replace(',', '.'));
const json = (j: unknown) => `${JSON.stringify(j, null, 2)}\n`;

export const SLOTS = ['mainhand', 'offhand', 'hand', 'head', 'chest', 'legs', 'feet', 'armor', 'body', 'any'] as const;

/** Item tags enchantments go on, as Minecraft names them. */
export const ITEM_TAGS = [
  '#minecraft:enchantable/weapon',
  '#minecraft:enchantable/sword',
  '#minecraft:enchantable/mining',
  '#minecraft:enchantable/bow',
  '#minecraft:enchantable/armor',
  '#minecraft:enchantable/head_armor',
  '#minecraft:enchantable/foot_armor',
  '#minecraft:enchantable/durability',
];

/** Where the enchantment can show up: enchantment tags Minecraft reads. */
export const FOUND_IN = ['in_enchanting_table', 'tradeable', 'on_random_loot'] as const;
export type FoundIn = (typeof FOUND_IN)[number];

/** Effects the form offers, each a number that grows per level. */
export const EFFECTS = ['damage', 'protection', 'ignite', 'mining', 'speed'] as const;
export type EffectKey = (typeof EFFECTS)[number];

export interface EnchEffect {
  key: EffectKey;
  base: string;
  perLevel: string;
}

export interface Enchantment {
  id: string;
  description: string;
  supported: string;
  primary: string;
  maxLevel: string;
  weight: string;
  minBase: string;
  minPer: string;
  maxBase: string;
  maxPer: string;
  anvilCost: string;
  slots: string[];
  exclusive: string;
  effects: EnchEffect[];
  found: Record<FoundIn, boolean>;
}

export const newEnchantment = (): Enchantment => ({
  id: 'kubejs:',
  description: '',
  supported: '#minecraft:enchantable/weapon',
  primary: '',
  maxLevel: '3',
  weight: '5',
  minBase: '5',
  minPer: '8',
  maxBase: '25',
  maxPer: '8',
  anvilCost: '2',
  slots: ['mainhand'],
  exclusive: '',
  effects: [{ key: 'damage', base: '1', perLevel: '0.5' }],
  found: { in_enchanting_table: true, tradeable: true, on_random_loot: true },
});

export const DEFAULT_EFFECT: Record<EffectKey, [string, string]> = {
  damage: ['1', '0.5'],
  protection: ['1', '1'],
  ignite: ['4', '4'],
  mining: ['2', '2'],
  speed: ['0.1', '0.1'],
};

const pathOf = (folder: string) => (id: string) => {
  const [ns, name] = id.includes(':') ? id.split(':', 2) : ['kubejs', id];
  return `data/${ns}/${folder}/${name}.json`;
};
export const enchantmentPath = pathOf('enchantment');
export const damageTypePath = pathOf('damage_type');
export const foundInPath = (tag: FoundIn) => `data/minecraft/tags/enchantment/${tag}.json`;

export function enchantmentIdOf(path: string): string | null {
  const m = path.match(/^data\/([^/]+)\/enchantment\/(.+)\.json$/);
  return m ? `${m[1]}:${m[2]}` : null;
}
export function damageTypeIdOf(path: string): string | null {
  const m = path.match(/^data\/([^/]+)\/damage_type\/(.+)\.json$/);
  return m ? `${m[1]}:${m[2]}` : null;
}

const validId = (id: string) => /^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(id);

const linear = (base: string, per: string) => ({ type: 'minecraft:linear', base: n(base) || 0, per_level_above_first: n(per) || 0 });

function effectJson(e: EnchEffect, id: string): [string, Json] {
  const value = linear(e.base, e.perLevel);
  switch (e.key) {
    case 'damage':
      return ['minecraft:damage', { effect: { type: 'minecraft:add', value } }];
    case 'protection':
      return ['minecraft:damage_protection', { effect: { type: 'minecraft:add', value } }];
    case 'ignite':
      return ['minecraft:post_attack', { affected: 'victim', enchanted: 'attacker', effect: { type: 'minecraft:ignite', duration: value } }];
    case 'mining':
      return ['minecraft:attributes', { id: `${id}.mining`, attribute: 'minecraft:player.mining_efficiency', amount: value, operation: 'add_value' }];
    case 'speed':
      return ['minecraft:attributes', { id: `${id}.speed`, attribute: 'minecraft:generic.movement_speed', amount: value, operation: 'add_multiplied_base' }];
  }
}

/** The form's effect for one entry of an effect list, or null if it is something else. */
function effectFrom(component: string, entry: Json): EnchEffect | null {
  const read = (v: unknown): [string, string] | null => {
    const l = obj(v);
    return l.type === 'minecraft:linear' && typeof l.base === 'number' ? [String(l.base), num(l.per_level_above_first, '0')] : null;
  };
  const e = obj(entry.effect);
  if ((component === 'minecraft:damage' || component === 'minecraft:damage_protection') && Object.keys(entry).length === 1 && e.type === 'minecraft:add') {
    const v = read(e.value);
    return v ? { key: component === 'minecraft:damage' ? 'damage' : 'protection', base: v[0], perLevel: v[1] } : null;
  }
  if (component === 'minecraft:post_attack' && entry.affected === 'victim' && entry.enchanted === 'attacker' && Object.keys(entry).length === 3 && e.type === 'minecraft:ignite') {
    const v = read(e.duration);
    return v ? { key: 'ignite', base: v[0], perLevel: v[1] } : null;
  }
  if (component === 'minecraft:attributes') {
    const v = read(entry.amount);
    if (!v) return null;
    if (entry.attribute === 'minecraft:player.mining_efficiency' && entry.operation === 'add_value') return { key: 'mining', base: v[0], perLevel: v[1] };
    if (entry.attribute === 'minecraft:generic.movement_speed' && entry.operation === 'add_multiplied_base') return { key: 'speed', base: v[0], perLevel: v[1] };
  }
  return null;
}

export interface EnchantmentRead {
  enchantment: Enchantment;
  /** Effect entries the form cannot show, per effect component. */
  keptEffects: Record<string, Json[]>;
  keepDescription: boolean;
}

export function readEnchantment(id: string, before: Json | null, tags: Record<FoundIn, string[]>): EnchantmentRead {
  const e = { ...newEnchantment(), id, effects: [] as EnchEffect[] };
  const kept: Record<string, Json[]> = {};
  const b = before ?? {};
  const desc = b.description;
  e.description = typeof desc === 'string' ? desc : typeof obj(desc).text === 'string' ? (obj(desc).text as string) : '';
  e.supported = typeof b.supported_items === 'string' ? b.supported_items : Array.isArray(b.supported_items) ? (b.supported_items as string[]).join(', ') : e.supported;
  e.primary = typeof b.primary_items === 'string' ? b.primary_items : '';
  e.maxLevel = num(b.max_level, e.maxLevel);
  e.weight = num(b.weight, e.weight);
  e.minBase = num(obj(b.min_cost).base, e.minBase);
  e.minPer = num(obj(b.min_cost).per_level_above_first, e.minPer);
  e.maxBase = num(obj(b.max_cost).base, e.maxBase);
  e.maxPer = num(obj(b.max_cost).per_level_above_first, e.maxPer);
  e.anvilCost = num(b.anvil_cost, e.anvilCost);
  e.slots = Array.isArray(b.slots) ? b.slots.filter((s): s is string => typeof s === 'string') : e.slots;
  e.exclusive = typeof b.exclusive_set === 'string' ? b.exclusive_set : '';
  for (const [component, list] of Object.entries(obj(b.effects))) {
    for (const entry of Array.isArray(list) ? list.map(obj) : []) {
      const effect = effectFrom(component, entry);
      if (effect) e.effects.push(effect);
      else (kept[component] ??= []).push(entry);
    }
  }
  for (const tag of FOUND_IN) e.found[tag] = (tags[tag] ?? []).includes(id);
  return { enchantment: e, keptEffects: kept, keepDescription: desc !== undefined && typeof desc !== 'string' && typeof obj(desc).text !== 'string' };
}

export function enchantmentMissing(e: Enchantment, keepDescription = false): string[] {
  const missing: string[] = [];
  if (!validId(e.id)) missing.push('id');
  if (!e.supported.trim()) missing.push('supported');
  if (!keepDescription && !e.description.trim()) missing.push('description');
  return missing;
}

/** Item list: a #tag, one id, or several ids. */
const items = (text: string): string | string[] => {
  const list = text
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return list.length === 1 ? list[0] : list;
};

export function writeEnchantment(read: { enchantment: Enchantment; keptEffects: Record<string, Json[]>; keepDescription: boolean }, before: Json | null): string {
  const e = read.enchantment;
  const out: Json = { ...(before ?? {}) };
  if (!read.keepDescription) out.description = e.description;
  out.supported_items = items(e.supported);
  if (e.primary.trim()) out.primary_items = items(e.primary);
  else delete out.primary_items;
  out.weight = Math.max(1, Math.min(1024, Math.round(n(e.weight)) || 1));
  out.max_level = Math.max(1, Math.min(255, Math.round(n(e.maxLevel)) || 1));
  out.min_cost = { base: Math.round(n(e.minBase)) || 0, per_level_above_first: Math.round(n(e.minPer)) || 0 };
  out.max_cost = { base: Math.round(n(e.maxBase)) || 0, per_level_above_first: Math.round(n(e.maxPer)) || 0 };
  out.anvil_cost = Math.max(0, Math.round(n(e.anvilCost)) || 0);
  out.slots = e.slots.length ? e.slots : ['any'];
  if (e.exclusive.trim()) out.exclusive_set = e.exclusive.trim();
  else delete out.exclusive_set;
  const effects: Record<string, Json[]> = {};
  for (const [component, list] of Object.entries(read.keptEffects)) effects[component] = [...list];
  for (const effect of e.effects) {
    const [component, entry] = effectJson(effect, e.id);
    (effects[component] ??= []).push(entry);
  }
  if (Object.keys(effects).length) out.effects = effects;
  else delete out.effects;
  return json(out);
}

/** An enchantment tag file with the id added or removed; null if nothing changes. */
export function writeFoundIn(before: Json | null, id: string, on: boolean): string | null {
  const values = Array.isArray(before?.values) ? [...(before!.values as unknown[])] : [];
  const has = values.some((v) => v === id || obj(v).id === id);
  if (has === on) return null;
  const next = on ? [...values, id] : values.filter((v) => v !== id && obj(v).id !== id);
  return json({ ...(before ?? {}), replace: before?.replace ?? false, values: next });
}

// ------------------------------------------------------------ damage types

export const SCALING = ['never', 'when_caused_by_living_non_player', 'always'] as const;
export const DAMAGE_EFFECTS = ['hurt', 'thorns', 'drowning', 'burning', 'poking', 'freezing'] as const;
export const DEATH_MESSAGES = ['default', 'fall_variants', 'intentional_game_design'] as const;

export interface DamageType {
  id: string;
  messageId: string;
  exhaustion: string;
  scaling: (typeof SCALING)[number];
  effects: (typeof DAMAGE_EFFECTS)[number];
  deathMessage: (typeof DEATH_MESSAGES)[number];
}

export const newDamageType = (): DamageType => ({ id: 'kubejs:', messageId: '', exhaustion: '0.1', scaling: 'when_caused_by_living_non_player', effects: 'hurt', deathMessage: 'default' });

export function readDamageType(id: string, b: Json | null): DamageType {
  const d = { ...newDamageType(), id };
  if (!b) return d;
  d.messageId = typeof b.message_id === 'string' ? b.message_id : '';
  d.exhaustion = num(b.exhaustion, d.exhaustion);
  if (SCALING.includes(b.scaling as DamageType['scaling'])) d.scaling = b.scaling as DamageType['scaling'];
  if (DAMAGE_EFFECTS.includes(b.effects as DamageType['effects'])) d.effects = b.effects as DamageType['effects'];
  if (DEATH_MESSAGES.includes(b.death_message_type as DamageType['deathMessage'])) d.deathMessage = b.death_message_type as DamageType['deathMessage'];
  return d;
}

export function damageTypeMissing(d: DamageType): string[] {
  const missing: string[] = [];
  if (!validId(d.id)) missing.push('id');
  if (!/^[A-Za-z0-9_.]+$/.test(d.messageId)) missing.push('messageId');
  return missing;
}

export function writeDamageType(d: DamageType, before: Json | null): string {
  const out: Json = { ...(before ?? {}), message_id: d.messageId, exhaustion: n(d.exhaustion) || 0, scaling: d.scaling };
  if (d.effects !== 'hurt') out.effects = d.effects;
  else delete out.effects;
  if (d.deathMessage !== 'default') out.death_message_type = d.deathMessage;
  else delete out.death_message_type;
  return json(out);
}
