// Drops of blocks and mobs without loot table JSON: `BlockEvents.drops` / `EntityEvents.drops`.
// The form edits a whole event: conditions first (tool, player), then removals, then added drops.
// Lines it does not recognise are kept as written.

import { parse, type AnyNode } from 'acorn';
import { quote } from './calls';

export type DropsKind = 'block' | 'entity';
export const DROPS_EVENTS: Record<DropsKind, string> = { block: 'BlockEvents.drops', entity: 'EntityEvents.drops' };

export interface AddedDrop {
  item: string;
  count: number;
  /** 0 to 1; 1 = always. */
  chance: number;
}

export interface DropsCall {
  kind: DropsKind;
  /** The block or mob; '' = every one. */
  target: string;
  param: string;
  /** Blocks: only with this tool (id or #tag); '' = any. */
  tool: string;
  /** Only when a player broke the block / killed the mob. */
  playerOnly: boolean;
  remove: string[];
  add: AddedDrop[];
  /** Blocks: experience dropped; '' = unchanged. */
  xp: number | '';
  /** Statements the form does not know, as written. */
  extra: string[];
}

export const newDropsCall = (kind: DropsKind, target = ''): DropsCall => ({
  kind,
  target,
  param: 'event',
  tool: '',
  playerOnly: false,
  remove: [''],
  add: [{ item: '', count: 1, chance: 1 }],
  xp: '',
  extra: [],
});

const stack = (d: AddedDrop) => quote(`${d.count > 1 ? `${d.count}x ` : ''}${d.item.trim()}`);

export function writeDrops(call: DropsCall): { code: string; missing: boolean } {
  const e = call.param;
  const lines: string[] = [];
  if (call.kind === 'block' && call.tool.trim()) lines.push(`if (!Ingredient.of(${quote(call.tool.trim())}).test(${e}.tool)) return`);
  if (call.playerOnly) lines.push(call.kind === 'block' ? `if (!${e}.player) return` : `if (!${e}.source.player) return`);
  for (const id of call.remove.map((r) => r.trim()).filter(Boolean)) {
    lines.push(call.kind === 'block' ? `${e}.removeItem(${quote(id)})` : `${e}.drops.removeIf(drop => drop.item.id === ${quote(id)})`);
  }
  for (const d of call.add.filter((d) => d.item.trim())) {
    const chance = Math.max(0, Math.min(1, d.chance));
    if (call.kind === 'entity') lines.push(chance < 1 ? `${e}.addDrop(${stack(d)}, ${chance})` : `${e}.addDrop(${stack(d)})`);
    else lines.push(chance < 1 ? `if (Math.random() < ${chance}) ${e}.addItem(${stack(d)})` : `${e}.addItem(${stack(d)})`);
  }
  if (call.kind === 'block' && call.xp !== '') lines.push(`${e}.xp = ${call.xp}`);
  lines.push(...call.extra);
  const head = call.target.trim() ? `${DROPS_EVENTS[call.kind]}(${quote(call.target.trim())}, ${e} => {` : `${DROPS_EVENTS[call.kind]}(${e} => {`;
  const missing = lines.length === 0 || (call.add.every((d) => !d.item.trim()) && call.remove.every((r) => !r.trim()) && call.xp === '');
  return { code: `${head}\n${lines.map((l) => `  ${l}`).join('\n')}\n})`, missing };
}

/** The drops event around `offset`: where it is and what it holds; null if the cursor is in none. */
export function dropsAt(source: string, offset: number): { start: number; end: number; call: DropsCall } | null {
  let program;
  try {
    program = parse(source, { ecmaVersion: 'latest', sourceType: 'script', allowReturnOutsideFunction: true });
  } catch {
    return null;
  }
  for (const statement of program.body as AnyNode[]) {
    if (statement.type !== 'ExpressionStatement' || offset < statement.start || offset > statement.end) continue;
    const c = statement.expression;
    if (c.type !== 'CallExpression' || c.callee.type !== 'MemberExpression') continue;
    const name = `${(c.callee.object as AnyNode).type === 'Identifier' ? (c.callee.object as { name: string }).name : ''}.${(c.callee.property as { name?: string }).name}`;
    const kind = (Object.keys(DROPS_EVENTS) as DropsKind[]).find((k) => DROPS_EVENTS[k] === name);
    if (!kind) continue;
    const args = c.arguments as AnyNode[];
    const callback = args[args.length - 1];
    const target = args.length === 2 && args[0].type === 'Literal' && typeof args[0].value === 'string' ? args[0].value : '';
    if (!callback || (callback.type !== 'ArrowFunctionExpression' && callback.type !== 'FunctionExpression') || callback.body.type !== 'BlockStatement') return null;
    const param = callback.params[0]?.type === 'Identifier' ? callback.params[0].name : 'event';
    const call: DropsCall = { ...newDropsCall(kind, target), param, remove: [], add: [] };
    for (const s of callback.body.body as AnyNode[]) {
      const text = source.slice(s.start, s.end).replace(/;$/, '').trim();
      if (!readLine(text, call)) call.extra.push(text);
    }
    if (call.remove.length === 0) call.remove.push('');
    if (call.add.length === 0) call.add.push({ item: '', count: 1, chance: 1 });
    return { start: statement.start, end: statement.end, call };
  }
  return null;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const STR = `'((?:[^'\\\\]|\\\\.)*)'`;

function parseStack(text: string): { item: string; count: number } {
  const m = text.match(/^(\d+)x\s+(.+)$/);
  return m ? { item: m[2], count: Number(m[1]) } : { item: text, count: 1 };
}

/** Takes one line the form writes; false if it is something else. */
function readLine(text: string, call: DropsCall): boolean {
  const e = esc(call.param);
  let m: RegExpMatchArray | null;
  if ((m = text.match(new RegExp(`^if \\(!Ingredient\\.of\\(${STR}\\)\\.test\\(${e}\\.tool\\)\\) return$`))) && call.kind === 'block') {
    call.tool = m[1];
    return true;
  }
  if (text === (call.kind === 'block' ? `if (!${call.param}.player) return` : `if (!${call.param}.source.player) return`)) {
    call.playerOnly = true;
    return true;
  }
  if (call.kind === 'block' && (m = text.match(new RegExp(`^${e}\\.removeItem\\(${STR}\\)$`)))) {
    call.remove.push(m[1]);
    return true;
  }
  if (call.kind === 'entity' && (m = text.match(new RegExp(`^${e}\\.drops\\.removeIf\\(drop => drop\\.item\\.id === ${STR}\\)$`)))) {
    call.remove.push(m[1]);
    return true;
  }
  if (call.kind === 'block' && (m = text.match(new RegExp(`^(?:if \\(Math\\.random\\(\\) < ([\\d.]+)\\) )?${e}\\.addItem\\(${STR}\\)$`)))) {
    call.add.push({ ...parseStack(m[2]), chance: m[1] ? Number(m[1]) : 1 });
    return true;
  }
  if (call.kind === 'entity' && (m = text.match(new RegExp(`^${e}\\.addDrop\\(${STR}(?:, ([\\d.]+))?\\)$`)))) {
    call.add.push({ ...parseStack(m[1]), chance: m[2] ? Number(m[2]) : 1 });
    return true;
  }
  if (call.kind === 'block' && (m = text.match(new RegExp(`^${e}\\.xp = (\\d+)$`)))) {
    call.xp = Number(m[1]);
    return true;
  }
  return false;
}
