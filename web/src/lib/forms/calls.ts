// Finding the spot a form works on: the event callback around the cursor (e.g.
// `ServerEvents.tags('item', event => { ... })`) and the call statement in it the cursor is on.

import { parse, type AnyNode, type Node } from 'acorn';
import { insertsInside } from './bodyLine';

const OPTIONS = { ecmaVersion: 'latest', sourceType: 'script', allowReturnOutsideFunction: true } as const;

export interface EventSpot {
  /** `ServerEvents.tags` */
  name: string;
  /** The first argument if it is text, e.g. `item`; null if there is none. */
  target: string | null;
  /** The callback's parameter, e.g. `event`. */
  receiver: string;
}

export interface CallSpot {
  /** The method called on the receiver, e.g. `add`. */
  method: string;
  args: Node[];
  /** Offsets of the call expression, to replace it. */
  start: number;
  end: number;
}

/** The innermost known event around `offset`, and the `receiver.method(...)` statement in it at `offset`. */
export function spotAt(source: string, offset: number, events: string[]): { event: EventSpot | null; call: CallSpot | null } {
  let program;
  try {
    program = parse(source, OPTIONS);
  } catch {
    return { event: null, call: null };
  }
  let event: EventSpot | null = null;
  let call: CallSpot | null = null;
  let inside = false;
  const visit = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach(visit);
    const n = node as AnyNode;
    if (typeof n.start === 'number' && (offset < n.start || offset > n.end)) return;
    if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && !n.callee.computed) {
      const callee = n.callee;
      const name = callee.object.type === 'Identifier' && callee.property.type === 'Identifier' ? `${callee.object.name}.${callee.property.name}` : null;
      const callback = n.arguments[n.arguments.length - 1];
      if (name && events.includes(name) && callback?.type === 'ArrowFunctionExpression' && callback.params[0]?.type === 'Identifier') {
        const first = n.arguments.length === 2 ? n.arguments[0] : null;
        event = {
          name,
          target: first?.type === 'Literal' && typeof first.value === 'string' ? first.value : null,
          receiver: callback.params[0].name,
        };
        inside = insertsInside(source, offset, callback);
        call = null;
      }
    }
    if (n.type === 'ExpressionStatement' && event && n.expression.type === 'CallExpression') {
      const e = n.expression;
      if (
        e.callee.type === 'MemberExpression' &&
        !e.callee.computed &&
        e.callee.object.type === 'Identifier' &&
        e.callee.object.name === (event as EventSpot).receiver &&
        e.callee.property.type === 'Identifier'
      ) {
        call = { method: e.callee.property.name, args: e.arguments as Node[], start: e.start, end: e.end };
      }
    }
    for (const value of Object.values(n)) if (value && typeof value === 'object') visit(value);
  };
  visit(program);
  // New code goes below the cursor's line: on the event's closing line that would be outside it.
  if (!call && !inside) event = null;
  return { event, call };
}

export const quote = (text: string) => `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;

/** The text of a string literal, or null. */
export function stringOf(node: Node | undefined): string | null {
  const n = node as AnyNode | undefined;
  return n?.type === 'Literal' && typeof n.value === 'string' ? n.value : null;
}

/** Strings from `'a'`, `['a', 'b']` or several string arguments; null if anything else is there. */
export function stringsOf(nodes: Node[]): string[] | null {
  const out: string[] = [];
  for (const node of nodes) {
    const n = node as AnyNode;
    if (n.type === 'ArrayExpression') {
      for (const element of n.elements) {
        const text = stringOf(element as Node);
        if (text === null) return null;
        out.push(text);
      }
    } else {
      const text = stringOf(n);
      if (text === null) return null;
      out.push(text);
    }
  }
  return out;
}

/** One value as is, several as a list. */
export const oneOrList = (values: string[]) => (values.length === 1 ? quote(values[0]) : `[${values.map(quote).join(', ')}]`);
