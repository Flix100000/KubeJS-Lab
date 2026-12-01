// Field help for the forms: one sentence per field, for people who have never written a script.
// "Beginner" shows every text under its field; "compact" hides them behind the ? next to the label.

import { storeItem } from './prefs';
import { hasKey, t, type Key } from './i18n.svelte';

export type HelpLevel = 'beginner' | 'compact';

const LEVEL_KEY = 'kjslab.help';

function initialLevel(): HelpLevel {
  try {
    if (localStorage.getItem(LEVEL_KEY) === 'beginner') return 'beginner';
  } catch {
    // Storage can be blocked: compact, the default.
  }
  // Compact by default (maintainer, 2026-12-01): the texts stay one click away behind the ?.
  return 'compact';
}

export const help = $state<{ level: HelpLevel; flipped: Record<string, boolean> }>({ level: initialLevel(), flipped: {} });

export function setHelpLevel(level: HelpLevel): void {
  if (help.level !== level) toggleHelpLevel();
}

export function toggleHelpLevel(): void {
  help.level = help.level === 'beginner' ? 'compact' : 'beginner';
  // A new level starts clean: every text follows it again.
  help.flipped = {};
  try {
    storeItem(LEVEL_KEY, help.level);
  } catch {
    // Not remembered, still switched.
  }
}

/**
 * Whether the help text with this key is open: the level's default, unless its ? was clicked.
 * A quiet text (the second and later of repeated rows) starts closed even for beginners.
 */
export function helpOpen(key: string, quiet = false): boolean {
  return (help.level === 'beginner' && !quiet) !== !!help.flipped[key];
}

export function flipHelp(key: string): void {
  help.flipped[key] = !help.flipped[key];
}

/** A help text and the id its open state is kept under. */
export interface HelpEntry {
  id: string;
  text: string;
  /** Taken from KubeJS' own docs: English, whatever the UI language. */
  fromKubeJs?: boolean;
}

/**
 * The text of the first of these help keys that has one; else KubeJS' own description of the
 * method (`info`), else null. Call it where it re-runs on a language switch (markup, $derived).
 */
export function helpFor(keys: (string | null | undefined)[], info?: string, id?: string): HelpEntry | null {
  for (const key of keys) if (key && hasKey(key)) return { id: id ?? key, text: t(key as Key) };
  if (info) return { id: id ?? `info:${keys[0] ?? info}`, text: info, fromKubeJs: true };
  return null;
}

/** The readable name for the first of these label keys that has one, or null. */
export function labelFor(keys: string[]): string | null {
  for (const key of keys) if (hasKey(key)) return t(key);
  return null;
}

/** When a change made in a form shows in the game. */
export type Effect = 'reload' | 'restart' | 'assets' | 'dataReload' | 'dataRestart';
