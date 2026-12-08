// Which form a wiki page leads to: the same tasks the start page tiles start, so a reader can go
// from "what is this" straight to "make one".

import { TRIGGERS, triggerAvailable, type TriggerId } from '../forms/rules';
import { isTaskAvailable } from '../nav/tasks';
import { canonicalEvent } from '../target/events';

export interface WikiTask {
  /** A start page task, optionally with what to preset: `rule:blockBroken`, `recipe:minecraft:smelting`. */
  task: string;
  /** Which button text: a rule, a form for the event, a recipe, a new object. */
  label: 'rule' | 'form' | 'recipe' | 'object';
}

/** Events with a form of their own (not a rule). */
const EVENT_FORMS: Record<string, string> = {
  'ServerEvents.recipes': 'recipe',
  'ServerEvents.tags': 'tag',
  'ServerEvents.compostableRecipes': 'compost',
  'ItemEvents.modifyTooltips': 'tooltip',
  'ItemEvents.modification': 'modifyItem',
  'ItemEvents.toolTierRegistry': 'tier',
  'StartupEvents.registry': 'item',
  'StartupEvents.modifyCreativeTab': 'creative',
  'BlockEvents.drops': 'blockDrops',
  'EntityEvents.drops': 'entityDrops',
  'RecipeViewerEvents.addInformation': 'viewer',
  'RecipeViewerEvents.removeEntries': 'viewer',
  'RecipeViewerEvents.removeEntriesCompletely': 'viewer',
  'RecipeViewerEvents.removeRecipes': 'viewer',
  'RecipeViewerEvents.removeCategories': 'viewer',
  'RecipeViewerEvents.addEntries': 'viewer',
  'RecipeViewerEvents.groupEntries': 'viewer',
};

/** The form for an event: its own form, or a rule with the event as trigger. */
export function eventTask(eventId: string): WikiTask | null {
  // The game's dump may name it the KubeJS 6 way (`ItemEvents.tooltip`).
  const id = canonicalEvent(eventId);
  const form = EVENT_FORMS[id];
  if (form) return isTaskAvailable(form) ? { task: form, label: 'form' } : null;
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
