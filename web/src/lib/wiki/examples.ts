// Builds the call examples the wiki shows, from the dump alone.

import { hasKey, t } from '../i18n.svelte';
import { shortType, type EventEntry, type RecipeKey, type RecipeType } from './data';

/** What a target is, in words: `ResourceKey<…Block>` → `block`, `String` → `text`. */
export function targetKind(target: string): 'block' | 'item' | 'entity' | 'fluid' | 'id' | 'text' | 'other' {
  const short = shortType(target);
  if (/^ResourceKey<Block>$/.test(short)) return 'block';
  if (/^ResourceKey<Item>$/.test(short)) return 'item';
  if (/^ResourceKey<EntityType/.test(short)) return 'entity';
  if (/^ResourceKey<Fluid>$/.test(short)) return 'fluid';
  if (/^(ResourceKey|ResourceLocation)/.test(short)) return 'id';
  if (short === 'String') return 'text';
  return 'other';
}

const SAMPLE_TARGET: Record<ReturnType<typeof targetKind>, string> = {
  block: "'minecraft:stone'",
  item: "'minecraft:stick'",
  entity: "'minecraft:creeper'",
  fluid: "'minecraft:water'",
  id: "'minecraft:example'",
  text: "'example'",
  other: "'example'",
};

/**
 * What the common events look like in use, so the example does something. `{name}` becomes the
 * quoted text `wiki.ex.<name>`, `//{name}` a comment with it. A target replaces the sample one.
 */
