// Templates offered as completions: a few hand-written ones for the most common tasks, and one per
// recipe type and argument order, generated from the recipe schemas. A template only shows up if
// the running game has what it uses, so it never suggests API this KubeJS version lacks.

import { t } from './i18n.svelte';
import { monaco } from './monaco';
import { scriptTypeOf, type ScriptType } from './typings';
import { sampleValue } from './wiki/examples';
import { loadClass, loadEvents, loadRecipes, type EventEntry } from './wiki/data';

interface Template {
  /** Also the text key of its description: snippet.<id>. */
  id: SnippetId;
  label: string;
  type: ScriptType;
  /** Group.event that must exist. */
  event: string;
  /** A member the event object must have (method or field), if the template calls one. */
  member?: string;
  body: string;
}

type SnippetId =
  | 'recipes'
  | 'removeOutput'
  | 'removeId'
  | 'removeMod'
  | 'replaceInput'
  | 'replaceOutput'
  | 'shaped'
  | 'shapeless'
  | 'smelting'
  | 'tags'
  | 'registerItem'
  | 'registerBlock'
  | 'tooltip'
  | 'tooltipOld';

const TEMPLATES: Template[] = [
  { id: 'recipes', label: 'ServerEvents.recipes', type: 'server', event: 'ServerEvents.recipes',
    body: 'ServerEvents.recipes(event => {\n\t$0\n})' },
  { id: 'removeOutput', label: 'event.remove({ output })', type: 'server', event: 'ServerEvents.recipes', member: 'remove',
    body: "event.remove({ output: '${1:minecraft:stick}' })" },
  { id: 'removeId', label: 'event.remove({ id })', type: 'server', event: 'ServerEvents.recipes', member: 'remove',
    body: "event.remove({ id: '${1:minecraft:stick}' })" },
  { id: 'removeMod', label: 'event.remove({ mod })', type: 'server', event: 'ServerEvents.recipes', member: 'remove',
    body: "event.remove({ mod: '${1:minecraft}' })" },
  { id: 'replaceInput', label: 'event.replaceInput', type: 'server', event: 'ServerEvents.recipes', member: 'replaceInput',
    body: "event.replaceInput({ input: '${1:minecraft:stick}' }, '${1:minecraft:stick}', '${2:minecraft:bamboo}')" },
  { id: 'replaceOutput', label: 'event.replaceOutput', type: 'server', event: 'ServerEvents.recipes', member: 'replaceOutput',
    body: "event.replaceOutput({ output: '${1:minecraft:stick}' }, '${1:minecraft:stick}', '${2:minecraft:bamboo}')" },
  { id: 'shaped', label: 'event.shaped', type: 'server', event: 'ServerEvents.recipes', member: 'shaped',
    body: "event.shaped('${1:minecraft:stick}', [\n\t'${2:A}',\n\t'${3:A}'\n], {\n\tA: '${4:minecraft:oak_planks}'\n})" },
  { id: 'shapeless', label: 'event.shapeless', type: 'server', event: 'ServerEvents.recipes', member: 'shapeless',
    body: "event.shapeless('${1:minecraft:oak_planks}', ['${2:minecraft:oak_log}'])" },
  { id: 'smelting', label: 'event.smelting', type: 'server', event: 'ServerEvents.recipes', member: 'smelting',
    body: "event.smelting('${1:minecraft:iron_ingot}', '${2:minecraft:raw_iron}')" },
  { id: 'tags', label: 'ServerEvents.tags', type: 'server', event: 'ServerEvents.tags',
    body: "ServerEvents.tags('${1|item,block,fluid,entity_type|}', event => {\n\tevent.add('${2:c:example}', '${3:minecraft:stone}')\n})" },
  { id: 'registerItem', label: "StartupEvents.registry('item')", type: 'startup', event: 'StartupEvents.registry',
    body: "StartupEvents.registry('item', event => {\n\tevent.create('${1:example_item}')$0\n})" },
  { id: 'registerBlock', label: "StartupEvents.registry('block')", type: 'startup', event: 'StartupEvents.registry',
    body: "StartupEvents.registry('block', event => {\n\tevent.create('${1:example_block}')$0\n})" },
  { id: 'tooltip', label: 'ItemEvents.modifyTooltips', type: 'client', event: 'ItemEvents.modifyTooltips',
    body: "ItemEvents.modifyTooltips(event => {\n\tevent.add('${1:minecraft:stick}', '${2:A helpful line}')\n})" },
  { id: 'tooltipOld', label: 'ItemEvents.tooltip', type: 'client', event: 'ItemEvents.tooltip',
    body: "ItemEvents.tooltip(event => {\n\tevent.add('${1:minecraft:stick}', '${2:A helpful line}')\n})" },
];

