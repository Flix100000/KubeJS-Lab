// Which form a wiki page leads to: the same tasks the start page tiles start, so a reader can go
// from "what is this" straight to "make one".

import { TRIGGERS, triggerAvailable, type TriggerId } from '../forms/rules';
import { isTaskAvailable } from '../nav/tasks';
import { canonicalEvent } from '../target/events';

export interface WikiTask {
  /** A start page task, optionally with what to preset: `rule:blockBroken`, `recipe:minecraft:smelting`. */
  task: string;
  /** Which button text: a rule, a form for the event, a recipe, a new object. */
  label: 'rule' | 'form' | 'recipe' | 'object' | 'example';
}

/**
 * Events that are code by nature (drawing every frame, low-level hooks): no form, but the "event"
 * task puts an explained example into a script of the right side.
 */
export const EXAMPLE_EVENTS = [
  'ClientEvents.paintScreen',
  'ClientEvents.painterUpdated',
  'ClientEvents.loggedIn',
  'ClientEvents.loggedOut',
  'ClientEvents.tick',
  'ClientEvents.atlasSpriteRegistry',
  'ItemEvents.modelProperties',
  'StartupEvents.recipeSchemaRegistry',
  'ServerEvents.specialRecipeSerializers',
  'ServerEvents.afterRecipes',
  'JEIEvents.hideCustom',
  'StartupEvents.init',
  'StartupEvents.postInit',
  'ClientEvents.init',
  'ServerEvents.highPriorityData',
  'ServerEvents.lowPriorityData',
  'ClientEvents.highPriorityAssets',
];

/** Events with a form of their own (not a rule), by their KubeJS 6 name. */
export const EVENT_FORMS: Record<string, string> = {
  ...Object.fromEntries(EXAMPLE_EVENTS.map((id) => [id, `event:${id}`])),
  'ClientEvents.lang': 'lang',
  'ServerEvents.recipes': 'recipe',
  'ServerEvents.tags': 'tag',
  'ServerEvents.compostableRecipes': 'compost',
  'ItemEvents.tooltip': 'tooltip',
  'ItemEvents.modification': 'modifyItem',
  'BlockEvents.modification': 'modifyItem',
  'ItemEvents.toolTierRegistry': 'tier',
  'ItemEvents.armorTierRegistry': 'armorTier',
  'StartupEvents.registry': 'item',
  'StartupEvents.modifyCreativeTab': 'creative',
  'ServerEvents.blockLootTables': 'blockDrops',
  'ServerEvents.entityLootTables': 'entityDrops',
  'ServerEvents.chestLootTables': 'lootScript',
  'ServerEvents.fishingLootTables': 'lootScript',
  'ServerEvents.giftLootTables': 'lootScript',
  'ServerEvents.genericLootTables': 'lootScript',
  'EntityEvents.checkSpawn': 'spawn',
  'EntityEvents.spawned': 'spawn',
  'WorldgenEvents.add': 'biome',
  'WorldgenEvents.remove': 'biome',
  'JEIEvents.hideItems': 'viewer',
  'JEIEvents.hideFluids': 'viewer',
  'JEIEvents.addItems': 'viewer',
  'JEIEvents.addFluids': 'viewer',
  'JEIEvents.information': 'viewer',
  'JEIEvents.removeCategories': 'viewer',
  'JEIEvents.removeRecipes': 'viewer',
  'JEIEvents.subtypes': 'viewer',
  'REIEvents.hide': 'viewer',
  'REIEvents.add': 'viewer',
  'REIEvents.information': 'viewer',
  'REIEvents.removeCategories': 'viewer',
  'REIEvents.groupEntries': 'viewer',
  'REIEvents.removeRecipes': 'viewer',
};

/** The form for an event: its own form, or a rule with the event as trigger. */
export function eventTask(eventId: string): WikiTask | null {
  // Rules name events by their shared name (`EntityEvents.beforeHurt` for `EntityEvents.hurt`).
  const id = canonicalEvent(eventId);
  const form = EVENT_FORMS[eventId] ?? EVENT_FORMS[id];
  if (form) return isTaskAvailable(form) ? { task: form, label: form.startsWith('event:') ? 'example' : 'form' } : null;
  // A trigger without a fixed filter first: "player died" is a narrower use of the death event.
  const triggers = Object.entries(TRIGGERS).filter(([key, trigger]) => trigger.event === id && triggerAvailable(key as TriggerId));
  const best = triggers.find(([, trigger]) => !trigger.fixed) ?? triggers[0];
  return best ? { task: `rule:${best[0]}`, label: 'rule' } : null;
}

export function recipeTask(typeId: string): WikiTask {
  return { task: `recipe:${typeId}`, label: 'recipe' };
}

/** New objects exist for items and blocks. */
export function registryTask(registry: string): WikiTask | null {
  if (registry === 'minecraft:item') return { task: 'item', label: 'object' };
  if (registry === 'minecraft:block') return { task: 'block', label: 'object' };
  return null;
}
