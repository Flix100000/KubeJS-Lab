// Own armor materials (`ItemEvents.armorTierRegistry`, startup scripts): what "ruby" armor is
// like. Armor items use it by name: `event.create('ruby_helmet', 'helmet').tier('ruby')`.
//
//   ItemEvents.armorTierRegistry(event => {
//     event.add('ruby', 'diamond', tier => {
//       tier.durabilityMultiplier = 30
//       tier.slotProtections = [3, 6, 8, 3]
//     })
//   })
//
// KubeJS 6 starts a tier from an existing one (iron when none is named); every value left out
// comes from there. Protection is one number per slot, in Minecraft's slot order: boots,
// leggings, chestplate, helmet.

import type { AnyNode, Node } from 'acorn';
import { quote, stringOf, type CallSpot } from './calls';

export const ARMOR_TIER_EVENT = 'ItemEvents.armorTierRegistry';

/** Minecraft's own armor materials, by the names KubeJS takes. */
export const VANILLA_ARMOR = ['leather', 'chainmail', 'iron', 'gold', 'diamond', 'turtle', 'netherite'];

/** The slots of `slotProtections`, in its order. */
export const ARMOR_SLOTS = ['boots', 'leggings', 'chestplate', 'helmet'] as const;

/** The properties besides protection, as KubeJS names them, in the order the form shows them. */
export const ARMOR_PROPS = ['durabilityMultiplier', 'enchantmentValue', 'toughness', 'knockbackResistance', 'equipSound', 'repairIngredient'] as const;
export type ArmorProp = (typeof ARMOR_PROPS)[number];
const NUMBERS = new Set<ArmorProp>(['durabilityMultiplier', 'enchantmentValue', 'toughness', 'knockbackResistance']);

export interface ArmorTierCall {
  receiver: string;
  name: string;
  /** The material it starts from; '' = KubeJS's default, iron. */
  base: string;
  param: string;
  values: Record<ArmorProp, string>;
  /** Protection per slot (boots, leggings, chestplate, helmet); all empty = from the base. */
  slots: string[];
  /** Lines of the callback the form does not know, kept as written. */
  extra: string[];
}

const empty = (): Record<ArmorProp, string> => ({ durabilityMultiplier: '', enchantmentValue: '', toughness: '', knockbackResistance: '', equipSound: '', repairIngredient: '' });
export const newArmorTier = (receiver: string): ArmorTierCall => ({ receiver, name: '', base: '', param: 'tier', values: empty(), slots: ['', '', '', ''], extra: [] });

const validName = (name: string) => /^[a-z0-9_.:-]+$/.test(name);
const number = (text: string) => {
  const n = Number(text.trim().replace(',', '.'));
  return Number.isFinite(n) ? String(n) : null;
};

export function writeArmorTier(call: ArmorTierCall, indent = ''): { code: string; missing: boolean } {
  const name = call.name.trim().toLowerCase();
  const lines: string[] = [];
  for (const prop of ARMOR_PROPS) {
    const value = call.values[prop].trim();
    if (!value) continue;
    const n = NUMBERS.has(prop) ? number(value) : null;
    if (NUMBERS.has(prop) && n === null) continue;
    lines.push(`${call.param}.${prop} = ${NUMBERS.has(prop) ? n : quote(value)}`);
  }
  // Protection only as a whole: a slot left empty would be 0.
  const slots = call.slots.map((s) => number(s || 'x'));
  if (slots.some((s) => s !== null)) lines.push(`${call.param}.slotProtections = [${slots.map((s) => s ?? '0').join(', ')}]`);
  lines.push(...call.extra);
  const body = lines.length ? `{\n${lines.map((l) => `${indent}  ${l}`).join('\n')}\n${indent}}` : '{}';
  const base = call.base.trim() ? `${quote(call.base.trim())}, ` : '';
  return { code: `${call.receiver}.add(${quote(name)}, ${base}${call.param} => ${body})`, missing: !validName(name) };
}

const numberOf = (node: AnyNode): string | null => {
  if (node.type === 'Literal' && typeof node.value === 'number') return String(node.value);
  if (node.type === 'UnaryExpression' && node.operator === '-' && node.argument.type === 'Literal' && typeof node.argument.value === 'number') return String(-node.argument.value);
  return null;
};

/** Reads `event.add(name, [base,] tier => { … })`; null if the call is something else. */
export function readArmorTier(spot: CallSpot, receiver: string, source: string): ArmorTierCall | null {
  if (spot.method !== 'add') return null;
  const args = spot.args as AnyNode[];
  if (args.length !== 2 && args.length !== 3) return null;
  const name = stringOf(args[0] as Node);
  const base = args.length === 3 ? stringOf(args[1] as Node) : '';
  const callback = args[args.length - 1];
  if (name === null || base === null) return null;
  if ((callback.type !== 'ArrowFunctionExpression' && callback.type !== 'FunctionExpression') || callback.params.length !== 1 || callback.params[0].type !== 'Identifier') return null;
  if (callback.body.type !== 'BlockStatement') return null;
  const param = callback.params[0].name;
  const call: ArmorTierCall = { receiver, name, base, param, values: empty(), slots: ['', '', '', ''], extra: [] };
  let slotsRead = false;
  for (const statement of callback.body.body as AnyNode[]) {
    const text = source.slice(statement.start, statement.end).replace(/;$/, '');
    const e = statement.type === 'ExpressionStatement' ? statement.expression : null;
    let key: string | null = null;
    let value: AnyNode | null = null;
    // tier.toughness = 2, or the setter: tier.setToughness(2)
    if (e?.type === 'AssignmentExpression' && e.operator === '=' && e.left.type === 'MemberExpression' && !e.left.computed && e.left.object.type === 'Identifier' && e.left.object.name === param && e.left.property.type === 'Identifier') {
      key = e.left.property.name;
      value = e.right as AnyNode;
    } else if (e?.type === 'CallExpression' && e.callee.type === 'MemberExpression' && !e.callee.computed && e.callee.object.type === 'Identifier' && e.callee.object.name === param && e.callee.property.type === 'Identifier' && e.arguments.length === 1) {
      const setter = e.callee.property.name;
      key = setter.startsWith('set') ? setter[3].toLowerCase() + setter.slice(4) : null;
      value = e.arguments[0] as AnyNode;
    }
    if (key === 'slotProtections' && value?.type === 'ArrayExpression' && value.elements.length === 4 && !slotsRead) {
      const slots = value.elements.map((el) => (el ? numberOf(el as AnyNode) : null));
      if (slots.every((s) => s !== null)) {
        call.slots = slots as string[];
        slotsRead = true;
        continue;
      }
    }
    const prop = ARMOR_PROPS.find((p) => p === key) ?? null;
    const read = prop && value && !call.values[prop] ? (NUMBERS.has(prop) ? numberOf(value) : stringOf(value as Node)) : null;
    if (prop && read !== null) call.values[prop] = read;
    else call.extra.push(text);
  }
  return call;
}

/** Armor material names the scripts define, for the material dropdown of armor items. */
export function armorTiersIn(text: string): string[] {
  const at = text.indexOf(ARMOR_TIER_EVENT);
  if (at < 0) return [];
  return [...text.slice(at).matchAll(/\.add\(\s*['"]([a-z0-9_.:-]+)['"]/g)].map((m) => m[1]);
}

/** The event written around a call where the cursor is in none. */
export const wrapArmorTier = (receiver: string, code: string) => `${ARMOR_TIER_EVENT}(${receiver} => {\n  ${code.split('\n').join('\n  ')}\n})`;
