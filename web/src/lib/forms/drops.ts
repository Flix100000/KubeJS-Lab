// Extra drops of blocks and mobs without loot table JSON. KubeJS 6 has no drops events, so the
// form changes the loot table in a script (`ServerEvents.blockLootTables` / `entityLootTables`,
// `modifyBlock` / `modifyEntity`): each added drop is a pool of its own, with the chance, tool and
// player as the pool's conditions. Lines the form does not recognise are kept as written. A loot
// table change cannot take out a single drop or change experience, so the form does not offer that.

import { parse, type AnyNode } from 'acorn';
import { quote } from './calls';

export type DropsKind = 'block' | 'entity';
/** The loot table events and the call that changes one table. */
export const DROPS_EVENTS: Record<DropsKind, string> = { block: 'ServerEvents.blockLootTables', entity: 'ServerEvents.entityLootTables' };
const MODIFY: Record<DropsKind, string> = { block: 'modifyBlock', entity: 'modifyEntity' };
/** Pool conditions the form writes. */
const BY_PLAYER_BLOCK = "pool.addCondition({ condition: 'minecraft:entity_properties', entity: 'this', predicate: { type: 'minecraft:player' } })";
const BY_PLAYER_ENTITY = 'pool.killedByPlayer()';
const toolCondition = (tool: string) =>
  `pool.addCondition({ condition: 'minecraft:match_tool', predicate: ${tool.startsWith('#') ? `{ tag: ${quote(tool.slice(1))} }` : `{ items: [${quote(tool)}] }`} })`;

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
  add: AddedDrop[];
  /** Statements the form does not know, as written. */
  extra: string[];
}

export const newDropsCall = (kind: DropsKind, target = ''): DropsCall => ({
  kind,
  target,
  param: 'event',
  tool: '',
  playerOnly: false,
  add: [{ item: '', count: 1, chance: 1 }],
  extra: [],
});

const stack = (d: AddedDrop) => quote(`${d.count > 1 ? `${d.count}x ` : ''}${d.item.trim()}`);

/** The drops as a loot table change: a pool per added drop. */
export function writeDrops(call: DropsCall): { code: string; missing: boolean } {
  const e = call.param;
  const adds = call.add.filter((d) => d.item.trim());
  const body: string[] = [];
  for (const d of adds) {
    const chance = Math.max(0, Math.min(1, d.chance));
    const pool = [`pool.addItem(${stack(d)})`];
    if (chance < 1) pool.push(`pool.randomChance(${chance})`);
    if (call.kind === 'block' && call.tool.trim()) pool.push(toolCondition(call.tool.trim()));
    if (call.playerOnly) pool.push(call.kind === 'block' ? BY_PLAYER_BLOCK : BY_PLAYER_ENTITY);
    body.push('table.addPool(pool => {', ...pool.map((l) => `  ${l}`), '})');
  }
  body.push(...call.extra);
  const code = [
    `${DROPS_EVENTS[call.kind]}(${e} => {`,
    `  ${e}.${MODIFY[call.kind]}(${quote(call.target.trim())}, table => {`,
    ...body.map((l) => `    ${l}`),
    '  })',
    '})',
  ].join('\n');
  return { code, missing: !call.target.trim() || adds.length === 0 };
}

/** Reads a loot table change back; null when it holds more than the form writes around it. */
function readDrops(kind: DropsKind, callback: AnyNode, source: string): DropsCall | null {
  if ((callback.type !== 'ArrowFunctionExpression' && callback.type !== 'FunctionExpression') || callback.body.type !== 'BlockStatement') return null;
  const param = callback.params[0]?.type === 'Identifier' ? callback.params[0].name : 'event';
  const statements = callback.body.body as AnyNode[];
  if (statements.length !== 1 || statements[0].type !== 'ExpressionStatement') return null;
  const modify = statements[0].expression;
  if (modify.type !== 'CallExpression' || modify.callee.type !== 'MemberExpression' || (modify.callee.property as { name?: string }).name !== MODIFY[kind]) return null;
  const [target, inner] = modify.arguments as AnyNode[];
  if (target?.type !== 'Literal' || typeof target.value !== 'string' || !inner) return null;
  if ((inner.type !== 'ArrowFunctionExpression' && inner.type !== 'FunctionExpression') || inner.body.type !== 'BlockStatement') return null;
  const call: DropsCall = { ...newDropsCall(kind, target.value), param, add: [] };
  for (const s of inner.body.body as AnyNode[]) {
    const text = source.slice(s.start, s.end).replace(/;$/, '').trim();
    if (!readPool(text, call)) call.extra.push(text);
  }
  if (call.add.length === 0) call.add.push({ item: '', count: 1, chance: 1 });
  return call;
}

/** Takes one `table.addPool(pool => { … })` the form writes; false if it is something else. */
function readPool(text: string, call: DropsCall): boolean {
  const m = text.match(/^table\.addPool\(pool => \{\n([\s\S]*)\n\s*\}\)$/);
  if (!m) return false;
  const drop: AddedDrop = { item: '', count: 1, chance: 1 };
  let tool = '';
  let player = false;
  for (const raw of m[1].split('\n')) {
    const line = raw.trim().replace(/;$/, '');
    let p: RegExpMatchArray | null;
    if ((p = line.match(new RegExp(`^pool\\.addItem\\(${STR}\\)$`))) && !drop.item) Object.assign(drop, parseStack(p[1]));
    else if ((p = line.match(/^pool\.randomChance\(([\d.]+)\)$/))) drop.chance = Number(p[1]);
    else if (line === (call.kind === 'block' ? BY_PLAYER_BLOCK : BY_PLAYER_ENTITY)) player = true;
    else if (call.kind === 'block' && (p = line.match(new RegExp(`^pool\\.addCondition\\(\\{ condition: 'minecraft:match_tool', predicate: \\{ (tag: ${STR}|items: \\[${STR}\\]) \\} \\}\\)$`)))) tool = p[2] !== undefined ? `#${p[2]}` : p[3];
    else return false;
  }
  if (!drop.item) return false;
  call.add.push(drop);
  if (tool) call.tool = tool;
  if (player) call.playerOnly = true;
  return true;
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
    const read = c.arguments.length === 1 ? readDrops(kind, c.arguments[0] as AnyNode, source) : null;
    return read ? { start: statement.start, end: statement.end, call: read } : null;
  }
  return null;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const STR = `'((?:[^'\\\\]|\\\\.)*)'`;

function parseStack(text: string): { item: string; count: number } {
  const m = text.match(/^(\d+)x\s+(.+)$/);
  return m ? { item: m[2], count: Number(m[1]) } : { item: text, count: 1 };
}
