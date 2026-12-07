// Spawning: stop a mob from spawning in certain places (`EntityEvents.checkSpawn`), or give it gear
// and health when it spawns (`EntityEvents.spawned`). The form edits a whole event; lines it does
// not know stay as written.

import { parse, type AnyNode } from 'acorn';
import { quote } from './calls';

export type SpawnKind = 'block' | 'equip';
export const SPAWN_EVENTS: Record<SpawnKind, string> = { block: 'EntityEvents.checkSpawn', equip: 'EntityEvents.spawned' };

/** Why a mob spawns, as Minecraft names it (MobSpawnType). */
export const SPAWN_REASONS = ['NATURAL', 'CHUNK_GENERATION', 'SPAWNER', 'STRUCTURE', 'BREEDING', 'SPAWN_EGG', 'COMMAND', 'PATROL', 'TRIAL_SPAWNER', 'REINFORCEMENT', 'CONVERSION'];
export const GEAR_SLOTS = ['headArmorItem', 'chestArmorItem', 'legsArmorItem', 'feetArmorItem', 'mainHandItem', 'offHandItem'] as const;
export type GearSlot = (typeof GEAR_SLOTS)[number];

/** Marks a mob as equipped: `spawned` also fires when a saved mob is loaded again. */
const MARK = 'kjslab_equipped';

export interface SpawnCall {
  kind: SpawnKind;
  /** The mob; '' = every one. */
  target: string;
  param: string;
  // checkSpawn: the spawn is stopped where every set condition holds.
  dimensions: string[];
  biomes: string[];
  minY: number | '';
  maxY: number | '';
  minLight: number | '';
  maxLight: number | '';
  reasons: string[];
  // spawned
  gear: Record<GearSlot, string>;
  maxHealth: number | '';
  /** 0 to 1: share of spawns that get the gear. */
  chance: number;
  extra: string[];
}

export const newSpawnCall = (kind: SpawnKind, target = ''): SpawnCall => ({
  kind,
  target,
  param: 'event',
  dimensions: [],
  biomes: [],
  minY: '',
  maxY: '',
  minLight: '',
  maxLight: '',
  reasons: [],
  gear: { headArmorItem: '', chestArmorItem: '', legsArmorItem: '', feetArmorItem: '', mainHandItem: '', offHandItem: '' },
  maxHealth: '',
  chance: 1,
  extra: [],
});

const strings = (values: string[]) => `[${values.map(quote).join(', ')}]`;

