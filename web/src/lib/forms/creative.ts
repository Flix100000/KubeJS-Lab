// Creative tabs: put items into a tab, take them out, change its icon or name
// (`StartupEvents.modifyCreativeTab`), or make a new tab (`StartupEvents.registry('creative_mode_tab')`).

import type { Node } from 'acorn';
import { quote, stringOf, stringsOf, type CallSpot } from './calls';
import { isLegacy } from '../target';

/** KubeJS 6 calls removeFromSearch `removeSearch`. */
const methodOf = (op: CreativeOp) => (op === 'removeFromSearch' && isLegacy() ? 'removeSearch' : op);

export const CREATIVE_EVENT = 'StartupEvents.modifyCreativeTab';

export const CREATIVE_OPS = ['add', 'addBefore', 'addAfter', 'remove', 'removeFromSearch', 'setIcon', 'setDisplayName', 'newTab'] as const;
export type CreativeOp = (typeof CREATIVE_OPS)[number];

export interface CreativeCall {
  op: CreativeOp;
  receiver: string;
  /** The tab changed, e.g. minecraft:building_blocks; for a new tab its id. */
  tab: string;
  /** For addBefore / addAfter: the item the new ones go next to. */
  anchor: string;
  /** Items to add or remove (ids, #tags, @mods for removing), or the icon (first). */
  items: string[];
  /** Display name (setDisplayName, new tab). */
  text: string;
}

export const newCreativeCall = (op: CreativeOp, receiver: string, tab = ''): CreativeCall => ({ op, receiver, tab, anchor: '', items: [''], text: '' });

const list = (ids: string[]) => {
  const clean = ids.map((i) => i.trim()).filter(Boolean);
  return clean.length === 1 ? quote(clean[0]) : `[${clean.map(quote).join(', ')}]`;
};

export function writeCreative(call: CreativeCall): { code: string; missing: boolean } {
  const r = call.receiver;
  const items = call.items.map((i) => i.trim()).filter(Boolean);
  switch (call.op) {
    case 'add':
    case 'remove':
    case 'removeFromSearch':
      return { code: `${r}.${methodOf(call.op)}(${list(items)})`, missing: items.length === 0 };
    case 'addBefore':
    case 'addAfter':
      return { code: `${r}.${call.op}(${quote(call.anchor.trim())}, ${list(items)})`, missing: items.length === 0 || !call.anchor.trim() };
    case 'setIcon':
      return { code: `${r}.setIcon(${quote(items[0] ?? '')})`, missing: items.length === 0 };
    case 'setDisplayName':
      return { code: `${r}.setDisplayName(${quote(call.text)})`, missing: !call.text.trim() };
    case 'newTab': {
      // Icon and content are suppliers: the game asks for them when the tab is shown.
      // Chained calls one step deeper than the create; the event wrapper indents them once more.
      const icon = items[0] ? `\n  .icon(() => Item.of(${quote(items[0])}))` : '';
      const content = items.length ? `\n  .content(() => [${items.map(quote).join(', ')}])` : '';
      const name = call.text.trim() ? `\n  .displayName(${quote(call.text)})` : '';
      return { code: `${r}.create(${quote(call.tab.trim())})${name}${icon}${content}`, missing: !call.tab.includes(':') || items.length === 0 };
    }
  }
}

/** The event around a call where the cursor is outside any. */
export function wrapCreative(call: CreativeCall, code: string): string {
  if (call.op === 'newTab') return `StartupEvents.registry('creative_mode_tab', ${call.receiver} => {\n  ${code.split('\n').join('\n  ')}\n})`;
  return `${CREATIVE_EVENT}(${quote(call.tab.trim())}, ${call.receiver} => {\n  ${code}\n})`;
}

/** Reads a call inside modifyCreativeTab; null if it is something else. */
export function readCreative(spot: CallSpot, receiver: string, tab: string | null): CreativeCall | null {
  const op = (spot.method === 'removeSearch' ? 'removeFromSearch' : spot.method) as CreativeOp;
  if (!CREATIVE_OPS.includes(op) || op === 'newTab') return null;
  const call = newCreativeCall(op, receiver, tab ?? '');
  const args = spot.args as Node[];
  if (op === 'setDisplayName') {
    const text = args.length === 1 ? stringOf(args[0]) : null;
    return text === null ? null : { ...call, text };
  }
  if (op === 'setIcon') {
    const icon = args.length === 1 ? stringOf(args[0]) : null;
    return icon === null ? null : { ...call, items: [icon] };
  }
  if (op === 'addBefore' || op === 'addAfter') {
    if (args.length !== 2) return null;
    const anchor = stringOf(args[0]);
    const items = stringsOf([args[1]]);
    return anchor === null || !items ? null : { ...call, anchor, items };
  }
  if (args.length !== 1) return null;
  const items = stringsOf(args);
  return items ? { ...call, items } : null;
}
