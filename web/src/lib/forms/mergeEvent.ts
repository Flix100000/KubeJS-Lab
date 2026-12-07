// A second new item, recipe or compost entry used to get its own `StartupEvents.registry('item', …)`
// block, so files grew one wrapper per entry. When the file already has the same event (same name,
// same first argument, same receiver), the new lines join its block instead.
//
// Only plain calls are joined (`event.create(…)…`, `event.shaped(…)`). Code with declarations,
// conditions or a `return` (rules) keeps its own block: joined, a `const` could clash and a
// `return` would skip the code after it.

import { parse, type AnyNode } from 'acorn';

const OPTIONS = { ecmaVersion: 'latest', sourceType: 'script', allowReturnOutsideFunction: true } as const;

interface EventBlock {
  /** Text from the start of the call up to and including the callback's `{`, spaces squeezed. */
  head: string;
  /** Offsets of the callback body's `{` and `}`. */
  open: number;
  close: number;
  /** The statements in the body. */
  body: AnyNode[];
}

const squeeze = (text: string) => text.replace(/\s+/g, '');

function eventBlock(source: string, statement: AnyNode): EventBlock | null {
  if (statement.type !== 'ExpressionStatement' || statement.expression.type !== 'CallExpression') return null;
  const call = statement.expression;
  if (call.callee.type !== 'MemberExpression' || call.callee.object.type !== 'Identifier' || !/Events$/.test(call.callee.object.name)) return null;
  const callback = call.arguments[call.arguments.length - 1];
  if (!callback || callback.type !== 'ArrowFunctionExpression' || callback.body.type !== 'BlockStatement') return null;
  const body = callback.body;
  return { head: squeeze(source.slice(call.start, body.start + 1)), open: body.start, close: body.end - 1, body: body.body as AnyNode[] };
}

/** Where to put the joined lines: the line (1-based) below which they go, and their indent. */
export interface Merge {
  line: number;
  indent: string;
  /** The new block's inner lines, without the block's own indent. */
  code: string;
}

const lineOf = (source: string, offset: number) => source.slice(0, offset).split('\n').length;

/** The spot in `source` where the inner lines of `code` (a whole new event block) can join an existing block, or null. */
export function mergeIntoEvent(source: string, code: string): Merge | null {
  let added;
  let program;
  try {
    added = parse(code, OPTIONS);
    program = parse(source, OPTIONS);
  } catch {
    return null;
  }
  if (added.body.length !== 1) return null;
  const fresh = eventBlock(code, added.body[0] as AnyNode);
  if (!fresh || fresh.body.length === 0 || !fresh.body.every((s) => s.type === 'ExpressionStatement')) return null;
  const blocks = (program.body as AnyNode[]).map((s) => eventBlock(source, s)).filter((b): b is EventBlock => b !== null && b.head === fresh.head);
  const target = blocks[blocks.length - 1];
  if (!target) return null;
  const closeLine = lineOf(source, target.close);
  // A block on one line (`… => {})`) has no line inside to put code on.
  if (closeLine <= lineOf(source, target.open)) return null;
  // The inner lines of the new block, without its indent.
  const inner = code.slice(fresh.open + 1, fresh.close).replace(/^\n/, '').replace(/\n\s*$/, '');
  const lines = inner.split('\n');
  const cut = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^\s*/)![0].length));
  // Indent like the block's statements, or one step deeper than its header.
  const sourceLines = source.split('\n');
  const first = target.body[0];
  const headerIndent = sourceLines[lineOf(source, target.open) - 1].match(/^\s*/)![0];
  const indent = first ? sourceLines[lineOf(source, first.start) - 1].match(/^\s*/)![0] : `${headerIndent}  `;
  // Below the last line that holds something inside the block (skipping blank lines before `}`).
  let line = closeLine - 1;
  while (line > lineOf(source, target.open) && !sourceLines[line - 1].trim()) line--;
  return { line, indent, code: lines.map((l) => l.slice(cut)).join('\n') };
}