export function writeSpawn(call: SpawnCall): { code: string; missing: boolean } {
  const e = call.param;
  const lines: string[] = [];
  let missing = false;
  if (call.kind === 'block') {
    const dims = call.dimensions.map((d) => d.trim()).filter(Boolean);
    const biomes = call.biomes.map((b) => b.trim()).filter(Boolean);
    if (dims.length) lines.push(`if (!${strings(dims)}.includes(String(${e}.block.dimension))) return`);
    if (biomes.length) lines.push(`if (!${strings(biomes)}.includes(String(${e}.block.biomeId))) return`);
    if (call.minY !== '') lines.push(`if (${e}.block.y < ${call.minY}) return`);
    if (call.maxY !== '') lines.push(`if (${e}.block.y > ${call.maxY}) return`);
    if (call.minLight !== '') lines.push(`if (${e}.block.light < ${call.minLight}) return`);
    if (call.maxLight !== '') lines.push(`if (${e}.block.light > ${call.maxLight}) return`);
    if (call.reasons.length) lines.push(`if (!${strings(call.reasons)}.includes(String(${e}.type))) return`);
    lines.push(...call.extra);
    // Neither a mob nor a condition: that would stop every spawn of every mob.
    missing = !call.target.trim() && lines.length === 0;
    lines.push(`${e}.cancel()`);
  } else {
    lines.push(`const mob = ${e}.entity`);
    lines.push(`if (mob.persistentData.getBoolean('${MARK}')) return`);
    lines.push(`mob.persistentData.putBoolean('${MARK}', true)`);
    if (call.chance < 1) lines.push(`if (Math.random() >= ${Math.max(0, call.chance)}) return`);
    const before = lines.length;
    for (const slot of GEAR_SLOTS) if (call.gear[slot].trim()) lines.push(`mob.${slot} = ${quote(call.gear[slot].trim())}`);
    if (call.maxHealth !== '') {
      lines.push(`mob.maxHealth = ${call.maxHealth}`);
      lines.push(`mob.health = ${call.maxHealth}`);
    }
    lines.push(...call.extra);
    missing = lines.length === before;
  }
  const head = call.target.trim() ? `${SPAWN_EVENTS[call.kind]}(${quote(call.target.trim())}, ${e} => {` : `${SPAWN_EVENTS[call.kind]}(${e} => {`;
  return { code: `${head}\n${lines.map((l) => `  ${l}`).join('\n')}\n})`, missing };
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const STR = `'((?:[^'\\\\]|\\\\.)*)'`;
const LIST = `\\[((?:${STR}(?:, )?)*)\\]`;
const listOf = (text: string) => [...text.matchAll(/'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]);

/** The spawn event around `offset`; null if the cursor is in none. */
export function spawnAt(source: string, offset: number): { start: number; end: number; call: SpawnCall } | null {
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
    const kind = (Object.keys(SPAWN_EVENTS) as SpawnKind[]).find((k) => SPAWN_EVENTS[k] === name);
    if (!kind) continue;
    const args = c.arguments as AnyNode[];
    const callback = args[args.length - 1];
    const target = args.length === 2 && args[0].type === 'Literal' && typeof args[0].value === 'string' ? args[0].value : '';
    if (!callback || (callback.type !== 'ArrowFunctionExpression' && callback.type !== 'FunctionExpression') || callback.body.type !== 'BlockStatement') return null;
    const param = callback.params[0]?.type === 'Identifier' ? callback.params[0].name : 'event';
    const call: SpawnCall = { ...newSpawnCall(kind, target), param };
    for (const s of callback.body.body as AnyNode[]) {
      const text = source.slice(s.start, s.end).replace(/;$/, '').trim();
      if (!readLine(text, call)) call.extra.push(text);
    }
    return { start: statement.start, end: statement.end, call };
  }
  return null;
}

function readLine(text: string, call: SpawnCall): boolean {
  const e = esc(call.param);
  let m: RegExpMatchArray | null;
  if (call.kind === 'block') {
    if (text === `${call.param}.cancel()`) return true;
    if ((m = text.match(new RegExp(`^if \\(!${LIST}\\.includes\\(String\\(${e}\\.block\\.(dimension|biomeId)\\)\\)\\) return$`)))) {
      const values = listOf(m[1]);
      if (text.includes('.dimension')) call.dimensions = values;
      else call.biomes = values;
      return true;
    }
    if ((m = text.match(new RegExp(`^if \\(${e}\\.block\\.(y|light) ([<>]) (-?\\d+)\\) return$`)))) {
      const n = Number(m[3]);
      if (m[1] === 'y') m[2] === '<' ? (call.minY = n) : (call.maxY = n);
      else m[2] === '<' ? (call.minLight = n) : (call.maxLight = n);
      return true;
    }
    if ((m = text.match(new RegExp(`^if \\(!${LIST}\\.includes\\(String\\(${e}\\.type\\)\\)\\) return$`)))) {
      call.reasons = listOf(m[1]);
      return true;
    }
    return false;
  }
  if (text === `const mob = ${call.param}.entity`) return true;
  if (text === `if (mob.persistentData.getBoolean('${MARK}')) return` || text === `mob.persistentData.putBoolean('${MARK}', true)`) return true;
  if ((m = text.match(/^if \(Math\.random\(\) >= ([\d.]+)\) return$/))) {
    call.chance = Number(m[1]);
    return true;
  }
  if ((m = text.match(new RegExp(`^mob\\.(${GEAR_SLOTS.join('|')}) = ${STR}$`)))) {
    call.gear[m[1] as GearSlot] = m[2];
    return true;
  }
  if ((m = text.match(/^mob\.(maxHealth|health) = ([\d.]+)$/))) {
    if (m[1] === 'maxHealth') call.maxHealth = Number(m[2]);
    return true;
  }
  return false;
}
