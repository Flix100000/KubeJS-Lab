// Code and JSON whose shape changed between the games. KubeJS 7 writes items as
// `'2x minecraft:stick[custom_name="x"]'` (data components); KubeJS 6 as
// `'2x minecraft:stick {display:{Name:"x"}}'` (NBT). Recipe JSON results are `{"id": …}` on 1.21
// and `{"item": …}` on 1.20.
import { getTarget, isLegacy, type Target } from './index';

/** An item stack as a KubeJS string, without quotes. `extra` is the stack's components or NBT. */
export function stackString(id: string, count = 1, extra = '', t: Target = getTarget()): string {
  const prefix = count > 1 ? `${count}x ` : '';
  const tail = extra.trim();
  if (!tail) return `${prefix}${id}`;
  return isLegacy(t) ? `${prefix}${id} ${tail}` : `${prefix}${id}${tail}`;
}

/**
 * `minecraft:stick[...]` or `minecraft:stick {...}` → id and the rest. Reads both games' forms, so
 * pasted code from the other game still opens.
 */
export function splitStack(text: string): { id: string; extra: string } {
  const at = text.search(/[[{]/);
  return at < 0 ? { id: text.trim(), extra: '' } : { id: text.slice(0, at).trim(), extra: text.slice(at).trim() };
}

/** Whether a stack's extra part is NBT (`{...}`) rather than data components (`[...]`). */
export const isNbt = (extra: string) => extra.trim().startsWith('{');

/** The item key of a recipe JSON result. */
export const resultKey = (t: Target = getTarget()) => (isLegacy(t) ? 'item' : 'id');

/** A recipe JSON result for the target. */
export function resultJson(id: string, count = 1, t: Target = getTarget()): Record<string, unknown> {
  const out: Record<string, unknown> = { [resultKey(t)]: id };
  if (count > 1) out.count = count;
  return out;
}

/** The item id of a recipe JSON result in either game's form; null when it has none. */
export function resultId(json: unknown): string | null {
  if (!json || typeof json !== 'object') return null;
  const o = json as Record<string, unknown>;
  const id = typeof o.id === 'string' ? o.id : typeof o.item === 'string' ? o.item : null;
  return id;
}
