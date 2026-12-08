// Own tool tiers (`ItemEvents.toolTierRegistry`, startup scripts): what a "ruby" pickaxe or sword
// is like. Items use it by name: `event.create('ruby_pickaxe', 'pickaxe').tier('ruby')`.
//
//   ItemEvents.toolTierRegistry(event => {
//     event.add('ruby', tier => {
//       tier.uses = 1200
//       tier.speed = 7
//     })
//   })

import type { AnyNode, Node } from 'acorn';
import { quote, stringOf, type CallSpot } from './calls';

export const TIER_EVENT = 'ItemEvents.toolTierRegistry';

/** Minecraft's own tiers, by the names KubeJS takes. */
export const VANILLA_TIERS = ['wood', 'stone', 'iron', 'gold', 'diamond', 'netherite'];

/**
 * What a tier mines: the block tag of what it cannot drop. Named after the tier with the same
 * mining level, which is how players think of it ("mines like iron").
 */
export const MINES_LIKE: { tier: string; tag: string }[] = [
  { tier: 'wood', tag: 'minecraft:incorrect_for_wooden_tool' },
  { tier: 'stone', tag: 'minecraft:incorrect_for_stone_tool' },
  { tier: 'iron', tag: 'minecraft:incorrect_for_iron_tool' },
  { tier: 'gold', tag: 'minecraft:incorrect_for_gold_tool' },
  { tier: 'diamond', tag: 'minecraft:incorrect_for_diamond_tool' },
  { tier: 'netherite', tag: 'minecraft:incorrect_for_netherite_tool' },
];

/** The tier's properties as KubeJS names them (`tier.uses = …`), in the order the form shows them. */
export const TIER_PROPS = ['uses', 'speed', 'attackDamageBonus', 'enchantmentValue', 'repairIngredient', 'incorrectBlocksForDropsTag'] as const;
export type TierProp = (typeof TIER_PROPS)[number];
const NUMBERS = new Set<TierProp>(['uses', 'speed', 'attackDamageBonus', 'enchantmentValue']);

export interface TierCall {
  receiver: string;
  name: string;
  /** An existing tier to start from (`addBasedOnExisting`), '' for none. */
  base: string;
  param: string;
  values: Record<TierProp, string>;
  /** Lines of the callback the form does not know, kept as written. */
  extra: string[];
}

const empty = (): Record<TierProp, string> => ({ uses: '', speed: '', attackDamageBonus: '', enchantmentValue: '', repairIngredient: '', incorrectBlocksForDropsTag: '' });
export const newTier = (receiver: string): TierCall => ({ receiver, name: '', base: '', param: 'tier', values: empty(), extra: [] });

export function writeTier(call: TierCall, indent = ''): { code: string; missing: boolean } {
  const name = call.name.trim().toLowerCase();
  const lines: string[] = [];
  for (const prop of TIER_PROPS) {
    const value = call.values[prop].trim();
    if (!value) continue;
    lines.push(`${call.param}.${prop} = ${NUMBERS.has(prop) ? value : quote(value)}`);
  }
  lines.push(...call.extra);
  const body = lines.length ? `{\n${lines.map((l) => `${indent}  ${l}`).join('\n')}\n${indent}}` : '{}';
  const head = call.base ? `${call.receiver}.addBasedOnExisting(${quote(name)}, ${quote(call.base)}, ` : `${call.receiver}.add(${quote(name)}, `;
  const missing = !/^[a-z0-9_.:-]+$/.test(name);
  return { code: `${head}${call.param} => ${body})`, missing };
}

/** Reads `event.add(name, tier => { … })` or `event.addBasedOnExisting(name, base, tier => { … })`. */
export function readTier(spot: CallSpot, receiver: string, source: string): TierCall | null {
  const based = spot.method === 'addBasedOnExisting';
  if (spot.method !== 'add' && !based) return null;
  const args = spot.args as AnyNode[];
  if (args.length !== (based ? 3 : 2)) return null;
  const name = stringOf(args[0] as Node);
  const base = based ? stringOf(args[1] as Node) : '';
  const callback = args[args.length - 1];
  if (name === null || base === null) return null;
  if ((callback.type !== 'ArrowFunctionExpression' && callback.type !== 'FunctionExpression') || callback.params.length !== 1 || callback.params[0].type !== 'Identifier') return null;
  if (callback.body.type !== 'BlockStatement') return null;
  const param = callback.params[0].name;
  const call: TierCall = { receiver, name, base, param, values: empty(), extra: [] };
  for (const statement of callback.body.body as AnyNode[]) {
    const text = source.slice(statement.start, statement.end).replace(/;$/, '');
    const e = statement.type === 'ExpressionStatement' ? statement.expression : null;
    let prop: TierProp | null = null;
    let value: AnyNode | null = null;
    // tier.uses = 500, or the setter: tier.setUses(500)
    if (e?.type === 'AssignmentExpression' && e.operator === '=' && e.left.type === 'MemberExpression' && !e.left.computed && e.left.object.type === 'Identifier' && e.left.object.name === param && e.left.property.type === 'Identifier') {
      prop = TIER_PROPS.find((p) => p === (e.left as { property: { name: string } }).property.name) ?? null;
      value = e.right as AnyNode;
    } else if (e?.type === 'CallExpression' && e.callee.type === 'MemberExpression' && !e.callee.computed && e.callee.object.type === 'Identifier' && e.callee.object.name === param && e.callee.property.type === 'Identifier' && e.arguments.length === 1) {
      const setter = e.callee.property.name;
      prop = TIER_PROPS.find((p) => `set${p[0].toUpperCase()}${p.slice(1)}` === setter) ?? null;
      value = e.arguments[0] as AnyNode;
    }
    const read =
      prop && value && !call.values[prop]
        ? NUMBERS.has(prop)
          ? value.type === 'Literal' && typeof value.value === 'number'
            ? String(value.value)
            : null
          : stringOf(value as Node)
        : null;
    if (prop && read !== null) call.values[prop] = read;
    else call.extra.push(text);
  }
  return call;
}

/** Tier names the scripts define, for the tier dropdown of tools: `event.add('ruby', …)`. */
export function tiersIn(text: string): string[] {
  const at = text.indexOf(TIER_EVENT);
  if (at < 0) return [];
  return [...text.slice(at).matchAll(/\.add(?:BasedOnExisting)?\(\s*['"]([a-z0-9_.:-]+)['"]/g)].map((m) => m[1]);
}

/** The event written around a call where the cursor is in none. */
export const wrapTier = (receiver: string, code: string) => `${TIER_EVENT}(${receiver} => {\n  ${code.split('\n').join('\n  ')}\n})`;
