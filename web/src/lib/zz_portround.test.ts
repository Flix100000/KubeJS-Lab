// TEMPORARY (5.1 test round, never committed): writes what the forms write for a 1.20 target
// into KJS_OUT, so the dev clients can load it. Run with KJS_OUT=<kubejs dir> KJS_LOADER=forge|fabric.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { setMods, setTarget } from './target';
import { hasFeature } from './target/features';
import { ACTION_KINDS, CONDITION_KINDS, TRIGGERS, newAction, newCondition, newRule, triggerAvailable, writeRule, type TriggerId } from './forms/rules';
import { newTier, writeTier, wrapTier } from './forms/tier';
import { newCreativeCall, writeCreative, wrapCreative, CREATIVE_OPS } from './forms/creative';
import { newViewerCall, viewerActions, writeViewer, wrapViewer } from './forms/viewer';
import { newDropsCall, writeDrops } from './forms/drops';
import { newSpawnCall, writeSpawn } from './forms/spawn';
import { newCompost, newReplace, writeCompost, writeReplace } from './forms/small';
import { noConditions, writeTag, writeTooltip } from './forms/model';
import { writeDebugLines } from './forms/debugLines';
import { newPainting, writePainting } from './data/painting';
import { newSound, writeSound } from './data/sound';
import { newTrim, writeTrim } from './data/trim';
import { damageTypePath, newDamageType, writeDamageType } from './data/damageType';
import { advancementPath, newAdvancement, writeAdvancement } from './data/advancement';
import { biomeChangePath, newBiomeChange, writeBiomeChange } from './data/biome';
import { create, specsOf } from './loot/modifiers';

const OUT = process.env.KJS_OUT;
const LOADER = (process.env.KJS_LOADER ?? 'forge') as 'forge' | 'fabric';

const SAMPLE: Record<string, string> = {
  block: 'minecraft:dirt',
  item: 'minecraft:stick',
  entity: 'minecraft:zombie',
  text: 'hello',
  advancement: 'minecraft:story/mine_stone',
  dimension: 'minecraft:the_nether',
  seconds: '30',
  command: 'labtest',
  stage: 'lab_stage',
  key: 'lab_key',
  class: 'net.minecraftforge.event.entity.player.AttackEntityEvent',
};