interface Ready {
  label: string;
  type: ScriptType;
  body: string;
  doc: string;
  filter: string;
}

let ready: Promise<Ready[]> | null = null;

/** Templates the running game supports, plus the generated recipe calls. Worked out once per page. */
function available(): Promise<Ready[]> {
  if (!ready) {
    ready = build();
    ready.catch(() => (ready = null));
  }
  return ready;
}

async function build(): Promise<Ready[]> {
  const groups = await loadEvents();
  const events = new Map<string, EventEntry>(
    groups.flatMap((g) => g.events.map((e): [string, EventEntry] => [`${g.name}.${e.name}`, e])),
  );
  const members = new Map<string, Set<string> | null>();
  async function membersOf(eventName: string): Promise<Set<string> | null> {
    if (!members.has(eventName)) {
      const eventClass = events.get(eventName)?.eventClass;
      const entry = eventClass ? await loadClass(eventClass).catch(() => undefined) : undefined;
      members.set(eventName, entry ? new Set([...entry.methods.map((m) => m.name), ...entry.fields.map((f) => f.name)]) : null);
    }
    return members.get(eventName) ?? null;
  }

  const out: Ready[] = [];
  for (const template of TEMPLATES) {
    if (!events.has(template.event)) continue;
    if (template.member) {
      const known = await membersOf(template.event);
      // When the class cannot be looked into, offer it anyway: the event exists.
      if (known && !known.has(template.member)) continue;
    }
    out.push({
      label: template.label,
      type: template.type,
      body: template.body,
      doc: t(`snippet.${template.id}` as const),
      filter: `${template.label} ${t(`snippet.${template.id}` as const)}`,
    });
  }

  // One per recipe type and argument order, with sample values to tab through.
  if (events.has('ServerEvents.recipes')) {
    for (const ns of await loadRecipes()) {
      for (const type of ns.types) {
        const keys = new Map(type.keys.map((key) => [key.names[0], key]));
        const [namespace, path] = type.id.split(':');
        for (const names of type.constructors) {
          const args = names.map((name, i) => {
            const key = keys.get(name);
            const value = key ? sampleValue(key) : name;
            return `\${${i + 1}:${value.replace(/[$}\\]/g, (c) => `\\${c}`)}}`;
          });
          out.push({
            label: `event.recipes.${namespace}.${path}(${names.join(', ')})`,
            type: 'server',
            body: `event.recipes.${namespace}.${path}(${args.join(', ')})`,
            doc: t('snippet.recipeType', { type: type.id }),
            filter: `recipe ${type.id} ${path} ${names.join(' ')}`,
          });
        }
      }
    }
  }
  return out;
}

let registered = false;

export function registerSnippets(): void {
  if (registered) return;
  registered = true;
  monaco.languages.registerCompletionItemProvider('javascript', {
    async provideCompletionItems(model, position) {
      const line = model.getLineContent(position.lineNumber).slice(0, position.column - 1);
      // Not inside strings or comments, where ids are suggested instead.
      if (/['"`]/.test(line.replace(/(['"`]).*?\1/g, '')) || line.includes('//')) return { suggestions: [] };
      let all: Ready[];
      try {
        all = await available();
      } catch {
        return { suggestions: [] };
      }
      const path = model.uri.path.replace(/^\//, '');
      const type = scriptTypeOf(path);
      const word = model.getWordUntilPosition(position);
      // From the start of a dotted name, so "event.rem" is replaced as a whole.
      let start = word.startColumn;
      const before = model.getLineContent(position.lineNumber);
      while (start > 1 && /[\w$.]/.test(before[start - 2])) start--;
      const range = new monaco.Range(position.lineNumber, start, position.lineNumber, word.endColumn);
      return {
        suggestions: all
          .filter((item) => type === null || item.type === type)
          .map((item) => ({
            label: { label: item.label, description: t('snippet.kind') },
            kind: monaco.languages.CompletionItemKind.Snippet,
            insertText: item.body,
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            documentation: { value: `${item.doc}\n\n\`\`\`javascript\n${item.body.replace(/\$\{\d+(?::|\|)([^}|]*)[^}]*\}/g, '$1').replace(/\$\d/g, '')}\n\`\`\`` },
            filterText: item.filter,
            range,
          })),
      };
    },
  });
}