const BODIES: Record<string, { body: string[]; target?: string }> = {
  'BlockEvents.broken': { body: ["if (event.block.id == 'minecraft:diamond_ore') {", '  event.player.tell({diamondFound})', '}'] },
  'BlockEvents.placed': { body: ['//{noTnt}', "if (event.block.id == 'minecraft:tnt') {", '  event.cancel()', '}'] },
  'BlockEvents.rightClicked': { body: ["if (event.block.id == 'minecraft:bell') {", '  event.player.tell({bell})', '}'] },
  'EntityEvents.death': { body: ["if (event.entity.type == 'minecraft:zombie') {", '  event.entity.server.tell({zombieDied})', '}'] },
  'EntityEvents.spawned': { body: ['//{noPhantoms}', "if (event.entity.type == 'minecraft:phantom') {", '  event.cancel()', '}'] },
  'PlayerEvents.loggedIn': { body: ['event.player.tell({welcome})'] },
  'ClientEvents.paintScreen': {
    body: ['//{paintEveryFrame}', '//{paintNoMenus}', 'if (event.inventory) return', 'event.text(Text.of({hudHello}), 4, 4, 0xFFFFFF, true)', '//{paintBox}', 'event.graphics.fill(4, 16, 64, 20, 0x7F00FF00)'],
  },
  'ClientEvents.painterUpdated': { body: ['//{painterUpdated}', 'console.info({painterChanged})'] },
  'ClientEvents.loggedIn': { body: ['//{clientSide}', 'Client.player.tell({clientJoined})'] },
  'ClientEvents.loggedOut': { body: ['//{clientSide}', 'console.info({clientLeft})'] },
  'ClientEvents.tick': { body: ['//{clientTick}', 'if (!Client.player) return', 'if (Client.player.age % 100 != 0) return', 'Client.player.setStatusMessage({clientTickMessage})'] },
  'ClientEvents.atlasSpriteRegistry': {
    target: "'minecraft:blocks'",
    body: ['//{atlasSprite}', "event.register('kubejs:block/glowing_ring')"],
  },
  'StartupEvents.recipeSchemaRegistry': {
    body: [
      '//{schemaTeach}',
      'const Components = event.components',
      "event.namespace('examplemod').registerBasic('grinding',",
      "  Components.get('outputItem')().key('result'),",
      "  Components.get('inputItem')().key('ingredient'),",
      "  Components.get('ticks')().key('time').optional(100)",
      ')',
    ],
  },
  'ServerEvents.specialRecipeSerializers': { body: ['//{specialFlag}', "event.ignoreSpecialFlag('minecraft:crafting_special_mapcloning')"] },
  'ServerEvents.afterRecipes': {
    body: ['//{afterRecipes}', "const count = event.countRecipes({ output: 'minecraft:diamond' })", 'console.info({recipesFound} + count)'],
  },
  'StartupEvents.init': { body: ['//{initRuns}', 'console.info({gameStarting})'] },
  'StartupEvents.postInit': { body: ['//{postInitRuns}', "console.info({itemCount} + Ingredient.of('@minecraft').itemIds.length)"] },
  'ClientEvents.init': { body: ['//{clientInit}', 'console.info({clientStarting})'] },
  'ServerEvents.highPriorityData': {
    body: [
      '//{highData}',
      "event.addJson('kubejs:recipes/gravel_to_flint.json', {",
      "  type: 'minecraft:crafting_shapeless',",
      "  ingredients: [{ item: 'minecraft:gravel' }, { item: 'minecraft:gravel' }],",
      "  result: { item: 'minecraft:flint' }",
      '})',
    ],
  },
  'ServerEvents.lowPriorityData': {
    body: ['//{lowData}', "event.addJson('kubejs:tags/items/shiny.json', { values: ['minecraft:diamond', 'minecraft:emerald'] })"],
  },
  'ClientEvents.highPriorityAssets': {
    body: ['//{highAssets}', "event.add('minecraft:models/item/stick', {", "  parent: 'minecraft:item/handheld',", "  textures: { layer0: 'minecraft:item/blaze_rod' }", '})'],
  },
  'JEIEvents.hideCustom': {
    body: ['//{hideCustom}', "const $VanillaTypes = Java.loadClass('mezz.jei.api.constants.VanillaTypes')", "event.get($VanillaTypes.ITEM_STACK).hide('minecraft:debug_stick')"],
  },
  'ItemEvents.modelProperties': {
    body: ['//{modelProperty}', "event.register('minecraft:compass', 'kubejs:full', (stack, level, entity, seed) => {", '  return entity && entity.health >= entity.maxHealth ? 1 : 0', '})'],
  },
  'PlayerEvents.respawned': { body: ["event.player.give('minecraft:bread')"] },
  'PlayerEvents.chat': { body: ['if (event.message.includes({badWord})) {', '  event.cancel()', '}'] },
  'ItemEvents.rightClicked': { body: ["if (event.item.id == 'minecraft:stick') {", '  event.player.tell({stick})', '}'] },
  'ItemEvents.foodEaten': { body: ["if (event.item.id == 'minecraft:apple') {", '  event.player.heal(4)', '}'] },
  'ItemEvents.pickedUp': { body: ["if (event.item.id == 'minecraft:diamond') {", '  event.player.tell({shiny})', '}'] },
  'ItemEvents.crafted': { body: ["if (event.item.id == 'minecraft:crafting_table') {", '  event.player.tell({crafted})', '}'] },
  'ItemEvents.tooltip': { body: ["event.add('minecraft:diamond', {tooltip})"] },
  'LevelEvents.beforeExplosion': { body: ['//{noExplosions}', 'event.cancel()'] },
  'ServerEvents.loaded': { body: ['event.server.tell({serverReady})'] },
  'ServerEvents.blockLootTables': { body: ["event.addSimpleBlock('minecraft:gravel', 'minecraft:flint')"] },
  'ServerEvents.entityLootTables': { body: ["event.modifyEntity('minecraft:zombie', table => {", "  table.addPool(pool => {", "    pool.addItem('minecraft:diamond')", '  })', '})'] },
  'ServerEvents.recipes': { body: ["event.smelting('minecraft:diamond', 'minecraft:coal_block')"] },
  'ServerEvents.tags': { target: "'item'", body: ["event.add('c:gems', 'minecraft:coal')"] },
  'StartupEvents.registry': { target: "'item'", body: ["event.create('example_item').displayName({itemName})"] },
};

