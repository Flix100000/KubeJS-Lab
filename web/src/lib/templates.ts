// Starting content for new script files, by folder. Like the snippets, a template is only offered
// if the running game has the event it uses.

import { t } from './i18n.svelte';
import { scriptTypeOf } from './typings';
import { loadEvents } from './wiki/data';

interface FileTemplate {
  label: string;
  content: string;
}

const BY_TYPE: Record<'startup' | 'server' | 'client', { key: TemplateKey; event: string; content: string }[]> = {
  server: [
    { key: 'recipes', event: 'ServerEvents.recipes', content: 'ServerEvents.recipes(event => {\n  \n})\n' },
    { key: 'tags', event: 'ServerEvents.tags', content: "ServerEvents.tags('item', event => {\n  \n})\n" },
  ],
  startup: [
    { key: 'items', event: 'StartupEvents.registry', content: "StartupEvents.registry('item', event => {\n  event.create('example_item')\n})\n" },
    { key: 'blocks', event: 'StartupEvents.registry', content: "StartupEvents.registry('block', event => {\n  event.create('example_block')\n})\n" },
  ],
  client: [
    { key: 'tooltips', event: 'ItemEvents.modifyTooltips', content: 'ItemEvents.modifyTooltips(event => {\n  \n})\n' },
    { key: 'tooltips', event: 'ItemEvents.tooltip', content: 'ItemEvents.tooltip(event => {\n  \n})\n' },
  ],
};

type TemplateKey = 'recipes' | 'tags' | 'items' | 'blocks' | 'tooltips';

const LOOT_BLOCK = `{
  "type": "minecraft:block",
  "pools": [
    {
      "rolls": 1,
      "bonus_rolls": 0,
      "entries": [{ "type": "minecraft:item", "name": "minecraft:stone" }],
      "conditions": [{ "condition": "minecraft:survives_explosion" }]
    }
  ]
}
`;
const LOOT_CHEST = `{
  "type": "minecraft:chest",
  "pools": [
    {
      "rolls": { "type": "minecraft:uniform", "min": 2, "max": 4 },
      "bonus_rolls": 0,
      "entries": [{ "type": "minecraft:item", "name": "minecraft:diamond", "weight": 1 }]
    }
  ]
}
`;

/** Templates for a new file in this folder (relative to kubejs/), most useful first. */
export async function fileTemplates(folder: string): Promise<FileTemplate[]> {
  // Loot tables are data files, not scripts.
  if (/^data\/[^/]+\/loot_tables?(\/|$)/.test(folder)) {
    return [
      { label: t('template.lootBlock'), content: LOOT_BLOCK },
      { label: t('template.lootChest'), content: LOOT_CHEST },
    ];
  }
  const type = scriptTypeOf(`${folder}/x.js`);
  if (!type) return [];
  const groups = await loadEvents();
  const exists = (name: string) => groups.some((g) => g.events.some((e) => `${g.name}.${e.name}` === name));
  const seen = new Set<TemplateKey>();
  const out: FileTemplate[] = [];
  for (const template of BY_TYPE[type]) {
    // Older and newer KubeJS name some events differently; the first one that exists wins.
    if (seen.has(template.key) || !exists(template.event)) continue;
    seen.add(template.key);
    out.push({ label: t(`template.${template.key}` as const), content: template.content });
  }
  return out;
}
