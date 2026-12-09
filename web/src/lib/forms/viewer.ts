// What JEI or REI show: hide entries, add entries, information pages, groups, and removing
// categories from the viewer only.
//
// KubeJS 6 has no common group for recipe viewers: each has its own events. The form writes JEI's
// (`JEIEvents`, Forge only) or REI's (`REIEvents`), whichever mod the game has, for the actions
// they have; without either the task is hidden. Actions keep the shared names (`removeEntries`, …)
// the editor's event spots use.

import type { Node } from 'acorn';
import { quote, stringOf, stringsOf, type CallSpot } from './calls';
import { legacyViewerOf } from '../target/features';

export const VIEWER_ACTIONS = [
  'removeEntries',
  'removeEntriesCompletely',
  'addEntries',
  'addInformation',
  'groupEntries',
  'removeCategories',
  'removeRecipes',
  'subtypes',
] as const;
export type ViewerAction = (typeof VIEWER_ACTIONS)[number];

type Viewer = 'JEIEvents' | 'REIEvents';
interface ViewerEvent {
  action: ViewerAction;
  /** JEI names items and fluids in the event; REI takes them as the event's target. */
  entryType?: 'item' | 'fluid';
}

/** Every KubeJS 6 JEI and REI event the form reads and writes. */
const EVENTS: Record<string, ViewerEvent> = {
  'JEIEvents.hideItems': { action: 'removeEntries', entryType: 'item' },
  'JEIEvents.hideFluids': { action: 'removeEntries', entryType: 'fluid' },
  'JEIEvents.addItems': { action: 'addEntries', entryType: 'item' },
  'JEIEvents.addFluids': { action: 'addEntries', entryType: 'fluid' },
  'JEIEvents.information': { action: 'addInformation' },
  'JEIEvents.removeCategories': { action: 'removeCategories' },
  'JEIEvents.removeRecipes': { action: 'removeRecipes' },
  'JEIEvents.subtypes': { action: 'subtypes' },
  'REIEvents.hide': { action: 'removeEntries' },
  'REIEvents.add': { action: 'addEntries' },
  'REIEvents.information': { action: 'addInformation' },
  'REIEvents.removeCategories': { action: 'removeCategories' },
  'REIEvents.groupEntries': { action: 'groupEntries' },
  'REIEvents.removeRecipes': { action: 'removeRecipes' },
};
export const VIEWER_EVENTS = Object.keys(EVENTS);

/** The action and entry type of a viewer event at the cursor, `REIEvents.hide('fluid', …)` included. */
export function viewerEventOf(name: string, target: string | null): { action: ViewerAction; entryType: 'item' | 'fluid'; viewer: Viewer } | null {
  const event = EVENTS[name];
  if (!event) return null;
  return { action: event.action, entryType: event.entryType ?? (target === 'fluid' ? 'fluid' : 'item'), viewer: name.startsWith('REI') ? 'REIEvents' : 'JEIEvents' };
}

/** The viewer whose events KubeJS 6 scripts use: REI on Fabric, JEI on Forge. */
export const legacyViewer = () => legacyViewerOf() ?? 'JEIEvents';

/** The actions the viewer has: groups only in REI, subtypes only in JEI; entries are hidden one way. */
export function viewerActions(): ViewerAction[] {
  const rei = legacyViewer() === 'REIEvents';
  return VIEWER_ACTIONS.filter((a) => a !== 'removeEntriesCompletely' && (a !== 'groupEntries' || rei) && (a !== 'subtypes' || !rei));
}

/** Actions on entries take an entry type (item, fluid) as the event's target. */
export const hasEntryType = (action: ViewerAction) => action !== 'removeCategories' && action !== 'removeRecipes' && action !== 'subtypes';

export interface ViewerCall {
  action: ViewerAction;
  receiver: string;
  entryType: 'item' | 'fluid';
  /** Entries, filters (#tag, @mod), category ids or recipe ids. */
  ids: string[];
  /** Information page lines. */
  lines: string[];
  /** Group id and its title. */
  groupId: string;
  title: string;
  /** Recipe removal: the category the recipes are shown in (REI: empty = every category). */
  category: string;
  /** Subtypes: the NBT key that tells items apart; empty = all of their NBT. */
  nbtKey: string;
}

export const newViewerCall = (action: ViewerAction, receiver: string, entryType: 'item' | 'fluid' = 'item'): ViewerCall => ({
  action,
  receiver,
  entryType,
  ids: [''],
  lines: [''],
  groupId: '',
  title: '',
  category: '',
  nbtKey: '',
});

const list = (ids: string[]) => {
  const clean = ids.map((i) => i.trim()).filter(Boolean);
  return clean.length === 1 ? quote(clean[0]) : `[${clean.map(quote).join(', ')}]`;
};

const args = (ids: string[]) => ids.map(quote).join(', ');

