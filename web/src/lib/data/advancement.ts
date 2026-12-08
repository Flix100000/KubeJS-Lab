// Advancements (`data/<ns>/advancement/**.json`) as a form: where it hangs in the tree, how it looks,
// what the player has to do, and the reward. Criteria the form does not know keep their JSON.
import { dataPath } from '../target/paths';
import { isLegacy } from '../target';

/** An item predicate's `items`: one id on 1.21, a list on 1.20; either reads back as the id. */
const itemsJson = (id: string) => (isLegacy() ? [id] : id);
const itemsId = (v: unknown): string | null => (typeof v === 'string' ? v : Array.isArray(v) && v.length === 1 && typeof v[0] === 'string' ? v[0] : null);

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {});

/** What the player has to do, by what it needs: an item, a mob, a block … */
export const TRIGGERS = {
  has_item: { trigger: 'minecraft:inventory_changed', value: 'item' },
  consume: { trigger: 'minecraft:consume_item', value: 'item' },
  craft: { trigger: 'minecraft:recipe_crafted', value: 'recipe' },
  kill: { trigger: 'minecraft:player_killed_entity', value: 'entity' },
  place: { trigger: 'minecraft:placed_block', value: 'block' },
  dimension: { trigger: 'minecraft:changed_dimension', value: 'dimension' },
  effect: { trigger: 'minecraft:effects_changed', value: 'effect' },
  potion: { trigger: 'minecraft:brewed_potion', value: 'potion' },
  recipe: { trigger: 'minecraft:recipe_unlocked', value: 'recipe' },
  tick: { trigger: 'minecraft:tick', value: null },
  impossible: { trigger: 'minecraft:impossible', value: null },
} as const;
export type TriggerKey = keyof typeof TRIGGERS | 'other';

export interface Criterion {
  name: string;
  trigger: TriggerKey;
  /** The item, mob, block, dimension or recipe it needs. */
  value: string;
  /** A criterion the form cannot show: kept as it is. */
  raw?: Json;
}

export const FRAMES = ['task', 'goal', 'challenge'] as const;

export interface Advancement {
  id: string;
  parent: string;
  icon: string;
  title: string;
  description: string;
  frame: (typeof FRAMES)[number];
  background: string;
  showToast: boolean;
  announce: boolean;
  hidden: boolean;
  criteria: Criterion[];
  /** One criterion is enough (instead of all). */
  anyOf: boolean;
  xp: string;
  loot: string[];
  recipes: string[];
  func: string;
}

export const newAdvancement = (): Advancement => ({
  id: 'kubejs:',
  parent: 'minecraft:story/root',
  icon: '',
  title: '',
  description: '',
  frame: 'task',
  background: '',
  showToast: true,
  announce: true,
  hidden: false,
  criteria: [{ name: 'done', trigger: 'has_item', value: '' }],
  anyOf: false,
  xp: '',
  loot: [],
  recipes: [],
  func: '',
});

export function advancementIdOf(path: string): string | null {
  const m = path.match(/^data\/([^/]+)\/advancements?\/(.+)\.json$/);
  return m ? `${m[1]}:${m[2]}` : null;
}

export function advancementPath(id: string): string {
  const [ns, name] = id.includes(':') ? id.split(':', 2) : ['kubejs', id];
  return dataPath('advancement', `${ns}:${name}`);
}

/** A text component as plain text, or null if it is more than that (translations, colours …). */
const plain = (v: unknown): string | null => (typeof v === 'string' ? v : v && typeof v === 'object' && typeof (v as Json).text === 'string' && Object.keys(v as Json).length === 1 ? ((v as Json).text as string) : null);

