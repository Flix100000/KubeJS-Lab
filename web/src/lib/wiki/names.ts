// Plain names for the reference pages. Where nobody wrote one, the technical name stays: a made-up
// sentence would read worse than `FooEvents.bar`.

import { hasKey, t } from '../i18n.svelte';

/** "When a block is broken" for `BlockEvents.broken`, or nothing when no one named it. */
export function eventTitle(group: string, name: string): string | undefined {
  const key = `wiki.evTitle.${group}.${name}`;
  return hasKey(key) ? t(key) : undefined;
}

/** "Blocks" for `BlockEvents`; the technical name when there is no plain one. */
export function groupTitle(group: string): string {
  const key = `wiki.group.${group}`;
  return hasKey(key) ? t(key) : group;
}

/** An id read as words: `create:sequenced_assembly` → "Sequenced assembly". Only reformats it. */
export function prettyId(id: string): string {
  const path = id.includes(':') ? id.slice(id.indexOf(':') + 1) : id;
  const words = path.replace(/_/g, ' ').replace(/\//g, ' / ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
