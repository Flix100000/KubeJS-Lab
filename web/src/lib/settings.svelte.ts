// The player's settings, kept in localStorage and mirrored to the server per player (prefs.ts),
// so they are the same in every browser. Language and help level keep their own stores (i18n,
// help); everything else lives here.

import { storeItem } from './prefs';

export type Autosave = 'off' | 'delay' | 'blur';

export interface Settings {
  /** The pack's name for the main menu title; '' = KubeJS Lab. */
  packName: string;
  uiFontSize: number;
  editorFontSize: number;
  tabSize: number;
  wordWrap: boolean;
  minimap: boolean;
  formatOnSave: boolean;
  autosave: Autosave;
  /** Milliseconds after the last change, for autosave 'delay'. */
  autosaveDelay: number;
  hoverDelay: number;
  suggestDelay: number;
  /** Type checks from the generated typings (red for unknown names, wrong arguments). */
  typeChecks: boolean;
  /** Rhino's live syntax check while typing. */
  syntaxChecks: boolean;
  /** Warnings from the loaded game: events in the wrong folder, unknown ids and recipe types. */
  gameChecks: boolean;
  keyForm: string;
  keyPicker: string;
  keySaveReload: string;
  keySearch: string;
  /** Show the before/after view before a form or tool changes a file. */
  preview: 'always' | 'never';
  /** New recipes without an id get `<namespace>:<result>`; '' = no id. */
  recipeNamespace: string;
  recipesFile: string;
  removalsFile: string;
  tagsFile: string;
  newJsInBlocks: boolean;
  /** The picker's tab when the cursor's spot does not decide it. */
  pickerTab: 'auto' | 'item' | 'block' | 'fluid' | 'entity' | 'tag';
}

export const DEFAULTS: Settings = {
  packName: '',
  uiFontSize: 15,
  editorFontSize: 14,
  tabSize: 2,
  wordWrap: false,
  minimap: false,
  formatOnSave: false,
  autosave: 'off',
  autosaveDelay: 2000,
  hoverDelay: 300,
  suggestDelay: 10,
  typeChecks: true,
  syntaxChecks: true,
  gameChecks: true,
  keyForm: 'Ctrl+Alt+R',
  keyPicker: 'Ctrl+Alt+I',
  keySaveReload: 'Ctrl+Shift+S',
  keySearch: 'Ctrl+Shift+F',
  preview: 'always',
  recipeNamespace: 'kubejs',
  recipesFile: 'server_scripts/recipes.js',
  removalsFile: 'server_scripts/removed_recipes.js',
  tagsFile: 'server_scripts/tags.js',
  newJsInBlocks: false,
  pickerTab: 'auto',
};

const KEY = 'kjslab.settings';
const SIZE_MOVED = 'kjslab.settings.fontSize15';
const NAMESPACE_SET = 'kjslab.settings.recipeNamespaceKubejs';

function load(): Settings {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    // Only known keys of the right type; anything else falls back to the default.
    const out = { ...DEFAULTS };
    for (const key of Object.keys(DEFAULTS) as (keyof Settings)[]) {
      if (typeof stored[key] === typeof DEFAULTS[key]) (out as Record<string, unknown>)[key] = stored[key];
    }
    // Text grew to 15 px (2026-11-30): sizes left at an older default follow the new one once.
    if (!localStorage.getItem(SIZE_MOVED) && (out.uiFontSize === 13 || out.uiFontSize === 14)) out.uiFontSize = DEFAULTS.uiFontSize;
    // Recipe ids got a default namespace (2026-12-01): one left empty from before takes it once.
    if (!localStorage.getItem(NAMESPACE_SET) && !out.recipeNamespace.trim()) out.recipeNamespace = DEFAULTS.recipeNamespace;
    try {
      localStorage.setItem(SIZE_MOVED, '1');
      localStorage.setItem(NAMESPACE_SET, '1');
    } catch {
      // Nothing stored: the move simply happens again next time.
    }
    return out;
  } catch {
    return { ...DEFAULTS };
  }
}

export const settings = $state<Settings>(load());

export function saveSettings(): void {
  try {
    storeItem(KEY, JSON.stringify($state.snapshot(settings)));
  } catch {
    // Not remembered, still in effect for this page.
  }
}

export function resetSettings(): void {
  Object.assign(settings, DEFAULTS);
  saveSettings();
}

// ------------------------------------------------------------ key chords

export interface Chord {
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
  /** Upper case letter or digit, or a key name like F5. */
  key: string;
}

/** `Ctrl+Alt+R` → its parts, or null if it is not a usable chord. */
export function parseChord(text: string): Chord | null {
  const parts = text.split('+').map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return null;
  const chord: Chord = { ctrl: false, shift: false, alt: false, key: '' };
  for (const part of parts) {
    const p = part.toLowerCase();
    if (p === 'ctrl' || p === 'strg' || p === 'cmd') chord.ctrl = true;
    else if (p === 'shift' || p === 'umschalt') chord.shift = true;
    else if (p === 'alt') chord.alt = true;
    else if (/^[a-z0-9]$/.test(p) || /^f([1-9]|1[0-2])$/.test(p)) chord.key = p.toUpperCase();
    else return null;
  }
  // A plain letter would get in the way of typing.
  if (!chord.key || (!chord.ctrl && !chord.alt && !/^F/.test(chord.key))) return null;
  return chord;
}

/** Whether a key event is this chord. */
export function matchesChord(event: KeyboardEvent, chord: Chord | null): boolean {
  if (!chord) return false;
  const key = event.key.length === 1 ? event.key.toUpperCase() : event.key.toUpperCase();
  const code = event.code.replace(/^Key|^Digit/, '').toUpperCase();
  return (
    (event.ctrlKey || event.metaKey) === chord.ctrl &&
    event.shiftKey === chord.shift &&
    event.altKey === chord.alt &&
    (code === chord.key || key === chord.key)
  );
}

/** A key event written as a chord, for recording a new shortcut. */
export function chordOf(event: KeyboardEvent): string | null {
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(event.key)) return null;
  const key = event.code.startsWith('Key') || event.code.startsWith('Digit') ? event.code.replace(/^Key|^Digit/, '') : /^F\d+$/.test(event.key) ? event.key : null;
  if (!key) return null;
  const text = [event.ctrlKey || event.metaKey ? 'Ctrl' : '', event.altKey ? 'Alt' : '', event.shiftKey ? 'Shift' : '', key].filter(Boolean).join('+');
  return parseChord(text) ? text : null;
}