function criterionFrom(name: string, json: unknown): Criterion {
  const j = obj(json);
  const c = obj(j.conditions);
  const raw = { name, trigger: 'other' as TriggerKey, value: '', raw: j };
  const extra = Object.keys(c).filter((k) => k !== 'player');
  switch (j.trigger) {
    case 'minecraft:inventory_changed': {
      const items = Array.isArray(c.items) ? c.items.map(obj) : [];
      if (extra.length !== 1 || items.length !== 1 || Object.keys(items[0]).length !== 1 || itemsId(items[0].items) === null) return raw;
      return { name, trigger: 'has_item', value: itemsId(items[0].items)! };
    }
    case 'minecraft:consume_item': {
      const item = obj(c.item);
      if (extra.length !== 1 || Object.keys(item).length !== 1 || itemsId(item.items) === null) return raw;
      return { name, trigger: 'consume', value: itemsId(item.items)! };
    }
    case 'minecraft:recipe_crafted':
      return extra.length === 1 && typeof c.recipe_id === 'string' ? { name, trigger: 'craft', value: c.recipe_id } : raw;
    case 'minecraft:recipe_unlocked':
      return extra.length === 1 && typeof c.recipe === 'string' ? { name, trigger: 'recipe', value: c.recipe } : raw;
    case 'minecraft:changed_dimension':
      return extra.length === 1 && typeof c.to === 'string' ? { name, trigger: 'dimension', value: c.to } : raw;
    case 'minecraft:effects_changed': {
      const effects = obj(c.effects);
      const ids = Object.keys(effects);
      return extra.length === 1 && ids.length === 1 && Object.keys(obj(effects[ids[0]])).length === 0 ? { name, trigger: 'effect', value: ids[0] } : raw;
    }
    case 'minecraft:brewed_potion':
      return extra.length === 1 && typeof c.potion === 'string' ? { name, trigger: 'potion', value: c.potion } : raw;
    case 'minecraft:player_killed_entity': {
      const list = Array.isArray(c.entity) ? c.entity.map(obj) : [];
      const p = obj(list[0]?.predicate);
      if (extra.length !== 1 || list.length !== 1 || list[0].condition !== 'minecraft:entity_properties' || Object.keys(p).length !== 1 || typeof p.type !== 'string') return raw;
      return { name, trigger: 'kill', value: p.type };
    }
    case 'minecraft:placed_block': {
      const list = Array.isArray(c.location) ? c.location.map(obj) : [];
      if (extra.length !== 1 || list.length !== 1 || list[0].condition !== 'minecraft:block_state_property' || typeof list[0].block !== 'string' || Object.keys(list[0]).length !== 2) return raw;
      return { name, trigger: 'place', value: list[0].block };
    }
    case 'minecraft:tick':
      return extra.length === 0 ? { name, trigger: 'tick', value: '' } : raw;
    case 'minecraft:impossible':
      return { name, trigger: 'impossible', value: '' };
    default:
      return raw;
  }
}

function criterionJson(c: Criterion): Json {
  const v = c.value.trim();
  switch (c.trigger) {
    case 'has_item':
      return { trigger: TRIGGERS.has_item.trigger, conditions: { items: [{ items: itemsJson(v) }] } };
    case 'consume':
      return { trigger: TRIGGERS.consume.trigger, conditions: { item: { items: itemsJson(v) } } };
    case 'craft':
      return { trigger: TRIGGERS.craft.trigger, conditions: { recipe_id: v } };
    case 'recipe':
      return { trigger: TRIGGERS.recipe.trigger, conditions: { recipe: v } };
    case 'dimension':
      return { trigger: TRIGGERS.dimension.trigger, conditions: { to: v } };
    case 'effect':
      return { trigger: TRIGGERS.effect.trigger, conditions: { effects: { [v]: {} } } };
    case 'potion':
      return { trigger: TRIGGERS.potion.trigger, conditions: { potion: v } };
    case 'kill':
      return { trigger: TRIGGERS.kill.trigger, conditions: { entity: [{ condition: 'minecraft:entity_properties', entity: 'this', predicate: { type: v } }] } };
    case 'place':
      return { trigger: TRIGGERS.place.trigger, conditions: { location: [{ condition: 'minecraft:block_state_property', block: v }] } };
    case 'tick':
      return { trigger: TRIGGERS.tick.trigger };
    case 'impossible':
      return { trigger: TRIGGERS.impossible.trigger };
    default:
      return c.raw ?? {};
  }
}

export interface AdvancementRead {
  advancement: Advancement;
  /** Title or description that are more than plain text: kept as they are. */
  keepTitle: boolean;
  keepDescription: boolean;
}

