// Which script folders the wiki shows things for. Kept per player (prefs.ts), since people usually work in
// one kind of script at a time.

import { storeItem } from '../prefs';
import type { ScriptType } from './data';

const KEY = 'kjslab.wiki.types';

function initial(): Record<ScriptType, boolean> {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (stored && typeof stored === 'object') {
      return { startup: stored.startup !== false, server: stored.server !== false, client: stored.client !== false };
    }
  } catch {
    // Unreadable or blocked storage: show everything.
  }
  return { startup: true, server: true, client: true };
}

export const shown = $state(initial());

export function toggle(type: ScriptType): void {
  shown[type] = !shown[type];
  try {
    storeItem(KEY, JSON.stringify(shown));
  } catch {
    // Still switched for this tab.
  }
}

/** Whether something usable in these script types should be listed. */
export function visible(types: ScriptType[]): boolean {
  return types.length === 0 || types.some((type) => shown[type]);
}
