// Ids in scripts: inserting what the picker chose, and suggesting ids while typing inside a
// string, fitted to what the spot expects (see context.ts), so ids need no lookup in the game.

import { itemIcon } from './api';
import { expectedKind, registryOfKind, type IdKind } from './context';
import { monaco } from './monaco';
import type { Pick } from './Picker.svelte';
import { loadRecipeIds, loadRegistry, loadDataIds } from './wiki/data';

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
  const value = pick.prefix + pick.id;
  const inString = stringAt(model.getLineContent(selection.startLineNumber), selection.startColumn) !== null;
  const text = inString ? value : `'${value}'`;
  editor.executeEdits('kjslab-picker', [{ range: selection, text, forceMoveMarkers: true }]);
  editor.focus();
}

interface IdSuggestion {
  id: string;
  name?: string;
  icon?: string;
  /** # for a tag, @ for all items of a mod. */
  prefix: '' | '#' | '@';
}

/** Registry and whether its tags fit too, per kind. Ingredients take tags, item stacks do not. */
const SOURCES: Record<'item' | 'ingredient' | 'block' | 'fluid' | 'entity', { registry: string; tags: boolean }> = {
  item: { registry: 'minecraft:item', tags: false },
  ingredient: { registry: 'minecraft:item', tags: true },
  block: { registry: 'minecraft:block', tags: true },
  fluid: { registry: 'minecraft:fluid', tags: true },
  entity: { registry: 'minecraft:entity_type', tags: true },
};

const cache = new Map<string, Promise<IdSuggestion[]>>();

function cached(key: string, build: () => Promise<IdSuggestion[]>): Promise<IdSuggestion[]> {
  let list = cache.get(key);
  if (!list) {
    list = build();
    list.catch(() => cache.delete(key)); // Try again next time, e.g. after a reconnect.
    cache.set(key, list);
  }
  return list;
}

/** What to offer for a kind; with no kind known, items and item tags, the most common case. */
function suggestionsFor(kind: IdKind | null): Promise<IdSuggestion[]> {
  if (kind === 'recipe') {
    return cached('recipe', async () => (await loadRecipeIds()).map((r) => ({ id: r.id, name: r.type, prefix: '' as const })));
  }
  if (kind === 'loot') {
    return cached('loot', async () => (await loadDataIds()).lootTables.map((id) => ({ id, prefix: '' as const })));
  }
  const registry = registryOfKind(kind);
  if (registry) {
    return cached(`registry:${registry}`, async () => {
      const contents = await loadRegistry(registry);
      const icons = new Map(contents.entries.map((e) => [e.id, e.icon]));
      const out: IdSuggestion[] = contents.entries.map((e) => ({ id: e.id, name: e.name, icon: e.icon, prefix: '' }));
      // Where tags exist for the registry, they fit too (biomes, enchantments …).
      for (const tag of contents.tags) out.push({ id: tag.id, icon: tag.values.map((v) => icons.get(v)).find((i) => i), prefix: '#' });
      return out;
    });
  }
  const source = SOURCES[(kind ?? 'ingredient') as keyof typeof SOURCES];
  return cached(kind ?? 'ingredient', async () => {
    const contents = await loadRegistry(source.registry);
    const out: IdSuggestion[] = contents.entries.map((e) => ({ id: e.id, name: e.name, icon: e.icon, prefix: '' }));
    if (source.tags) {
      const icons = new Map(contents.entries.map((e) => [e.id, e.icon]));
      for (const tag of contents.tags) {
        out.push({ id: tag.id, icon: tag.values.map((v) => icons.get(v)).find((i) => i), prefix: '#' });
      }
    }
    // Where items are matched (ingredients, filters), '@mod' stands for all items of a mod.
    if (source.registry === 'minecraft:item' && source.tags) {
      const mods = new Map<string, string | undefined>();
      for (const e of contents.entries) {
        const mod = e.id.split(':')[0];
        if (!mods.has(mod)) mods.set(mod, e.icon);
      }
      for (const [mod, icon] of mods) out.push({ id: mod, icon, prefix: '@' });
    }
    return out;
  });
}

let registered = false;

/** Once per page: ids are offered in every JavaScript string. */
export function registerIdCompletion(): void {
  if (registered) return;
  registered = true;
  monaco.languages.registerCompletionItemProvider('javascript', {
    triggerCharacters: ["'", '"', '`', ':', '#', '@'],
    async provideCompletionItems(model, position) {
      const string = stringAt(model.getLineContent(position.lineNumber), position.column);
      if (!string) return { suggestions: [] };
      let all: IdSuggestion[];
      try {
        all = await suggestionsFor(await expectedKind(model, position, string.start));
      } catch {
        return { suggestions: [] };
      }
      // Replace what was typed since the opening quote.
      const range = new monaco.Range(position.lineNumber, string.start + 2, position.lineNumber, position.column);
      return {
        suggestions: all.map((s, i) => {
          const text = s.prefix + s.id;
          return {
            label: { label: text, description: s.name },
            kind: s.prefix === '#' ? monaco.languages.CompletionItemKind.Folder
              : s.prefix === '@' ? monaco.languages.CompletionItemKind.Module
              : monaco.languages.CompletionItemKind.Value,
            insertText: text,
            // Lets "stone" find minecraft:stone and its display name.
            filterText: `${text} ${s.id.split(':')[1] ?? ''} ${s.name ?? ''}`,
            // Entries first, then tags, then mods, each in registry order.
            sortText: `${s.prefix === '' ? '0' : s.prefix === '#' ? '1' : '2'}${String(i).padStart(6, '0')}`,
            documentation: s.icon ? { value: `![](${location.origin}${itemIcon(s.icon)})` } : undefined,
            range,
          };
        }),
      };
    },
  });
}
