// The advancements the game has, as the tree the advancement screen draws: each below its parent,
// the roots (one per tab) at the top. Advancements with no display (recipe unlocks and the like) are
// left out; their displayed children move up to the nearest displayed parent.

export interface AdvancementNode {
  id: string;
  parent: string | null;
  icon: string | null;
  title: string | null;
  frame: string | null;
}

export interface TreeEntry extends AdvancementNode {
  children: TreeEntry[];
}

export function buildAdvancementTree(list: readonly AdvancementNode[]): TreeEntry[] {
  const byId = new Map(list.map((n) => [n.id, n]));
  const shown = (n: AdvancementNode) => n.title !== null;
  /** The nearest ancestor that is displayed, or null. */
  const shownParent = (n: AdvancementNode): string | null => {
    const seen = new Set<string>([n.id]);
    let parent = n.parent;
    while (parent && !seen.has(parent)) {
      seen.add(parent);
      const found = byId.get(parent);
      if (!found) return null;
      if (shown(found)) return found.id;
      parent = found.parent;
    }
    return null;
  };
  const entries = new Map<string, TreeEntry>();
  for (const n of list) if (shown(n)) entries.set(n.id, { ...n, children: [] });
  const roots: TreeEntry[] = [];
  for (const entry of entries.values()) {
    const parent = shownParent(entry);
    (parent ? entries.get(parent)!.children : roots).push(entry);
  }
  const order = (a: TreeEntry, b: TreeEntry) => (a.title ?? a.id).localeCompare(b.title ?? b.id);
  const sort = (list: TreeEntry[]) => {
    list.sort(order);
    list.forEach((e) => sort(e.children));
  };
  sort(roots);
  return roots;
}

/** The entries that match a search, with every entry above them (so the way to them shows). */
export function filterTree(roots: readonly TreeEntry[], query: string): TreeEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...roots];
  const walk = (entry: TreeEntry): TreeEntry | null => {
    const children = entry.children.map(walk).filter((c): c is TreeEntry => c !== null);
    const hit = `${entry.title ?? ''} ${entry.id}`.toLowerCase().includes(q);
    return hit || children.length > 0 ? { ...entry, children: hit ? entry.children : children } : null;
  };
  return roots.map(walk).filter((e): e is TreeEntry => e !== null);
}
