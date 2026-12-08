// Item stacks and recipe results as KubeJS 6 and Minecraft 1.20 write them: stacks as
// `'2x minecraft:stick {display:{Name:"x"}}'` (NBT after a space), recipe JSON results as
// `{"item": …}`.

/** An item stack as a KubeJS string, without quotes. `nbt` is the stack's NBT, if any. */
export function stackString(id: string, count = 1, nbt = ''): string {
  const prefix = count > 1 ? `${count}x ` : '';
  const tail = nbt.trim();
  return tail ? `${prefix}${id} ${tail}` : `${prefix}${id}`;
}

/** `minecraft:stick {...}` → id and the NBT. */
export function splitStack(text: string): { id: string; extra: string } {
  const at = text.indexOf('{');
  return at < 0 ? { id: text.trim(), extra: '' } : { id: text.slice(0, at).trim(), extra: text.slice(at).trim() };
}

/** The item key of a recipe JSON result. */
export const RESULT_KEY = 'item';

/** A recipe JSON result. */
export function resultJson(id: string, count = 1): Record<string, unknown> {
  const out: Record<string, unknown> = { [RESULT_KEY]: id };
  if (count > 1) out.count = count;
  return out;
}

/** The item id of a recipe JSON result; null when it has none. */
export function resultId(json: unknown): string | null {
  if (!json || typeof json !== 'object') return null;
  const item = (json as Record<string, unknown>).item;
  return typeof item === 'string' ? item : null;
}
