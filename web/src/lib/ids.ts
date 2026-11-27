// Ids in scripts: inserting what the picker chose, and suggesting item, fluid and tag ids while
// typing inside a string, so scripts can be written without looking ids up in the game.

import { itemIcon } from './api';
import { monaco } from './monaco';
import type { Pick } from './Picker.svelte';
import { loadRegistry } from './wiki/data';

/** Where the string around the cursor starts, if the cursor is inside one on this line. */
export function stringAt(line: string, column: number): { quote: string; start: number } | null {
  let quote: string | null = null;
  let start = 0;
  // Columns are 1-based; only the text before the cursor decides.
  for (let i = 0; i < column - 1 && i < line.length; i++) {
    const c = line[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = null;
    } else if (c === "'" || c === '"' || c === '`') {
      quote = c;
      start = i;
    } else if (c === '/' && line[i + 1] === '/') {
      return null; // A comment: no string from here on.
    }
  }
  return quote ? { quote, start } : null;
}

/**
 * Puts the picked id at the cursor (or over the selection). Inside a string only the id goes in,
 * otherwise it comes quoted, ready to pass to a method.
 */
export function insertId(editor: monaco.editor.IStandaloneCodeEditor, pick: Pick): void {
  const model = editor.getModel();
  const selection = editor.getSelection();
  if (!model || !selection) return;
  const value = (pick.tag ? '#' : '') + pick.id;
  const inString = stringAt(model.getLineContent(selection.startLineNumber), selection.startColumn) !== null;
  const text = inString ? value : `'${value}'`;
  editor.executeEdits('kjseditor-picker', [{ range: selection, text, forceMoveMarkers: true }]);
  editor.focus();
}

interface IdSuggestion {
  id: string;
  name?: string;
  icon?: string;
  tag: boolean;
}

let suggestions: Promise<IdSuggestion[]> | null = null;

/** Items, fluids and item tags: what strings in scripts name most often. Loaded on first use. */
function loadSuggestions(): Promise<IdSuggestion[]> {
  if (!suggestions) {
    suggestions = Promise.all([loadRegistry('minecraft:item'), loadRegistry('minecraft:fluid')]).then(([items, fluids]) => {
      const out: IdSuggestion[] = [];
      for (const e of items.entries) out.push({ id: e.id, name: e.name, icon: e.icon, tag: false });
      for (const e of fluids.entries) {
        if (!items.entries.some((i) => i.id === e.id)) out.push({ id: e.id, name: e.name, icon: e.icon, tag: false });
      }
      const icons = new Map(items.entries.map((e) => [e.id, e.icon]));
      for (const tag of items.tags) {
        out.push({ id: tag.id, icon: tag.values.map((v) => icons.get(v)).find((i) => i), tag: true });
      }
      return out;
    });
    suggestions.catch(() => (suggestions = null)); // Try again next time, e.g. after a reconnect.
  }
  return suggestions;
}

let registered = false;

/** Once per page: ids are offered in every JavaScript string. */
export function registerIdCompletion(): void {
  if (registered) return;
  registered = true;
  monaco.languages.registerCompletionItemProvider('javascript', {
    triggerCharacters: ["'", '"', '`', ':', '#'],
    async provideCompletionItems(model, position) {
      const string = stringAt(model.getLineContent(position.lineNumber), position.column);
      if (!string) return { suggestions: [] };
      let all: IdSuggestion[];
      try {
        all = await loadSuggestions();
      } catch {
        return { suggestions: [] };
      }
      // Replace what was typed since the opening quote.
      const range = new monaco.Range(position.lineNumber, string.start + 2, position.lineNumber, position.column);
      return {
        suggestions: all.map((s, i) => {
          const text = (s.tag ? '#' : '') + s.id;
          return {
            label: { label: text, description: s.name },
            kind: s.tag ? monaco.languages.CompletionItemKind.Folder : monaco.languages.CompletionItemKind.Value,
            insertText: text,
            // Lets "stone" find minecraft:stone and its display name.
            filterText: `${text} ${s.id.split(':')[1] ?? ''} ${s.name ?? ''}`,
            // Items first, tags after, in registry order.
            sortText: `${s.tag ? '1' : '0'}${String(i).padStart(6, '0')}`,
            documentation: s.icon ? { value: `![](${location.origin}${itemIcon(s.icon)})` } : undefined,
            range,
          };
        }),
      };
    },
  });
}