const quote = (text: string) => `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const exampleText = (name: string) => {
  const key = `wiki.ex.${name}`;
  return hasKey(key) ? t(key) : name;
};

/** `ServerEvents.recipes(event => { ... })`, with a sample target where the event takes one. */
export function eventExample(group: string, event: EventEntry): string {
  const known = BODIES[`${group}.${event.name}`];
  const sample = event.target && event.targetRequired ? SAMPLE_TARGET[targetKind(event.target)] : '';
  const target = known?.target ?? sample;
  const lines = known
    ? known.body.map((line) =>
        line.replace(/^(\s*)\/\/\{(\w+)\}$/, (_, indent: string, name: string) => `${indent}// ${exampleText(name)}`).replace(/\{(\w+)\}/g, (_, name: string) => quote(exampleText(name))),
      )
    : [`// ${t('wiki.ex.yourCode')}`];
  if (event.hasResult && !lines.some((line) => line.includes('event.cancel()'))) lines.push(`// ${t('wiki.ex.cancel')}`);
  return `${group}.${event.name}(${target ? `${target}, ` : ''}event => {\n${lines.map((line) => `  ${line}`).join('\n')}\n})`;
}

/** The text that says what an event is for, if there is one. */
export function eventDescription(group: string, name: string): string | undefined {
  const key = `wiki.ev.${group}.${name}`;
  return hasKey(key) ? t(key) : undefined;
}

/** The variant with an optional target, for events that may but need not be narrowed down. */
export function eventTargetExample(group: string, event: EventEntry): string | undefined {
  if (!event.target || event.targetRequired) return undefined;
  return `${group}.${event.name}(${SAMPLE_TARGET[targetKind(event.target)]}, event => {\n  // ${t('wiki.ex.yourCode')}\n})`;
}

/** A value a script could pass for this key, so the example reads like real code. */
export function sampleValue(key: RecipeKey): string {
  const c = key.component;
  if (c.endsWith('[]') || c.startsWith('list')) return `[${sampleValue({ ...key, component: c.replace(/\[\]$/, '') })}]`;
  if (c.startsWith('pattern')) return "{ A: 'minecraft:stick' }";
  if (c.includes('fluid')) return "'minecraft:water'";
  if (c.includes('item_stack') || c === 'item' || c.endsWith(':item')) {
    return key.role === 'output' ? "'minecraft:diamond'" : "'minecraft:coal'";
  }
  if (c.includes('ingredient')) return "'minecraft:coal'";
  if (c.includes('block')) return "'minecraft:stone'";
  if (c.startsWith('ticks')) return '200';
  if (/^(float|double)/.test(c)) return '0.5';
  if (/^(int|long)/.test(c)) return '1';
  if (c.startsWith('boolean')) return 'true';
  if (c.startsWith('string')) return key.names[0] === 'pattern' ? "'AA'" : "'text'";
  return key.names[0];
}

/** One line per constructor: `event.recipes.minecraft.smelting('minecraft:diamond', 'minecraft:coal')`. */
export function recipeExamples(type: RecipeType): string[] {
  const [namespace, path] = type.id.split(':');
  const byName = new Map(type.keys.map((key) => [key.names[0], key]));
  const call = `event.recipes.${namespace}.${path}`;
  if (type.constructors.length === 0) return [`${call}(...)`];
  return type.constructors.map((names) => {
    const args = names.map((name) => {
      const key = byName.get(name);
      return key ? sampleValue(key) : name;
    });
    return `${call}(${args.join(', ')})`;
  });
}

/** The same with key names instead of values: `smelting(result, ingredient)`. */
export function recipeSignatures(type: RecipeType): string[] {
  const path = type.id.split(':')[1];
  return type.constructors.map((names) => `${path}(${names.join(', ')})`);
}
