// The wiki's search: names first (exact, then starting with the words, then anywhere), then what
// things do in words, and Java classes last. Goals and forms come before all of it.

import { t } from '../i18n.svelte';
import { searchTasks, taskTitle } from '../nav/tasks';
import type { EventGroup, ScriptType } from './data';
import { eventDescription } from './examples';
import { GOALS, goalTitle } from './goals';
import { eventTitle } from './names';
import { buildHref, wikiHref, type WikiKind } from './route.svelte';

export interface WikiHit {
  label: string;
  detail: string;
  href: string;
  /** Unique among all hits, for keyed lists. */
  key: string;
  kind: WikiKind | 'task';
  types?: ScriptType[];
  /** What it is for, in words: searched too, after the names. */
  text?: string;
  /** An item whose picture stands for the hit (goals and forms). */
  icon?: string;
}

const words = (query: string) => query.trim().toLowerCase().split(/\s+/).filter(Boolean);

/** The words without common endings, so "Truhe öffnen" finds "öffnet eine Truhe". */
const stems = (query: string) => words(query).map((word) => (word.length > 4 ? word.replace(/(en|e|n|s|ed|ing)$/, '') : word));

export function searchWiki(query: string, hits: WikiHit[], isVisible: (types: ScriptType[]) => boolean): WikiHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const parts = stems(query);
  const scored: { hit: WikiHit; score: number }[] = [];
  for (const hit of hits) {
    if (hit.types && !isVisible(hit.types)) continue;
    const label = hit.label.toLowerCase();
    const at = label.indexOf(q);
    if (at < 0) {
      // Not in the name, but in what it does: after every name match.
      if (hit.text && parts.every((stem) => hit.text!.includes(stem))) scored.push({ hit: { ...hit, detail: `${hit.detail} · ${t('wiki.searchByMeaning')}` }, score: 2500 + label.length });
      continue;
    }
    // Exact first, then names starting with it, then the rest; shorter names before longer.
    // Java classes come after script vocabulary: there are thousands, and most people look for events.
    const match = label === q ? 0 : at === 0 || label[at - 1] === '.' || label[at - 1] === ':' ? 1 : 2;
    scored.push({ hit, score: (hit.kind === 'class' ? 3000 : 0) + match * 1000 + label.length });
  }
  scored.sort((a, b) => a.score - b.score);
  return scored.slice(0, 80).map((s) => s.hit);
}

/** Event groups and their events. The plain title and what it does are searched as words. */
export function eventHits(groups: EventGroup[]): WikiHit[] {
  const hits: WikiHit[] = [];
  for (const group of groups) {
    hits.push({ label: group.name, detail: t('wiki.kind.group'), kind: 'group', href: wikiHref('group', group.name), key: `group:${group.name}` });
    for (const event of group.events) {
      const id = `${group.name}.${event.name}`;
      const words = [eventTitle(group.name, event.name), eventDescription(group.name, event.name)].filter(Boolean).join(' ').toLowerCase();
      hits.push({ label: id, detail: t('wiki.kind.event'), kind: 'event', href: wikiHref('event', id), key: `event:${id}`, types: event.scriptTypes, text: words || undefined });
    }
  }
  return hits;
}

/** Goals whose name has all the words, and the forms the start page search would find. */
export function goalHits(query: string): WikiHit[] {
  const parts = words(query);
  if (!parts.length) return [];
  const goals: WikiHit[] = GOALS.filter((goal) => parts.every((w) => goalTitle(goal.id).toLowerCase().includes(w))).map((goal) => ({
    label: goalTitle(goal.id),
    detail: t('wiki.kind.goal'),
    href: wikiHref('goal', goal.id),
    key: `goal:${goal.id}`,
    kind: 'goal',
    icon: goal.icon,
  }));
  const tasks: WikiHit[] = searchTasks(query)
    .filter((task) => GOALS.some((goal) => goal.tasks.includes(task)))
    .map((task) => ({
      label: taskTitle(task.id),
      detail: t('wiki.kind.task'),
      href: buildHref(task.id),
      key: `task:${task.id}`,
      kind: 'task',
      icon: task.icon,
    }));
  return [...goals, ...tasks];
}
