// The picker's search, written the way JEI and EMI read it: `@create` keeps one mod, `#c:ingots`
// keeps members of a tag, other words must appear in the id or name. They combine:
// `@create #c:plates zinc`.

export interface Query {
  mods: string[];
  tags: string[];
  words: string[];
}

export function parseQuery(text: string): Query {
  const query: Query = { mods: [], tags: [], words: [] };
  for (const part of text.toLowerCase().split(/\s+/)) {
    if (!part) continue;
    if (part.startsWith('@') && part.length > 1) query.mods.push(part.slice(1));
    else if (part.startsWith('#') && part.length > 1) query.tags.push(part.slice(1));
    else query.words.push(part);
  }
  return query;
}

/** What a picker row offers to the search. */
export interface Searchable {
  /** Namespaces it belongs to: its own, and for a recipe also its result's. */
  mods: string[];
  /** Ids checked against tag filters: the entry itself, or a recipe's result. */
  members: string[];
  /** Everything a plain word may match. */
  text: string;
}

/**
 * @param tags tag id → member ids, for the registry the rows come from. A tag filter matches by
 *             prefix too, so `#c:ingot` finds members of `c:ingots/iron` while typing.
 */
export function matches(row: Searchable, query: Query, tags: Map<string, Set<string>>): boolean {
  if (query.mods.length > 0 && !query.mods.some((mod) => row.mods.some((m) => m.startsWith(mod)))) return false;
  for (const tagQuery of query.tags) {
    let found = false;
    for (const [tag, members] of tags) {
      if (tag.startsWith(tagQuery) && row.members.some((m) => members.has(m))) {
        found = true;
        break;
      }
    }
    if (!found) return false;
  }
  return query.words.every((word) => row.text.includes(word));
}

/**
 * How well an id (and name) fits the plain words, lower is better: the id's own name equal to the
 * search first (`diamond` → minecraft:diamond), then names that start with it, then the rest.
 * Ties keep the list's own order.
 */
export function relevance(id: string, name: string | undefined, words: string[]): number {
  if (words.length === 0) return 0;
  const path = id.toLowerCase().slice(id.indexOf(':') + 1);
  const label = (name ?? '').toLowerCase();
  const whole = words.join(' ');
  const joined = words.join('_');
  if (path === joined || label === whole) return 0;
  if (path.startsWith(joined) || label.startsWith(whole)) return 1;
  if (path.split(/[_/]/).some((part) => part === words[0])) return 2;
  return 3;
}
