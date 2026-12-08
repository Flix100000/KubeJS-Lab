// What JEI / EMI / REI show, through KubeJS' RecipeViewerEvents: hide entries, add entries,
// information pages, groups, and removing categories or recipes from the viewer only.
//
// KubeJS 6 (Minecraft 1.20) has no common group: each viewer has its own events. The form writes
// JEI's (`JEIEvents`, Forge only) or REI's (`REIEvents`), whichever mod the game has, for the
// actions they have; without either the task is hidden.

import type { Node } from 'acorn';
import { quote, stringOf, stringsOf, type CallSpot } from './calls';
import { isLegacy } from '../target';
import { legacyViewerOf } from '../target/features';

export const VIEWER_ACTIONS = [
  'removeEntries',
  'removeEntriesCompletely',
  'addEntries',
  'addInformation',
  'groupEntries',
  'removeCategories',
  'removeRecipes',
] as const;
export type ViewerAction = (typeof VIEWER_ACTIONS)[number];

export const VIEWER_EVENT = (action: ViewerAction) => `RecipeViewerEvents.${action}`;
export const VIEWER_EVENTS = VIEWER_ACTIONS.map(VIEWER_EVENT);

/** The viewer whose events KubeJS 6 scripts use: REI on Fabric, JEI on Forge. */
export const legacyViewer = () => legacyViewerOf() ?? 'JEIEvents';

/**
 * The actions the target can write. KubeJS 6 cannot take single recipes out of a viewer, hides
 * entries one way only, and has groups for REI alone.
 */
export function viewerActions(): ViewerAction[] {
  if (!isLegacy()) return [...VIEWER_ACTIONS];
  return VIEWER_ACTIONS.filter((a) => a !== 'removeRecipes' && a !== 'removeEntriesCompletely' && (a !== 'groupEntries' || legacyViewer() === 'REIEvents'));
}

/** Actions on entries take an entry type (item, fluid) as the event's target. */
export const hasEntryType = (action: ViewerAction) => action !== 'removeCategories' && action !== 'removeRecipes';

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
}

export const newViewerCall = (action: ViewerAction, receiver: string, entryType: 'item' | 'fluid' = 'item'): ViewerCall => ({
  action,
  receiver,
  entryType,
  ids: [''],
  lines: [''],
  groupId: '',
  title: '',
});

const list = (ids: string[]) => {
  const clean = ids.map((i) => i.trim()).filter(Boolean);
  return clean.length === 1 ? quote(clean[0]) : `[${clean.map(quote).join(', ')}]`;
};

/** The call inside the event, and whether something it needs is missing. */
export function writeViewer(call: ViewerCall): { code: string; missing: boolean } {
  const r = call.receiver;
  const ids = call.ids.map((i) => i.trim()).filter(Boolean);
  const lines = call.lines.filter((l) => l.trim());
  if (isLegacy()) return writeLegacy(call, ids, lines);
  switch (call.action) {
    case 'removeEntries':
    case 'removeEntriesCompletely':
    case 'removeCategories':
    case 'removeRecipes':
      return { code: `${r}.remove(${list(ids)})`, missing: ids.length === 0 };
    case 'addEntries':
      return { code: `${r}.add(${list(ids)})`, missing: ids.length === 0 };
    case 'addInformation':
      return { code: `${r}.add(${list(ids)}, [${lines.map(quote).join(', ')}])`, missing: ids.length === 0 || lines.length === 0 };
    case 'groupEntries':
      return { code: `${r}.group(${list(ids)}, ${quote(call.groupId.trim())}, ${quote(call.title)})`, missing: ids.length === 0 || !call.groupId.includes(':') };
  }
}

const args = (ids: string[]) => ids.map(quote).join(', ');

/** The call as KubeJS 6 writes it for JEI or REI. */
function writeLegacy(call: ViewerCall, ids: string[], lines: string[]): { code: string; missing: boolean } {
  const r = call.receiver;
  const fluid = call.entryType === 'fluid';
  const rei = legacyViewer() === 'REIEvents';
  const none = ids.length === 0;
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
      return { code: '', missing: true };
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
    case 'groupEntries':
      return `${group}.groupEntries(${r} => {`;
    default:
      return `${group}.${call.action}(${r} => {`;
  }
}

/** The whole event around a call, for a spot where there is none yet. */
export function wrapViewer(call: ViewerCall, code: string): string {
  if (isLegacy()) return `${legacyHead(call)}\n  ${code.split('\n').join('\n  ')}\n})`;
  const head = hasEntryType(call.action) ? `${VIEWER_EVENT(call.action)}('${call.entryType}', ${call.receiver} => {` : `${VIEWER_EVENT(call.action)}(${call.receiver} => {`;
  return `${head}\n  ${code}\n})`;
}

/** Reads a call inside a RecipeViewerEvents event; null if it is something else. */
export function readViewer(spot: CallSpot, action: ViewerAction, receiver: string, target: string | null): ViewerCall | null {
  const call = newViewerCall(action, receiver, target === 'fluid' ? 'fluid' : 'item');
  const args = spot.args as Node[];
  const expected = action === 'groupEntries' ? 'group' : action === 'addEntries' || action === 'addInformation' ? 'add' : 'remove';
  if (spot.method !== expected) return null;
  if (action === 'addInformation') {
    if (args.length !== 2) return null;
    const ids = stringsOf([args[0]]);
    const lines = stringsOf([args[1]]);
    if (!ids || !lines) return null;
    return { ...call, ids, lines };
  }
  if (action === 'groupEntries') {
    if (args.length !== 3) return null;
    const ids = stringsOf([args[0]]);
    const groupId = stringOf(args[1]);
    const title = stringOf(args[2]);
    if (!ids || groupId === null || title === null) return null;
    return { ...call, ids, groupId, title };
  }
  const ids = stringsOf(args);
  return ids ? { ...call, ids } : null;
}
