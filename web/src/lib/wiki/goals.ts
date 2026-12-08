// The wiki's "I want to …" pages: the start page's task groups, each with a few words on how KubeJS
// does it and links to the events, recipe types and registries behind it.

import { hasKey, t } from '../i18n.svelte';
import { START_GROUPS, type StartTask } from '../nav/tasks';
import type { WikiKind } from './route.svelte';

export interface WikiRef {
  kind: WikiKind;
  id: string;
}

export interface Goal {
  id: string;
  /** An item whose picture stands for the goal: its first task's. */
  icon: string;
  tasks: StartTask[];
  /** What the goal's forms write, to read up on. Only the ones the pack has are shown. */
  refs: WikiRef[];
}

const REFS: Record<string, WikiRef[]> = {
  objects: [
    { kind: 'registry', id: 'minecraft:item' },
    { kind: 'registry', id: 'minecraft:block' },
    { kind: 'event', id: 'StartupEvents.registry' },
    { kind: 'event', id: 'ItemEvents.modification' },
  ],
  recipes: [
    { kind: 'event', id: 'ServerEvents.recipes' },
    { kind: 'event', id: 'ServerEvents.tags' },
    { kind: 'namespace', id: 'minecraft' },
  ],
  reactions: [
    { kind: 'group', id: 'PlayerEvents' },
    { kind: 'group', id: 'BlockEvents' },
    { kind: 'group', id: 'EntityEvents' },
    { kind: 'event', id: 'ServerEvents.commandRegistry' },
  ],
  world: [
    { kind: 'event', id: 'ServerEvents.blockLootTables' },
    { kind: 'event', id: 'ServerEvents.entityLootTables' },
    { kind: 'group', id: 'WorldgenEvents' },
    { kind: 'registry', id: 'minecraft:worldgen/biome' },
  ],
  progress: [
    { kind: 'registry', id: 'minecraft:damage_type' },
  ],
  looks: [
    { kind: 'event', id: 'ItemEvents.tooltip' },
    { kind: 'group', id: 'JEIEvents' },
    { kind: 'group', id: 'REIEvents' },
  ],
};

/** Every start group with something to build; "look things up" is the wiki itself. */
export const GOALS: Goal[] = START_GROUPS.filter((g) => g.id !== 'look').map((g) => ({
  id: g.id,
  icon: g.tasks[0].icon,
  tasks: g.tasks,
  refs: REFS[g.id] ?? [],
}));

export const goalTitle = (id: string): string => {
  const key = `start.group.${id}`;
  return hasKey(key) ? t(key) : id;
};

export const goalText = (id: string): string => {
  const key = `wiki.goal.${id}.text`;
  return hasKey(key) ? t(key) : '';
};

/** What the pack has, by kind, to tell a working link from one that would lead nowhere. */
export interface PackContents {
  groups: string[];
  events: string[];
  registries: string[];
  namespaces: string[];
}

export function existingRefs(refs: WikiRef[], have: PackContents): WikiRef[] {
  const lists: Partial<Record<WikiKind, string[]>> = { group: have.groups, event: have.events, registry: have.registries, namespace: have.namespaces };
  return refs.filter((ref) => lists[ref.kind]?.includes(ref.id));
}