export function readAdvancement(id: string, json: Json | null): AdvancementRead {
  const a = { ...newAdvancement(), id, parent: '' };
  if (!json) return { advancement: { ...a, parent: newAdvancement().parent }, keepTitle: false, keepDescription: false };
  a.parent = typeof json.parent === 'string' ? json.parent : '';
  const d = obj(json.display);
  a.icon = typeof obj(d.icon).id === 'string' ? (obj(d.icon).id as string) : typeof obj(d.icon).item === 'string' ? (obj(d.icon).item as string) : '';
  const title = plain(d.title);
  const description = plain(d.description);
  a.title = title ?? '';
  a.description = description ?? '';
  a.frame = FRAMES.includes(d.frame as Advancement['frame']) ? (d.frame as Advancement['frame']) : 'task';
  a.background = typeof d.background === 'string' ? d.background : '';
  a.showToast = d.show_toast !== false;
  a.announce = d.announce_to_chat !== false;
  a.hidden = d.hidden === true;
  const criteria = obj(json.criteria);
  a.criteria = Object.entries(criteria).map(([name, c]) => criterionFrom(name, c));
  const req = json.requirements;
  a.anyOf = Array.isArray(req) && req.length === 1 && Array.isArray(req[0]) && req[0].length > 1;
  const r = obj(json.rewards);
  a.xp = typeof r.experience === 'number' ? String(r.experience) : '';
  a.loot = Array.isArray(r.loot) ? r.loot.filter((x): x is string => typeof x === 'string') : [];
  a.recipes = Array.isArray(r.recipes) ? r.recipes.filter((x): x is string => typeof x === 'string') : [];
  a.func = typeof r.function === 'string' ? r.function : '';
  return { advancement: a, keepTitle: d.title !== undefined && title === null, keepDescription: d.description !== undefined && description === null };
}

export function advancementMissing(a: Advancement): string[] {
  const missing: string[] = [];
  if (!/^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(a.id)) missing.push('id');
  if (a.criteria.length === 0 || a.criteria.some((c) => !c.name.trim() || (c.trigger !== 'other' && TRIGGERS[c.trigger].value !== null && !c.value.trim()))) missing.push('criteria');
  return missing;
}

/** The advancement as JSON text, merged into what the file held. */
export function writeAdvancement(a: Advancement, before: Json | null, keep: { title: boolean; description: boolean }): string {
  const old = before ?? {};
  const oldDisplay = obj(old.display);
  const out: Json = { ...old };
  delete out.parent;
  if (a.parent.trim()) out.parent = a.parent.trim();
  const showDisplay = a.icon.trim() || a.title.trim() || keep.title;
  if (showDisplay) {
    const display: Json = {
      ...oldDisplay,
      // `{"item": …}` on 1.20, `{"id": …}` on 1.21.
      icon: { ...obj(oldDisplay.icon), [isLegacy() ? 'item' : 'id']: a.icon.trim() || 'minecraft:book' },
      title: keep.title ? oldDisplay.title : a.title,
      description: keep.description ? oldDisplay.description : a.description,
      frame: a.frame,
      show_toast: a.showToast,
      announce_to_chat: a.announce,
      hidden: a.hidden,
    };
    delete (display.icon as Json)[isLegacy() ? 'id' : 'item'];
    delete display.background;
    if (!a.parent.trim() && a.background.trim()) display.background = a.background.trim();
    out.display = display;
  } else delete out.display;
  out.criteria = Object.fromEntries(a.criteria.map((c) => [c.name.trim(), criterionJson(c)]));
  if (a.anyOf && a.criteria.length > 1) out.requirements = [a.criteria.map((c) => c.name.trim())];
  else delete out.requirements;
  const rewards: Json = { ...obj(old.rewards) };
  for (const k of ['experience', 'loot', 'recipes', 'function']) delete rewards[k];
  const xp = Number(String(a.xp).replace(',', '.'));
  if (String(a.xp).trim() && xp > 0) rewards.experience = Math.round(xp);
  if (a.loot.some((x) => x.trim())) rewards.loot = a.loot.map((x) => x.trim()).filter(Boolean);
  if (a.recipes.some((x) => x.trim())) rewards.recipes = a.recipes.map((x) => x.trim()).filter(Boolean);
  if (a.func.trim()) rewards.function = a.func.trim();
  if (Object.keys(rewards).length) out.rewards = rewards;
  else delete out.rewards;
  return `${JSON.stringify(out, null, 2)}\n`;
}
