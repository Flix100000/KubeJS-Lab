// Builds the call examples the wiki shows, from the dump alone.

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

/** `ServerEvents.recipes(event => { ... })`, with a sample target where the event takes one. */
export function eventExample(group: string, event: EventEntry): string {
  const target = event.target && event.targetRequired ? `${SAMPLE_TARGET[targetKind(event.target)]}, ` : '';
  const result = event.hasResult ? '\n  // event.cancel() stops what would happen next' : '';
  return `${group}.${event.name}(${target}event => {\n  // ...${result}\n})`;
}

/** The variant with an optional target, for events that may but need not be narrowed down. */
export function eventTargetExample(group: string, event: EventEntry): string | undefined {
  if (!event.target || event.targetRequired) return undefined;
  return `${group}.${event.name}(${SAMPLE_TARGET[targetKind(event.target)]}, event => {\n  // ...\n})`;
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
