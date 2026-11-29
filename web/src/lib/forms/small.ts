// Two small server changes with a form each: what the composter takes (`ServerEvents.compostableRecipes`)
// and swapping an ingredient or result in many recipes at once (`event.replaceInput/replaceOutput`).

import type { Node } from 'acorn';
import { quote, stringOf, stringsOf, type CallSpot } from './calls';

export const COMPOST_EVENT = 'ServerEvents.compostableRecipes';
export const RECIPES_EVENT = 'ServerEvents.recipes';

export interface CompostCall {
  op: 'add' | 'remove';
  receiver: string;
  items: string[];
  /** 0 to 1: how likely one item raises the composter's level. */
  chance: number;
}

export const newCompost = (receiver: string): CompostCall => ({ op: 'add', receiver, items: [''], chance: 0.65 });

const list = (ids: string[]) => {
  const clean = ids.map((i) => i.trim()).filter(Boolean);
  return clean.length === 1 ? quote(clean[0]) : `[${clean.map(quote).join(', ')}]`;
};

export function writeCompost(call: CompostCall): { code: string; missing: boolean } {
  const items = call.items.map((i) => i.trim()).filter(Boolean);
  const code = call.op === 'add' ? `${call.receiver}.add(${list(items)}, ${Math.max(0, Math.min(1, call.chance))})` : `${call.receiver}.remove(${list(items)})`;
  return { code, missing: items.length === 0 };
}

export function readCompost(spot: CallSpot, receiver: string): CompostCall | null {
  const args = spot.args as Node[];
  if (spot.method === 'remove' && args.length === 1) {
    const items = stringsOf(args);
    return items ? { ...newCompost(receiver), op: 'remove', items } : null;
  }
  if (spot.method === 'add' && args.length === 2) {
    const items = stringsOf([args[0]]);
    const n = args[1] as { type: string; value?: unknown };
    if (!items || n.type !== 'Literal' || typeof n.value !== 'number') return null;
    return { ...newCompost(receiver), items, chance: n.value };
  }
  return null;
}

// ------------------------------------------------------------ replace

export type ReplaceFilter = 'all' | 'mod' | 'output' | 'type' | 'id';
export const REPLACE_FILTERS: ReplaceFilter[] = ['all', 'mod', 'output', 'type', 'id'];

export interface ReplaceCall {
  op: 'replaceInput' | 'replaceOutput';
  receiver: string;
  filter: ReplaceFilter;
  /** What the filter matches: a mod id, an output item, a recipe type or a recipe id. */
  filterValue: string;
  from: string;
  to: string;
}

export const newReplace = (receiver: string): ReplaceCall => ({ op: 'replaceInput', receiver, filter: 'all', filterValue: '', from: '', to: '' });

export function writeReplace(call: ReplaceCall): { code: string; missing: boolean } {
  const filter = call.filter === 'all' ? '{}' : `{ ${call.filter}: ${quote(call.filterValue.trim())} }`;
  const code = `${call.receiver}.${call.op}(${filter}, ${quote(call.from.trim())}, ${quote(call.to.trim())})`;
  return { code, missing: !call.from.trim() || !call.to.trim() || (call.filter !== 'all' && !call.filterValue.trim()) };
}

export function readReplace(spot: CallSpot, receiver: string): ReplaceCall | null {
  if (spot.method !== 'replaceInput' && spot.method !== 'replaceOutput') return null;
  const args = spot.args as Node[];
  if (args.length !== 3) return null;
  const from = stringOf(args[1]);
  const to = stringOf(args[2]);
  const f = args[0] as { type: string; properties?: { key: { name?: string; value?: string }; value: Node }[] };
  if (from === null || to === null || f.type !== 'ObjectExpression' || !f.properties) return null;
  const call: ReplaceCall = { ...newReplace(receiver), op: spot.method, from, to };
  if (f.properties.length === 0) return call;
  if (f.properties.length !== 1) return null;
  const key = f.properties[0].key.name ?? f.properties[0].key.value;
  const value = stringOf(f.properties[0].value);
  if (!key || value === null || !REPLACE_FILTERS.includes(key as ReplaceFilter)) return null;
  return { ...call, filter: key as ReplaceFilter, filterValue: value };
}

/** The event written around a call where the cursor is in none. */
export const wrapEvent = (event: string, receiver: string, code: string) => `${event}(${receiver} => {\n  ${code}\n})`;
