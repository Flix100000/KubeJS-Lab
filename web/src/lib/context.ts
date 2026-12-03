// Works out what kind of id fits at the cursor, so suggestions and the picker show the right list:
// block ids in BlockEvents.broken('…'), fluids where a recipe wants a FluidStack, recipe ids in
// event.remove({ id: '…' }), and so on.

import { monaco } from './monaco';
import { registryOfType } from './registryHints';

/** `registry:minecraft:mob_effect` is an id from a registry of its own: an effect, a sound, a biome … */
export type IdKind = 'item' | 'ingredient' | 'block' | 'fluid' | 'entity' | 'recipe' | 'loot' | `registry:${string}`;

/** The registry of such a kind, or null for the others. */
export const registryOfKind = (kind: IdKind | null): string | null => (kind?.startsWith('registry:') ? kind.slice('registry:'.length) : null);

/** Object keys whose value names a known kind of thing, as KubeJS filters and recipes use them. */
const KEYS: Record<string, IdKind> = {
  id: 'recipe',
  output: 'ingredient',
  input: 'ingredient',
  result: 'item',
  item: 'item',
  ingredient: 'ingredient',
  fluid: 'fluid',
  block: 'block',
  entity: 'entity',
  effect: 'registry:minecraft:mob_effect',
  potion: 'registry:minecraft:potion',
  sound: 'registry:minecraft:sound_event',
  particle: 'registry:minecraft:particle_type',
  biome: 'registry:minecraft:worldgen/biome',
  dimension: 'registry:minecraft:dimension',
};

/**
 * Reads a parameter type as the generated declarations write it. The id aliases come from event
 * targets; the class names are the types Rhino builds from strings (see ValueKinds on the server).
 */
export function kindOfType(type: string): IdKind | null {
  if (type.includes('$BlockId')) return 'block';
  if (type.includes('$ItemId')) return 'item';
  if (type.includes('$FluidId')) return 'fluid';
  if (type.includes('$EntityId')) return 'entity';
  if (/\b(SizedIngredient|Ingredient|ItemPredicate)\b/.test(type)) return 'ingredient';
  if (/\b(FluidStack|FluidIngredient|SizedFluidIngredient|Fluid)\b/.test(type)) return 'fluid';
  if (/\b(ItemStack|ItemLike|Item)\b/.test(type)) return 'item';
  if (/\b(BlockStatePredicate|BlockState|Block)\b/.test(type)) return 'block';
  if (/\bEntityType\b/.test(type)) return 'entity';
  const registry = registryOfType(type);
  return registry ? `registry:${registry}` : null;
}

/** The key in front of a string, as in `{ id: '` → id. */
export function keyBefore(textBeforeString: string): string | null {
  const match = textBeforeString.match(/([A-Za-z_$][\w$]*)\s*:\s*$/);
  return match ? match[1] : null;
}

/**
 * What fits at this position, or null if nothing says. Asks the checker for the parameter the
 * cursor is in; falls back on the object key in front of the string.
 *
 * @param stringStart 0-based column of the opening quote, when the cursor is inside a string
 */
export async function expectedKind(
  model: monaco.editor.ITextModel,
  position: monaco.Position,
  stringStart?: number,
): Promise<IdKind | null> {
  const line = model.getLineContent(position.lineNumber);
  const before = line.slice(0, stringStart ?? position.column - 1);
  const key = keyBefore(before);
  if (key && KEYS[key]) return KEYS[key];
  if (key) return null; // Some other key: no guess beats a wrong one.

  try {
    const getWorker = await monaco.typescript.getJavaScriptWorker();
    const worker = await getWorker(model.uri);
    const help = await worker.getSignatureHelpItems(model.uri.toString(), model.getOffsetAt(position), {});
    if (!help || help.items.length === 0) return null;
    const item = help.items[help.selectedItemIndex] ?? help.items[0];
    const parameter = item.parameters[help.argumentIndex];
    if (!parameter) return null;
    return kindOfType(parameter.displayParts.map((part: { text: string }) => part.text).join(''));
  } catch {
    return null; // The checker is busy or not there (e.g. a JSON file): no hint.
  }
}