it.skipIf(!OUT)('writes the 1.20 form output', () => {
  setTarget({ minecraft: '1.20.1', loader: LOADER });
  setMods(['minecraft', 'kubejs', 'kjslab', 'jei']);
  const files: Record<string, string> = {};
  const add = (p: string, content: string) => (files[p] = files[p] ? `${files[p]}\n${content}` : content);

  // Rules: every available trigger once, one rule with every action, one with every condition.
  const skipped: string[] = [];
  for (const id of Object.keys(TRIGGERS) as TriggerId[]) {
    if (!triggerAvailable(id)) {
      skipped.push(id);
      continue;
    }
    const target = TRIGGERS[id].target;
    const rule = { ...newRule(id), target: target ? SAMPLE[target] ?? '' : '' };
    add('server_scripts/lab_rules.js', writeRule(rule).code);
  }
  const fill = (a: any) => {
    if ('item' in a) a.item = 'minecraft:stick';
    if ('text' in a) a.text = 'Lab {input} text';
    if ('id' in a && !a.id) a.id = a.kind === 'sound' ? 'minecraft:block.note_block.bell' : a.kind === 'effect' ? 'minecraft:speed' : a.kind === 'summon' ? 'minecraft:pig' : 'minecraft:stone';
    if ('command' in a) a.command = 'say lab';
    if ('stage' in a) a.stage = 'lab_stage';
    if ('name' in a) a.name = 'lab_counter';
    return a;
  };
  add('server_scripts/lab_rules.js', writeRule({ ...newRule('blockRightClicked'), target: 'minecraft:dirt', actions: ACTION_KINDS.map((k) => fill(newAction(k))) }).code);
  const conds = CONDITION_KINDS.map((k) => {
    const c: any = newCondition(k);
    if ('value' in c && typeof c.value === 'string') c.value = k === 'dimension' ? 'minecraft:overworld' : k === 'held' ? 'minecraft:stick' : 'lab_stage';
    if ('name' in c) c.name = 'lab_counter';
    return c;
  });
  add('server_scripts/lab_rules.js', writeRule({ ...newRule('itemRightClicked'), target: 'minecraft:stick', conditions: conds }).code);

  // Startup: tier, creative tabs.
  add('startup_scripts/lab_tiers.js', wrapTier('event', writeTier({ ...newTier('event'), name: 'labtier', values: { ...newTier('event').values, uses: '900', speed: '7', attackDamageBonus: '2', enchantmentValue: '10', repairIngredient: 'minecraft:diamond', incorrectBlocksForDropsTag: 'minecraft:incorrect_for_iron_tool' } }).code));
  for (const op of CREATIVE_OPS) {
    const call = { ...newCreativeCall(op, 'event', op === 'newTab' ? 'kubejs:lab_tab' : 'minecraft:ingredients'), items: ['minecraft:stick'], anchor: 'minecraft:coal', text: 'Lab' };
    add('startup_scripts/lab_creative.js', wrapCreative(call, writeCreative(call).code));
  }

  // Client: viewer, tooltip, F3 lines.
  for (const action of hasFeature('recipeViewer') ? viewerActions() : []) {
    const call = { ...newViewerCall(action, 'event'), ids: [action === 'removeCategories' ? 'minecraft:smelting' : 'minecraft:stick'], lines: ['Lab', 'info'], groupId: 'kubejs:lab_group', title: 'Lab' };
    add('client_scripts/lab_viewer.js', wrapViewer(call, writeViewer(call).code));
  }
  const tooltip = writeTooltip({ receiver: 'event', filter: 'minecraft:stick', lines: [{ text: 'Lab line', color: 'gold' }], conditions: noConditions() }).code;
  add('client_scripts/lab_tooltip.js', tooltip.startsWith('ItemEvents') ? tooltip : `ItemEvents.tooltip(event => {\n  ${tooltip}\n})`);
  add('client_scripts/lab_debug.js', writeDebugLines({ side: 'left', lines: ['Lab line'] }));

  // Server: drops, spawn, compost, replace, tags.
  add('server_scripts/lab_drops.js', writeDrops({ ...newDropsCall('block', 'minecraft:gravel'), tool: 'minecraft:iron_shovel', playerOnly: true, add: [{ item: 'minecraft:flint', count: 2, chance: 0.5 }] }).code);
  add('server_scripts/lab_drops.js', writeDrops({ ...newDropsCall('entity', 'minecraft:zombie'), playerOnly: true, add: [{ item: 'minecraft:bone', count: 1, chance: 1 }] }).code);
  add('server_scripts/lab_spawn.js', writeSpawn({ ...newSpawnCall('block', 'minecraft:creeper'), dimensions: ['minecraft:the_nether'], biomes: ['minecraft:plains'], minY: '0', maxY: '100', minLight: '0', maxLight: '7', reasons: ['NATURAL'] } as any).code);
  add('server_scripts/lab_spawn.js', writeSpawn({ ...newSpawnCall('equip', 'minecraft:zombie'), gear: { headArmorItem: 'minecraft:iron_helmet', chestArmorItem: '', legsArmorItem: '', feetArmorItem: '', mainHandItem: 'minecraft:iron_sword', offHandItem: '' }, maxHealth: '30', chance: 0.5 } as any).code);
  add('server_scripts/lab_small.js', `ServerEvents.compostableRecipes(event => {\n  ${writeCompost({ ...newCompost('event'), items: ['minecraft:stick'] }).code}\n})`);
  add('server_scripts/lab_small.js', `ServerEvents.recipes(event => {\n  ${writeReplace({ ...newReplace('event'), from: 'minecraft:stick', to: 'minecraft:bamboo' }).code}\n})`);
  add('server_scripts/lab_small.js', `ServerEvents.tags('item', event => {\n  ${writeTag({ receiver: 'event', action: 'add', tag: 'kubejs:lab_tag', values: ['minecraft:stick'] }).code}\n})`);

  // Data and assets.
  for (const f of writePainting({ ...newPainting(), id: 'kubejs:lab_painting', width: 2, height: 1, title: 'Lab', author: 'Lab', placeable: true }, { variant: null, placeable: null, lang: null })) add(f.path, f.content);
  for (const f of writeSound({ ...newSound(), id: 'kubejs:lab_song', disc: true, title: 'Lab - Song', seconds: 60, comparator: 5 }, { sounds: null, song: null, script: null })) add(f.path, f.content);
  for (const f of writeTrim({ ...newTrim(), id: 'kubejs:lab_trim', name: 'Lab Material', ingredient: 'minecraft:stick', color: '#33aa55' }, { material: null, tag: null, atlas: null })) add(f.path, f.content);
  add(damageTypePath('kubejs:lab_damage'), writeDamageType({ ...newDamageType(), id: 'kubejs:lab_damage', messageId: 'lab' }, null));
  const adv = { ...newAdvancement(), id: 'kubejs:lab/root', icon: 'minecraft:stick', title: 'Lab', description: 'Lab advancement', background: 'minecraft:textures/block/stone.png' };
  add(advancementPath(adv.id), writeAdvancement(adv, null, { title: true, description: true }));
  const biome = { ...newBiomeChange('removeSpawns'), id: 'kubejs:lab_biome', biomes: '#minecraft:is_forest', ids: ['minecraft:spider'] };
  add(biomeChangePath(biome.id), writeBiomeChange(biome, null));

  // Loot: one table per function and condition, for the server's simulator.
  const tables: Record<string, unknown> = {};
  for (const spec of specsOf('function')) tables[spec.id] = { type: 'minecraft:block', pools: [{ rolls: 1, entries: [{ type: 'minecraft:item', name: 'minecraft:stone', functions: [create(spec)] }] }] };
  for (const spec of specsOf('condition')) tables[spec.id] = { type: 'minecraft:block', pools: [{ rolls: 1, conditions: [create(spec)], entries: [{ type: 'minecraft:item', name: 'minecraft:stone' }] }] };

  for (const [p, content] of Object.entries(files)) {
    const full = path.join(OUT!, p);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content.endsWith('\n') ? content : `${content}\n`);
  }
  fs.writeFileSync(path.join(OUT!, '..', 'lab_loot_tables.json'), JSON.stringify(tables));
  console.log(`wrote ${Object.keys(files).length} files, ${Object.keys(tables).length} loot tables; hidden triggers: ${skipped.join(', ')}`);
});
