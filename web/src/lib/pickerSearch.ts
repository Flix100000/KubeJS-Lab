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
