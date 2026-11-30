import { storeItem } from '../prefs';
import { untrack } from 'svelte';

// "Continue" on the main menu: the last files and forms the player opened. A convenience, not
// data: kept in localStorage (mirrored per player, see prefs.ts), and anything odd in there just
// means an empty list.

export interface RecentEntry {
  kind: 'file' | 'form';
  path: string;
  /** The start task of a form (`recipe`, `rule` …). */
  task?: string;
  /** Where the cursor was in a file. */
  line?: number;
  at: number;
}

const KEY = 'kjslab.recent';
const MAX = 6;

export function parseRecent(raw: string | null): RecentEntry[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.filter(
      (e): e is RecentEntry =>
        !!e &&
        typeof e === 'object' &&
        (e.kind === 'file' || e.kind === 'form') &&
        typeof e.path === 'string' &&
        typeof e.at === 'number' &&
        (e.task === undefined || typeof e.task === 'string') &&
        (e.line === undefined || typeof e.line === 'number'),
    );
  } catch {
    return [];
  }
}

function read(): RecentEntry[] {
  try {
    return parseRecent(localStorage.getItem(KEY));
  } catch {
    return [];
  }
}

function write(list: RecentEntry[]) {
  try {
    storeItem(KEY, JSON.stringify(list));
  } catch {
    // Private window or full storage: the list just lives until the page closes.
  }
}

export const recent = $state<{ list: RecentEntry[] }>({ list: read() });

const same = (a: Omit<RecentEntry, 'at'>, b: Omit<RecentEntry, 'at'>) => a.kind === b.kind && a.path === b.path && a.task === b.task;

/** Puts an entry on top; an entry for the same file or form moves up instead of repeating. */
export function remember(entry: Omit<RecentEntry, 'at'>, now = Date.now()): void {
  const next: RecentEntry = { ...entry, at: now };
  if (next.line === undefined) delete next.line;
  if (next.task === undefined) delete next.task;
  // Called from effects: reading the list here must not make them re-run on every change.
  untrack(() => {
    recent.list = [next, ...recent.list.filter((e) => !same(e, entry))].slice(0, MAX);
    write(recent.list);
  });
}

/** After a file was deleted or renamed. */
export function forget(path: string): void {
  untrack(() => {
    recent.list = recent.list.filter((e) => e.path !== path);
    write(recent.list);
  });
}
