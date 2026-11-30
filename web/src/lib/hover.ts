// Hover help from the wiki: events, recipe types, global names and ids in strings get a short
// entry and a link that opens the full wiki page. Monaco's own type information stays as it is.

import { itemIcon } from './api';
import { t } from './i18n.svelte';
import { stringAt } from './ids';
import { monaco } from './monaco';
import { eventDescription, eventExample, recipeSignatures, targetKind } from './wiki/examples';
import { loadClassIndex, loadEvents, loadRecipes, loadRegistry, shortName } from './wiki/data';
import { wikiHref, type WikiKind } from './wiki/route.svelte';

/** A full link, so Monaco treats it as one; the opener below keeps it in this page. */
function wikiLink(kind: WikiKind, id: string): string {
  return `[${t('hover.openWiki')}](${location.origin}/${wikiHref(kind, id)})`;
}

const code = (text: string) => '```javascript\n' + text + '\n```';

/** Ids the hover can name: items, blocks, fluids and entities with their tags. */
const ID_REGISTRIES = ['minecraft:item', 'minecraft:block', 'minecraft:fluid', 'minecraft:entity_type'];

async function idHover(text: string): Promise<string[] | null> {
  const tag = text.startsWith('#');
  const id = tag ? text.slice(1) : text;
  for (const name of ID_REGISTRIES) {
    let contents;
    try {
      contents = await loadRegistry(name);
    } catch {
      return null;
    }
    if (tag) {
      const found = contents.tags.find((t) => t.id === id);
      if (!found) continue;
      const shown = found.values.slice(0, 8).join(', ') + (found.values.length > 8 ? ', …' : '');
      return [`**#${id}** · ${t('hover.tagOf', { registry: name, count: String(found.values.length) })}`, shown, wikiLink('registry', name)];
    }
    const entry = contents.entries.find((e) => e.id === id);
    if (!entry) continue;
    const picture = entry.icon ? `![](${location.origin}${itemIcon(entry.icon)}) ` : '';
    return [`${picture}**${entry.name ?? id}**`, `\`${id}\` · ${name}`, wikiLink('registry', name)];
  }
  return null;
}

async function eventHover(group: string, name: string | null): Promise<string[] | null> {
  const groups = await loadEvents();
  const found = groups.find((g) => g.name === group);
  if (!found) return null;
  if (name === null) {
    return [`**${group}** · ${t('hover.group', { count: String(found.events.length) })}`, wikiLink('group', group)];
  }
  const event = found.events.find((e) => e.name === name);
  if (!event) return null;
  const lines = [
    `**${group}.${name}** · ${event.scriptTypes.map((type) => `${type}_scripts`).join(', ')}`,
    ...(eventDescription(group, name) ? [eventDescription(group, name)!] : []),
    code(eventExample(group, event)),
  ];
  if (event.target) {
    lines.push(t('hover.target', { kind: t(`wiki.target.${targetKind(event.target)}` as const) })
      + (event.targetRequired ? '' : ` (${t('wiki.optional')})`));
  }
  if (event.eventClass) lines.push(t('hover.eventObject', { type: shortName(event.eventClass) }));
  lines.push(wikiLink('event', `${group}.${name}`));
  return lines;
}

async function recipeHover(namespace: string, path: string): Promise<string[] | null> {
  const type = (await loadRecipes()).find((ns) => ns.name === namespace)?.types.find((r) => r.id === `${namespace}:${path}`);
  if (!type) return null;
  const values = type.keys
    .filter((key) => !key.excluded)
    .map((key) => `\`${key.names[0]}\` ${key.component}${key.optional ? ` (${key.defaultValue ?? t('wiki.optional')})` : ''}`)
    .join(' · ');
  return [`**${type.id}**`, code(recipeSignatures(type).join('\n')), values, wikiLink('recipe', type.id)];
}

async function bindingHover(name: string): Promise<string[] | null> {
  const binding = (await loadClassIndex()).bindings.find((b) => b.name === name);
  if (!binding) return null;
  return [
    `**${name}** · ${t(`wiki.bindingKind.${binding.kind}` as const)}${binding.type ? ` · ${shortName(binding.type)}` : ''}`,
    wikiLink('binding', name),
  ];
}

/** The dotted name around the cursor, e.g. `event.recipes.minecraft.smelting`, and its range. */
function dottedAt(line: string, column: number): { text: string; start: number; end: number } | null {
  const isPart = (c: string | undefined) => c !== undefined && /[\w$.]/.test(c);
  let start = column - 1;
  let end = column - 1;
  if (!/[\w$]/.test(line[start] ?? '')) return null;
  while (isPart(line[start - 1])) start--;
  // Only up to the end of the word under the cursor, so `ServerEvents|.recipes` asks for the group.
  while (/[\w$]/.test(line[end] ?? '')) end++;
  return { text: line.slice(start, end), start, end };
}

let registered = false;

export function registerHover(): void {
  if (registered) return;
  registered = true;

  // Wiki links in hovers switch the page to the wiki instead of opening a new tab.
  monaco.editor.registerLinkOpener({
    open(resource) {
      if (resource.authority !== location.host || !resource.fragment.startsWith('/wiki')) return false;
      location.hash = `#${resource.fragment}`;
      return true;
    },
  });

  monaco.languages.registerHoverProvider('javascript', {
    async provideHover(model, position) {
      const line = model.getLineContent(position.lineNumber);
      try {
        const string = stringAt(line, position.column);
        if (string) {
          const close = line.indexOf(string.quote, string.start + 1);
          const end = close < 0 ? line.length : close;
          const text = line.slice(string.start + 1, end);
          if (!/^#?[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(text)) return null;
          const lines = await idHover(text);
          return lines && {
            range: new monaco.Range(position.lineNumber, string.start + 2, position.lineNumber, end + 1),
            contents: lines.map((value) => ({ value })),
          };
        }
        const dotted = dottedAt(line, position.column);
        if (!dotted) return null;
        const parts = dotted.text.split('.');
        let lines: string[] | null = null;
        const recipe = dotted.text.match(/recipes\.([\w$]+)\.([\w$]+)$/);
        if (recipe) lines = await recipeHover(recipe[1], recipe[2]);
        else if (parts.length === 2) lines = await eventHover(parts[0], parts[1]);
        else if (parts.length === 1) lines = (await eventHover(parts[0], null)) ?? (await bindingHover(parts[0]));
        if (!lines) return null;
        const word = model.getWordAtPosition(position);
        return {
          range: word
            ? new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn)
            : new monaco.Range(position.lineNumber, dotted.start + 1, position.lineNumber, dotted.end + 1),
          contents: lines.map((value) => ({ value })),
        };
      } catch {
        return null; // No dump (yet): Monaco's own hover is still there.
      }
    },
  });
}
