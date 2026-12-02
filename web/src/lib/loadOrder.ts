// The order KubeJS runs the scripts of one folder in: a higher `// priority` first, equal numbers
// by file name (case ignored), as `ScriptFile.compareTo` does it.

export interface OrderEntry {
  path: string;
  priority: number;
}

function key(path: string): string {
  return path.toLowerCase();
}

export function sortLoadOrder<T extends OrderEntry>(entries: readonly T[]): T[] {
  return [...entries].sort((a, b) => b.priority - a.priority || (key(a.path) < key(b.path) ? -1 : key(a.path) > key(b.path) ? 1 : 0));
}

/** Where a file lands (0 is first) if it has this priority, among the others. */
export function positionWith(entries: readonly OrderEntry[], path: string, priority: number): number {
  const others = entries.filter((e) => e.path !== path);
  return sortLoadOrder([...others, { path, priority }]).findIndex((e) => e.path === path);
}

/** A priority that runs the file before every other one. */
export function firstPriority(entries: readonly OrderEntry[], path: string): number {
  const others = entries.filter((e) => e.path !== path);
  return others.length === 0 ? 0 : Math.max(...others.map((e) => e.priority)) + 1;
}

/** A priority that runs the file after every other one. */
export function lastPriority(entries: readonly OrderEntry[], path: string): number {
  const others = entries.filter((e) => e.path !== path);
  return others.length === 0 ? 0 : Math.min(...others.map((e) => e.priority)) - 1;
}