/** The call inside the event as KubeJS 6 writes it for JEI or REI, and whether something it needs is missing. */
export function writeViewer(call: ViewerCall): { code: string; missing: boolean } {
  const r = call.receiver;
  const ids = call.ids.map((i) => i.trim()).filter(Boolean);
  const lines = call.lines.filter((l) => l.trim());
  const fluid = call.entryType === 'fluid';
  const rei = legacyViewer() === 'REIEvents';
  const none = ids.length === 0;
  const category = call.category.trim();
  switch (call.action) {
    case 'removeEntries':
    case 'removeEntriesCompletely':
      return { code: `${r}.hide(${list(ids)})`, missing: none };
    case 'addEntries':
      return { code: `${r}.add(${list(ids)})`, missing: none };
    case 'addInformation': {
      // Fluids take one fluid a call. REI shows a title above the text: the first line.
      const text = rei ? `${quote(lines[0] ?? '')}, [${lines.slice(1).map(quote).join(', ')}]` : `[${lines.map(quote).join(', ')}]`;
      const calls = fluid ? ids.map((id) => `${r}.addFluid(${quote(id)}, ${text})`) : [`${r}.addItem(${list(ids)}, ${text})`];
      return { code: calls.join('\n'), missing: none || lines.length === 0 };
    }
    case 'removeCategories':
      return { code: `${r}.remove(${args(ids)})`, missing: none };
    case 'groupEntries': {
      const head = `${quote(call.groupId.trim())}, ${quote(call.title)}`;
      return { code: fluid ? `${r}.groupFluids(${head}, ${args(ids)})` : `${r}.groupItems(${head}, ${list(ids)})`, missing: none || !call.groupId.includes(':') || !rei };
    }
    case 'removeRecipes':
      // JEI needs the category; REI can take recipes out of every category.
      if (rei) return { code: category ? `${r}.remove(${quote(category)}, ${args(ids)})` : `${r}.removeFromAll(${args(ids)})`, missing: none };
      return { code: `${r}.remove(${quote(category)}, [${args(ids)}])`, missing: none || !category.includes(':') };
    case 'subtypes': {
      const key = call.nbtKey.trim();
      return { code: key ? `${r}.useNBTKey(${list(ids)}, ${quote(key)})` : `${r}.useNBT(${list(ids)})`, missing: none || rei };
    }
  }
}

/** The KubeJS 6 event line for the action. */
function legacyHead(call: ViewerCall): string {
  const r = call.receiver;
  const group = legacyViewer();
  const plural = call.entryType === 'fluid' ? 'Fluids' : 'Items';
  switch (call.action) {
    case 'removeEntries':
    case 'removeEntriesCompletely':
      return group === 'REIEvents' ? `REIEvents.hide('${call.entryType}', ${r} => {` : `JEIEvents.hide${plural}(${r} => {`;
    case 'addEntries':
      return group === 'REIEvents' ? `REIEvents.add('${call.entryType}', ${r} => {` : `JEIEvents.add${plural}(${r} => {`;
    case 'addInformation':
      return `${group}.information(${r} => {`;
    default:
      return `${group}.${call.action}(${r} => {`;
  }
}

/** The whole event around a call, for a spot where there is none yet. */
export function wrapViewer(call: ViewerCall, code: string): string {
  return `${legacyHead(call)}\n  ${code.split('\n').join('\n  ')}\n})`;
}

/**
 * Reads a call inside a JEI or REI event, as the form writes it; null if it is something else.
 * `viewer` is the event's group: REI information has a title argument, JEI's does not.
 */
export function readViewer(spot: CallSpot, action: ViewerAction, receiver: string, entryType: 'item' | 'fluid', viewer: Viewer): ViewerCall | null {
  const call = newViewerCall(action, receiver, entryType);
  const a = spot.args as Node[];
  const m = spot.method;
  switch (action) {
    case 'removeEntries':
    case 'removeEntriesCompletely':
    case 'addEntries':
    case 'removeCategories': {
      if (m !== (action === 'addEntries' ? 'add' : action === 'removeCategories' ? 'remove' : 'hide')) return null;
      const ids = stringsOf(a);
      return ids && ids.length > 0 ? { ...call, ids } : null;
    }
    case 'addInformation': {
      if (m !== (entryType === 'fluid' ? 'addFluid' : 'addItem')) return null;
      const ids = a[0] ? stringsOf([a[0]]) : null;
      if (viewer === 'REIEvents') {
        const title = stringOf(a[1]);
        const rest = a.length === 3 ? stringsOf([a[2]]) : null;
        return ids && title !== null && rest ? { ...call, ids, lines: [title, ...rest] } : null;
      }
      const lines = a.length === 2 ? stringsOf([a[1]]) : null;
      return ids && lines ? { ...call, ids, lines } : null;
    }
    case 'groupEntries': {
      if (m !== (entryType === 'fluid' ? 'groupFluids' : 'groupItems') || a.length < 3) return null;
      const groupId = stringOf(a[0]);
      const title = stringOf(a[1]);
      const ids = stringsOf(a.slice(2));
      return groupId !== null && title !== null && ids ? { ...call, groupId, title, ids } : null;
    }
    case 'removeRecipes': {
      if (viewer === 'REIEvents' && m === 'removeFromAll') {
        const ids = stringsOf(a);
        return ids ? { ...call, ids } : null;
      }
      if (m !== 'remove' || a.length < 2) return null;
      const category = stringOf(a[0]);
      const ids = stringsOf(a.slice(1));
      return category !== null && ids ? { ...call, category, ids } : null;
    }
    case 'subtypes': {
      if (m === 'useNBT' && a.length === 1) {
        const ids = stringsOf(a);
        return ids ? { ...call, ids } : null;
      }
      if (m !== 'useNBTKey' || a.length !== 2) return null;
      const ids = stringsOf([a[0]]);
      const nbtKey = stringOf(a[1]);
      return ids && nbtKey !== null ? { ...call, ids, nbtKey } : null;
    }
  }
}
