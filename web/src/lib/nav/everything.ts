// The search for everything (Ctrl K): one ranking for items, tags, pack entries and files, so a
// name that matches exactly always comes first, whatever kind of thing it is.

export interface Candidate<T> {
  value: T;
  /** What people call it: an item's display name, a file's name. */
  name: string;
  /** The technical side, searched too: an id, a path. */
  id: string;
}

const words = (query: string) => query.trim().toLowerCase().split(/\s+/).filter(Boolean);

/**
 * How well a candidate matches; lower is better, null is no match. Every word has to appear in the
 * name or the id. Then: the whole query is the name or the id → starts the name, or the id's path
 * after the namespace → appears in the name → appears only in the id. Shorter names first.
 */
export function score(query: string, name: string, id: string): number | null {
  const parts = words(query);
  if (parts.length === 0) return null;
  const n = name.toLowerCase();
  const i = id.toLowerCase();
  if (!parts.every((w) => n.includes(w) || i.includes(w))) return null;
  const q = parts.join(' ');
  const path = i.includes(':') ? i.slice(i.indexOf(':') + 1) : i;
  const tier = n === q || i === q || path === q ? 0 : n.startsWith(q) || path.startsWith(q) ? 1 : n.includes(q) ? 2 : 3;
  return tier * 1000 + Math.min(n.length, 999);
}

/** The best matches, best first, at most `limit`; `total` says how many matched at all. */
export function rank<T>(query: string, candidates: Candidate<T>[], limit: number): { hits: T[]; total: number } {
  const scored: { value: T; s: number }[] = [];
  for (const c of candidates) {
    const s = score(query, c.name, c.id);
    if (s !== null) scored.push({ value: c.value, s });
  }
  scored.sort((a, b) => a.s - b.s);
  return { hits: scored.slice(0, limit).map((x) => x.value), total: scored.length };
}
