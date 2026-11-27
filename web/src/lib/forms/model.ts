// Tag and tooltip forms: reading `event.add('c:gems', 'x')` and `event.add('x', { shift: true },
// [Text.gold('...')])` into the form and writing them back.

import type { AnyNode, Node } from 'acorn';
import type { PickKind } from '../Picker.svelte';
import { oneOrList, quote, stringOf, stringsOf, type CallSpot } from './calls';

// ------------------------------------------------------------ tags

export type TagAction = 'add' | 'remove' | 'removeAll' | 'removeAllTagsFrom';
export const TAG_ACTIONS: TagAction[] = ['add', 'remove', 'removeAll', 'removeAllTagsFrom'];

export interface TagCall {
  receiver: string;
  action: TagAction;
  /** The tag without `#`, e.g. `c:gems`; unused for removeAllTagsFrom. */
  tag: string;
  /** Ids, `#tags`, `@mods`; unused for removeAll. */
  values: string[];
}

/** Which picker list fits a tag event's registry. */
export function tagPickKind(registry: string): PickKind {
  const path = registry.replace(/^minecraft:/, '');
  if (path === 'item' || path === 'block' || path === 'fluid') return path;
  if (path === 'entity_type') return 'entity';
  return 'other';
}

/** Null if the call is not a tag change the form can show. */
export function readTag(call: CallSpot, receiver: string): TagCall | null {
  const action = call.method as TagAction;
  if (!TAG_ACTIONS.includes(action)) return null;
  if (action === 'removeAllTagsFrom') {
    const values = stringsOf(call.args);
    return values ? { receiver, action, tag: '', values } : null;
  }
  const tag = stringOf(call.args[0]);
  if (tag === null) return null;
  if (action === 'removeAll') return call.args.length === 1 ? { receiver, action, tag, values: [] } : null;
  const values = stringsOf(call.args.slice(1));
  return values ? { receiver, action, tag, values } : null;
}

export function writeTag(call: TagCall): { code: string; missing: boolean } {
  const values = call.values.map((v) => v.trim()).filter(Boolean);
  const tag = call.tag.trim().replace(/^#/, '');
  switch (call.action) {
    case 'removeAll':
      return { code: `${call.receiver}.removeAll(${quote(tag)})`, missing: !tag };
    case 'removeAllTagsFrom':
      return { code: `${call.receiver}.removeAllTagsFrom(${values.map(quote).join(', ')})`, missing: values.length === 0 };
    default:
      return { code: `${call.receiver}.${call.action}(${quote(tag)}, ${oneOrList(values)})`, missing: !tag || values.length === 0 };
  }
}

// ------------------------------------------------------------ tooltips

/** Colours of KubeJS' Text helper: Text.gold('...'). */
export const COLORS = [
  'black',
  'darkBlue',
  'darkGreen',
  'darkAqua',
  'darkRed',
  'darkPurple',
  'gold',
  'gray',
  'darkGray',
  'blue',
  'green',
  'aqua',
  'red',
  'lightPurple',
  'yellow',
  'white',
] as const;

/** Conditions for a tooltip line; '' = not checked, or must be held/on ('true') or not ('false'). */
export const CONDITIONS = ['shift', 'ctrl', 'alt', 'advanced', 'creative'] as const;
export type Condition = (typeof CONDITIONS)[number];

export interface TooltipLine {
  text: string;
  /** A Text colour, or '' for plain text. */
  color: string;
}

export interface TooltipCall {
  receiver: string;
  /** Item, `#tag` or `@mod` the lines are added to. */
  filter: string;
  lines: TooltipLine[];
  conditions: Record<Condition, '' | 'true' | 'false'>;
}

export const noConditions = (): Record<Condition, '' | 'true' | 'false'> => ({ shift: '', ctrl: '', alt: '', advanced: '', creative: '' });

function readLine(node: Node): TooltipLine | null {
  const text = stringOf(node);
  if (text !== null) return { text, color: '' };
  const n = node as AnyNode;
  if (
    n.type === 'CallExpression' &&
    n.callee.type === 'MemberExpression' &&
    n.callee.object.type === 'Identifier' &&
    n.callee.object.name === 'Text' &&
    n.callee.property.type === 'Identifier' &&
    n.arguments.length === 1
  ) {
    const inner = stringOf(n.arguments[0] as Node);
    const method = n.callee.property.name;
    if (inner !== null && (method === 'of' || (COLORS as readonly string[]).includes(method))) return { text: inner, color: method === 'of' ? '' : method };
  }
  return null;
}

/** `event.add(filter, [requirements,] text)`; null for anything else. */
export function readTooltip(call: CallSpot, receiver: string): TooltipCall | null {
  if (call.method !== 'add' || call.args.length < 2 || call.args.length > 3) return null;
  const filter = stringOf(call.args[0]);
  if (filter === null) return null;
  const conditions = noConditions();
  if (call.args.length === 3) {
    const req = call.args[1] as AnyNode;
    if (req.type !== 'ObjectExpression') return null;
    for (const p of req.properties) {
      if (p.type !== 'Property' || p.computed || p.key.type !== 'Identifier' || !(CONDITIONS as readonly string[]).includes(p.key.name)) return null;
      if (p.value.type !== 'Literal' || typeof p.value.value !== 'boolean') return null;
      conditions[p.key.name as Condition] = String(p.value.value) as 'true' | 'false';
    }
  }
  const text = call.args[call.args.length - 1] as AnyNode;
  const nodes = text.type === 'ArrayExpression' ? (text.elements as Node[]) : [text as Node];
  const lines: TooltipLine[] = [];
  for (const node of nodes) {
    const line = node ? readLine(node) : null;
    if (!line) return null;
    lines.push(line);
  }
  return { receiver, filter, lines, conditions };
}

export function writeTooltip(call: TooltipCall): { code: string; missing: boolean } {
  const lines = call.lines.filter((l) => l.text.trim() !== '');
  const line = (l: TooltipLine) => (l.color ? `Text.${l.color}(${quote(l.text)})` : quote(l.text));
  const text = lines.length === 1 ? line(lines[0]) : `[${lines.map(line).join(', ')}]`;
  const set = CONDITIONS.filter((c) => call.conditions[c] !== '');
  const req = set.length ? `{ ${set.map((c) => `${c}: ${call.conditions[c]}`).join(', ')} }, ` : '';
  return { code: `${call.receiver}.add(${quote(call.filter.trim())}, ${req}${text})`, missing: !call.filter.trim() || lines.length === 0 };
}
