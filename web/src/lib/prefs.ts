// The player's settings follow them into every browser: the stores keep using localStorage as
// before, and the keys listed here are mirrored to the server, per player. Before the app starts,
// the server's copy is written into localStorage, so every store reads the player's settings as
// if they had always been in this browser.

import { getPrefs, hasToken, putPrefs } from './api';

/**
 * What follows the player. Panel sizes stay per browser on purpose: they depend on the screen.
 */
export const SYNCED_KEYS = ['kjslab.settings', 'kjslab.lang', 'kjslab.help', 'kjslab.recent', 'kjslab.wiki.types'];

/** How long the start waits for the server before going on with this browser's settings. */
const LOAD_TIMEOUT_MS = 2500;
/** Changes in a row (typing a namespace, dragging a font size) are sent once. */
const PUSH_DELAY_MS = 800;

/** The synced values as last known, so a blocked localStorage still sends the right ones. */
const current = new Map<string, string>();
let ready = false;
let timer: ReturnType<typeof setTimeout> | undefined;

const local = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

/** Takes the player's settings from the server into localStorage. Never throws. */
export async function loadPrefs(): Promise<void> {
  for (const key of SYNCED_KEYS) {
    const value = local(key);
    if (value !== null) current.set(key, value);
  }
  if (!hasToken()) return;
  try {
    const stored = await Promise.race([
      getPrefs(),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), LOAD_TIMEOUT_MS)),
    ]);
    const fromServer = SYNCED_KEYS.filter((key) => typeof stored[key] === 'string');
    for (const key of fromServer) {
      current.set(key, stored[key]);
      try {
        localStorage.setItem(key, stored[key]);
      } catch {
        // Blocked storage: the stores start with their defaults, the server copy stays as it is.
      }
    }
    ready = true;
    // The first visit after the update: this browser's settings become the player's.
    if (fromServer.length === 0 && current.size > 0) schedulePush();
  } catch {
    // Server not reachable or too slow: this browser's settings for now, nothing is sent, so the
    // player's stored ones are not overwritten by a half-loaded state.
  }
}

/** Use in place of `localStorage.setItem` in the stores: also sends synced keys to the server. */
export function storeItem(key: string, value: string): void {
  if (SYNCED_KEYS.includes(key)) {
    current.set(key, value);
    schedulePush();
  }
  localStorage.setItem(key, value);
}

function schedulePush() {
  if (!ready) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    putPrefs(Object.fromEntries(current)).catch(() => {
      // Kept in this browser; the next change tries again.
    });
  }, PUSH_DELAY_MS);
}
