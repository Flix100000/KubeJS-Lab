// The startup form's model: which methods of a KubeJS builder (ItemBuilder, BlockBuilder, ...)
// become form fields, how `event.create('x').displayName('X').maxStackSize(16)` reads into the
// form, and how the form writes it back. Calls the form does not know are kept as written.

import { parse, type AnyNode, type Node } from 'acorn';
import type { MethodEntry } from '../wiki/data';
import { registryOfName, registryOfType } from '../registryHints';
import { emptyValue, isEmpty, readValue, valueCode, type Value, type Widget } from '../recipes/model';
import { insertsInside } from '../forms/bodyLine';

// ------------------------------------------------------------ fields

export type Field = (
  /** A method without arguments, like `.unstackable()`; `withBoolean` if it also takes `(true/false)`. */
  | { kind: 'flag'; name: string; withBoolean: boolean }
  /**
   * A method with simple arguments, like `.maxStackSize(16)`. `repeat`: the method may be called
   * several times (food effects), one row each. `supplier`: the one argument is written as a
   * function returning it, `() => Ingredient.of('…')` (armour repair items).
   */
  | { kind: 'args'; name: string; params: { name?: string; widget: Widget }[]; repeat?: boolean; supplier?: boolean }
  /** One of several methods without arguments that exclude each other, like the sound types. */
  | { kind: 'choice'; name: string; options: string[] }
  /** A builder of its own behind a callback: `.food(food => food.nutrition(6).alwaysEdible())`. */
  | { kind: 'sub'; name: string; param: string; fields: Field[] }
  /** A map with fixed keys, like armour defense per piece: `.defense({ helmet: 2, boots: 1 })`. */
  | { kind: 'map'; name: string; keys: string[]; widget: Widget }
) & {
  /** KubeJS' own description (`@Info`), English: the fallback when the form has no help text. */
  info?: string;
};

/** A flag is unset, on (`.x()`), or explicitly off (`.x(false)`, only where the method takes a boolean). */
export type FlagState = '' | 'on' | 'off';

export type FieldValue =
  | { kind: 'flag'; state: FlagState }
  | { kind: 'args'; values: Value[] }
  | { kind: 'rows'; rows: Value[][] }
  | { kind: 'choice'; option: string }
  | { kind: 'sub'; values: Record<string, FieldValue>; extra: string[] }
  | { kind: 'map'; values: Record<string, Value> };

export function emptyFieldValue(field: Field): FieldValue {
  if (field.kind === 'flag') return { kind: 'flag', state: '' };
  if (field.kind === 'choice') return { kind: 'choice', option: '' };
  if (field.kind === 'sub') return { kind: 'sub', values: Object.fromEntries(field.fields.map((f) => [f.name, emptyFieldValue(f)])), extra: [] };
  if (field.kind === 'map') return { kind: 'map', values: Object.fromEntries(field.keys.map((k) => [k, emptyValue(field.widget)])) };
  if (field.repeat) return { kind: 'rows', rows: [] };
  return { kind: 'args', values: field.params.map((p) => emptyValue(p.widget)) };
}

/** Whether the field writes anything: every argument filled, or at least one row / key / sub field. */
export function isSet(value: FieldValue | undefined): boolean {
  if (!value) return false;
  if (value.kind === 'flag') return value.state !== '';
  if (value.kind === 'choice') return value.option !== '';
  if (value.kind === 'rows') return value.rows.some((row) => row.every((v) => !isEmpty(v)));
  if (value.kind === 'sub') return Object.values(value.values).some(isSet) || value.extra.length > 0;
  if (value.kind === 'map') return Object.values(value.values).some((v) => !isEmpty(v));
  return value.values.every((v) => !isEmpty(v));
}

/** Whether anything was typed into the field yet, even if not complete. */
export function isTouched(value: FieldValue | undefined): boolean {
  if (!value) return false;
  if (value.kind === 'args') return value.values.some((v) => !isEmpty(v));
  if (value.kind === 'rows') return value.rows.length > 0;
  if (value.kind === 'sub') return Object.values(value.values).some(isTouched) || value.extra.length > 0;
  return isSet(value);
}

const NUMBER = /^(int|long|short|byte|java\.lang\.(Integer|Long|Short|Byte))$/;
const DECIMAL = /^(float|double|java\.lang\.(Float|Double|Number))$/;
const SKIP = new Set([
  'get',
  'toString',
  'createObject',
  'transformObject',
  'generateAssets',
  'generateData',
  'generateLootTable',
  'createProperties',
  'createItemProperties',
  'createAdditionalObjects',
]);

/** The widget for a parameter, or null if the form cannot offer one. */
function paramWidget(type: string, method: string, enums: Set<string>): Widget | null {
  if (NUMBER.test(type) || type.endsWith('.TickDuration')) return { kind: 'number', integer: true };
  if (DECIMAL.test(type)) return { kind: 'number', integer: false };
  if (type === 'boolean' || type === 'java.lang.Boolean') return { kind: 'bool' };
  // A colour is written as text like '#33cc66', which KubeJS reads (a name or a number works too).
  if (type === 'java.lang.String' || type.endsWith('.Component') || type.endsWith('.KubeColor')) return { kind: 'text' };
  if (type === 'net.minecraft.world.item.ItemStack') return { kind: 'item' };
  if (enums.has(type)) return { kind: 'enum', className: type };
  // An id of something with a registry (an effect, a sound …) gets that registry's picker.
  const registry = registryOfType(type) ?? (type.endsWith('.ResourceLocation') ? registryOfName(method) : null);
  if (registry) return { kind: 'ingredient', pick: 'other', registry };
  if (type.endsWith('.ResourceLocation')) return /item/i.test(method) ? { kind: 'ingredient', pick: 'item' } : { kind: 'text' };
  if (type.endsWith('.ResourceLocation[]')) return { kind: 'list', of: { kind: 'text' } };
  // KubeJS reads a registry entry (`Holder<SoundEvent>` …) from its id.
  if (type.startsWith('net.minecraft.core.Holder<')) return { kind: 'text' };
  return null;
}

/** Calls that may repeat, one form row each. */
const REPEAT = new Set(['effect']);
const SUPPLIER = /^java\.util\.function\.Supplier<net\.minecraft\.world\.item\.crafting\.Ingredient>$/;
const MAP = /^java\.util\.Map<([\w.$]+), (java\.lang\.Integer|java\.lang\.Float|java\.lang\.Double)>$/;

/** Form fields from the methods of a builder class (and what it extends). */
export function fieldsOf(methods: Map<string, MethodEntry[]>, enums: Set<string>, enumKeys: Map<string, string[]> = new Map()): Field[] {
  const fields: Field[] = [];
  const sounds: string[] = [];
  for (const [name, overloads] of methods) {
    if (SKIP.has(name) || name.startsWith('kjs$') || /^(get|is|can|has)[A-Z]/.test(name)) continue;
    // Only what returns the builder again can be chained.
    const chainable = overloads.filter((m) => m.returns.includes('Builder'));
    if (chainable.length === 0) continue;
    const bare = chainable.find((m) => m.params.length === 0);
    if (bare && /SoundType$/.test(name)) {
      sounds.push(name);
      continue;
    }
    if (bare) {
      const withBoolean = chainable.some((m) => m.params.length === 1 && paramWidget(m.params[0].type, name, enums)?.kind === 'bool');
      fields.push({ kind: 'flag', name, withBoolean, info: infoOf(overloads) });
      continue;
    }
    const single = chainable.find((m) => m.params.length === 1 && (SUPPLIER.test(m.params[0].type) || MAP.test(m.params[0].type)));
    if (single) {
      const type = single.params[0].type;
      const map = type.match(MAP);
      if (SUPPLIER.test(type)) fields.push({ kind: 'args', name, params: [{ name: single.params[0].name, widget: { kind: 'ingredient', pick: 'item' } }], supplier: true, info: infoOf(overloads) });
      else if (map && enumKeys.has(map[1])) fields.push({ kind: 'map', name, keys: enumKeys.get(map[1])!, widget: { kind: 'number', integer: map[2].endsWith('Integer') }, info: infoOf(overloads) });
      continue;
    }
    // A potion's effect also takes its length and strength: the form uses the three-argument version.
    const effectWithTime = name === 'effect' ? chainable.filter((m) => m.params.length === 3 && /MobEffect/.test(m.params[0].type)) : [];
    const ordered = effectWithTime.length > 0 ? effectWithTime : chainable.slice().sort((a, b) => a.params.length - b.params.length);
    for (const overload of ordered) {
      const widgets = overload.params.map((p) => paramWidget(p.type, name, enums));
      if (widgets.every((w) => w !== null)) {
        fields.push({ kind: 'args', name, params: overload.params.map((p, i) => ({ name: p.name, widget: widgets[i]! })), repeat: REPEAT.has(name) || undefined, info: infoOf(overloads) });
        break;
      }
    }
  }
  if (sounds.length) fields.push({ kind: 'choice', name: 'sound', options: sounds.sort() });
  return fields;
}

/** The first `@Info` text among a method's overloads. */
export const infoOf = (overloads: MethodEntry[]) => overloads.find((m) => m.info)?.info;

/** Fields most scripts set, shown first; the rest are under "more". */
export const COMMON: Record<string, string[]> = {
  'minecraft:item': ['tier', 'material', 'displayName', 'maxStackSize', 'unstackable', 'maxDamage', 'rarity', 'fireResistant', 'burnTime', 'food', 'tag', 'containerItem'],
  'minecraft:armor_material': ['defense', 'toughness', 'knockbackResistance', 'enchantmentValue', 'repairIngredient', 'equipSound'],
  'minecraft:fluid': ['displayName', 'tint', 'stillTexture', 'flowingTexture', 'type', 'tag', 'noBucket', 'noBlock'],
  'minecraft:mob_effect': ['displayName', 'color', 'category', 'harmful', 'beneficial', 'instant', 'modifyAttribute'],
  'minecraft:potion': ['displayName', 'effect'],
  'minecraft:block': [
    'displayName',
    'hardness',
    'resistance',
    'lightLevel',
    'requiresTool',
    'sound',
    'tagBlock',
    'tagItem',
    'noCollision',
    'notSolid',
    'transparent',
    'unbreakable',
  ],
};

// ------------------------------------------------------------ calls

export interface BuilderCall {
  /** The registry as the event names it, e.g. `item` or `minecraft:item`. */
  registry: string;
  receiver: string;
  id: string;
  /** The type as written in `create(id, 'sword')`, or '' for the default. */
  type: string;
  values: Record<string, FieldValue>;
  /** Chained calls the form does not know, kept as written. */
  extra: string[];
}

const quote = (text: string) => `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;

/** Reads `event.create(...)` with its chain into the form; null if it is something else. */
export function readBuilder(expression: Node, source: string, registry: string, fields: (type: string) => Field[]): BuilderCall | null {
  const chain: { name: string; args: Node[]; text: string }[] = [];
  let node = expression as AnyNode;
  while (
    node.type === 'CallExpression' &&
    node.callee.type === 'MemberExpression' &&
    !node.callee.computed &&
    node.callee.property.type === 'Identifier' &&
    node.callee.object.type === 'CallExpression'
  ) {
    chain.unshift({ name: node.callee.property.name, args: node.arguments as Node[], text: source.slice(node.callee.object.end, node.end).replace(/^\s+/, '') });
    node = node.callee.object;
  }
  if (
    node.type !== 'CallExpression' ||
    node.callee.type !== 'MemberExpression' ||
    node.callee.computed ||
    node.callee.object.type !== 'Identifier' ||
    node.callee.property.type !== 'Identifier' ||
    node.callee.property.name !== 'create'
  ) {
    return null;
  }
  const [idArg, typeArg] = node.arguments as AnyNode[];
  if (!idArg || idArg.type !== 'Literal' || typeof idArg.value !== 'string' || node.arguments.length > 2) return null;
  if (typeArg && (typeArg.type !== 'Literal' || typeof typeArg.value !== 'string')) return null;
  const type = typeArg ? (typeArg.value as string) : '';
  const list = fields(type);
  const call: BuilderCall = { registry, receiver: node.callee.object.name, id: idArg.value, type, values: {}, extra: [] };
  for (const field of list) call.values[field.name] = emptyFieldValue(field);
  for (const link of chain) {
    const field = list.find((f) => f.name === link.name || (f.kind === 'choice' && f.options.includes(link.name)));
    const arg = link.args[0] as AnyNode | undefined;
    const fresh = field && !isSet(call.values[field.name]);
    const read = field ? readLink(field, call.values[field.name], link.args, source) : null;
    if (read) call.values[field!.name] = read;
    else if (fresh && field.kind === 'flag' && link.args.length === 0) call.values[field.name] = { kind: 'flag', state: 'on' };
    else if (fresh && field.kind === 'flag' && field.withBoolean && link.args.length === 1 && arg?.type === 'Literal' && typeof arg.value === 'boolean') {
      call.values[field.name] = { kind: 'flag', state: arg.value ? 'on' : 'off' };
    } else if (fresh && field.kind === 'choice' && link.args.length === 0) call.values[field.name] = { kind: 'choice', option: link.name };
    else if (fresh && field.kind === 'args' && link.args.length === field.params.length) {
      const values = field.params.map((p, i) => readValue(link.args[i], p.widget, source));
      call.values[field.name] = { kind: 'args', values };
    } else call.extra.push(link.text);
  }
  return call;
}

/** Reads one chained call into a field of the new kinds (sub builder, map, rows, supplier); null if it does not fit. */
function readLink(field: Field, current: FieldValue | undefined, args: Node[], source: string): FieldValue | null {
  const arg = args[0] as AnyNode | undefined;
  if (field.kind === 'sub') {
    if (isSet(current)) return null;
    // `.food(4, 0.3)`, the short form, is the same as nutrition and saturation in the builder.
    if (field.name === 'food' && args.length === 2) {
      const value = emptyFieldValue(field) as Extract<FieldValue, { kind: 'sub' }>;
      const nutrition = field.fields.find((f) => f.name === 'nutrition');
      const saturation = field.fields.find((f) => f.name === 'saturation');
      if (nutrition?.kind !== 'args' || saturation?.kind !== 'args') return null;
      value.values.nutrition = { kind: 'args', values: [readValue(args[0], nutrition.params[0].widget, source)] };
      value.values.saturation = { kind: 'args', values: [readValue(args[1], saturation.params[0].widget, source)] };
      return value;
    }
    if (args.length !== 1 || arg?.type !== 'ArrowFunctionExpression' || arg.params.length !== 1 || arg.params[0].type !== 'Identifier') return null;
    // `food => food.a(1).b()`: the body is a chain on the parameter.
    const param = arg.params[0].name;
    const links: { name: string; args: Node[]; text: string }[] = [];
    let node = arg.body as AnyNode;
    while (node.type === 'CallExpression' && node.callee.type === 'MemberExpression' && !node.callee.computed && node.callee.property.type === 'Identifier') {
      links.unshift({ name: node.callee.property.name, args: node.arguments as Node[], text: source.slice(node.callee.object.end, node.end).replace(/^\s+/, '') });
      node = node.callee.object as AnyNode;
    }
    if (node.type !== 'Identifier' || node.name !== param) return null;
    const value = emptyFieldValue(field) as Extract<FieldValue, { kind: 'sub' }>;
    for (const link of links) {
      const inner = field.fields.find((f) => f.name === link.name);
      const fresh = inner && !isSet(value.values[inner.name]);
      const read = inner ? readLink(inner, value.values[inner.name], link.args, source) : null;
      const a = link.args[0] as AnyNode | undefined;
      if (read) value.values[inner!.name] = read;
      else if (fresh && inner.kind === 'flag' && link.args.length === 0) value.values[inner.name] = { kind: 'flag', state: 'on' };
      else if (fresh && inner.kind === 'flag' && inner.withBoolean && link.args.length === 1 && a?.type === 'Literal' && typeof a.value === 'boolean') value.values[inner.name] = { kind: 'flag', state: a.value ? 'on' : 'off' };
      else if (fresh && inner.kind === 'args' && !inner.repeat && !inner.supplier && link.args.length === inner.params.length) value.values[inner.name] = { kind: 'args', values: inner.params.map((p, i) => readValue(link.args[i], p.widget, source)) };
      else value.extra.push(link.text);
    }
    return value;
  }
  if (field.kind === 'map') {
    if (isSet(current) || args.length !== 1 || arg?.type !== 'ObjectExpression') return null;
    const value = emptyFieldValue(field) as Extract<FieldValue, { kind: 'map' }>;
    for (const p of arg.properties) {
      if (p.type !== 'Property' || p.computed) return null;
      const key = p.key.type === 'Identifier' ? p.key.name : p.key.type === 'Literal' ? String(p.key.value) : null;
      if (!key || !field.keys.includes(key)) return null;
      value.values[key] = readValue(p.value as Node, field.widget, source);
    }
    return value;
  }
  if (field.kind === 'args' && field.repeat) {
    if (args.length !== field.params.length) return null;
    const rows = current?.kind === 'rows' ? current.rows : [];
    return { kind: 'rows', rows: [...rows, field.params.map((p, i) => readValue(args[i], p.widget, source))] };
  }
  if (field.kind === 'args' && field.supplier) {
    // () => Ingredient.of('minecraft:iron_ingot')
    if (isSet(current) || args.length !== 1 || arg?.type !== 'ArrowFunctionExpression' || arg.params.length !== 0) return null;
    const body = arg.body as AnyNode;
    if (
      body.type !== 'CallExpression' ||
      body.callee.type !== 'MemberExpression' ||
      body.callee.object.type !== 'Identifier' ||
      body.callee.object.name !== 'Ingredient' ||
      body.callee.property.type !== 'Identifier' ||
      body.callee.property.name !== 'of' ||
      body.arguments.length !== 1
    ) {
      return null;
    }
    return { kind: 'args', values: [readValue(body.arguments[0] as Node, field.params[0].widget, source)] };
  }
  return null;
}

/** One field as chained calls (several for repeated rows); empty when it writes nothing. */
function linksOf(field: Field, value: FieldValue | undefined, indent: string): string[] {
  if (!value || !isSet(value)) return [];
  if (field.kind === 'flag' && value.kind === 'flag') return [value.state === 'off' ? `.${field.name}(false)` : `.${field.name}()`];
  if (field.kind === 'choice' && value.kind === 'choice') return [`.${value.option}()`];
  if (field.kind === 'args' && value.kind === 'rows') return value.rows.filter((row) => row.every((v) => !isEmpty(v))).map((row) => `.${field.name}(${row.map(argCode).join(', ')})`);
  if (field.kind === 'args' && value.kind === 'args') return [field.supplier ? `.${field.name}(() => Ingredient.of(${argCode(value.values[0])}))` : `.${field.name}(${value.values.map(argCode).join(', ')})`];
  if (field.kind === 'map' && value.kind === 'map') {
    const entries = field.keys.filter((k) => !isEmpty(value.values[k])).map((k) => `${k}: ${valueCode(value.values[k])}`);
    return [`.${field.name}({ ${entries.join(', ')} })`];
  }
  if (field.kind === 'sub' && value.kind === 'sub') {
    const inner = [...field.fields.flatMap((f) => linksOf(f, value.values[f.name], `${indent}  `)), ...value.extra];
    const oneLine = `.${field.name}(${field.param} => ${field.param}${inner.join('')})`;
    if (oneLine.length <= 90) return [oneLine];
    return [`.${field.name}(${field.param} => ${field.param}\n${inner.map((l) => `${indent}    ${l}`).join('\n')}\n${indent}  )`];
  }
  return [];
}

/** The builder call as code, one chained call per line when there are several. */
export function writeBuilder(call: BuilderCall, fields: Field[], indent = ''): { code: string; missing: boolean } {
  const head = `${call.receiver}.create(${quote(call.id.trim())}${call.type ? `, ${quote(call.type)}` : ''})`;
  const links: string[] = [];
  for (const field of fields) links.push(...linksOf(field, call.values[field.name], indent));
  links.push(...call.extra);
  const oneLine = head + links.join('');
  const code = links.length <= 1 && oneLine.length <= 100 ? oneLine : [head, ...links.map((l) => `${indent}  ${l}`)].join('\n');
  return { code, missing: call.id.trim() === '' };
}

function argCode(value: Value): string {
  // A single tag needs no list around it.
  if (value.kind === 'list' && value.items.filter((v) => !isEmpty(v)).length === 1) return valueCode(value.items.find((v) => !isEmpty(v))!);
  return valueCode(value);
}

// ------------------------------------------------------------ finding calls

const OPTIONS = { ecmaVersion: 'latest', sourceType: 'script', allowReturnOutsideFunction: true } as const;

export interface BuilderSpot {
  /** The registry event around the cursor: its registry argument and callback parameter. */
  event: { registry: string; receiver: string } | null;
  /** The create call around the cursor, with its offsets. */
  found: { expression: Node; start: number; end: number; registry: string } | null;
}

/** Where the cursor is: in which registry event, and in which `create` call. */
export function builderAt(source: string, offset: number): BuilderSpot {
  let program;
  try {
    program = parse(source, OPTIONS);
  } catch {
    return { event: null, found: null };
  }
  const spot: BuilderSpot = { event: null, found: null };
  let inside = false;
  const visit = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach(visit);
    const n = node as AnyNode;
    if (typeof n.start === 'number' && (offset < n.start || offset > n.end)) return;
    if (
      n.type === 'CallExpression' &&
      n.callee.type === 'MemberExpression' &&
      n.callee.property.type === 'Identifier' &&
      n.callee.property.name === 'registry' &&
      n.arguments.length === 2 &&
      n.arguments[0].type === 'Literal' &&
      typeof n.arguments[0].value === 'string' &&
      n.arguments[1].type === 'ArrowFunctionExpression' &&
      n.arguments[1].params[0]?.type === 'Identifier'
    ) {
      spot.event = { registry: n.arguments[0].value, receiver: n.arguments[1].params[0].name };
      inside = insertsInside(source, offset, n.arguments[1]);
    }
    if (n.type === 'ExpressionStatement' && spot.event && isCreateChain(n.expression)) {
      spot.found = { expression: n.expression, start: n.expression.start, end: n.expression.end, registry: spot.event.registry };
    }
    for (const value of Object.values(n)) if (value && typeof value === 'object') visit(value);
  };
  visit(program);
  // New code goes below the cursor's line: on the event's closing line that would be outside it.
  if (!spot.found && !inside) spot.event = null;
  return spot;
}

function isCreateChain(node: AnyNode): boolean {
  while (node.type === 'CallExpression' && node.callee.type === 'MemberExpression') {
    if (node.callee.property.type === 'Identifier' && node.callee.property.name === 'create' && node.callee.object.type === 'Identifier') return true;
    node = node.callee.object;
  }
  return false;
}

/** `item` and `minecraft:item` name the same registry. */
export function registryId(name: string): string {
  return name.includes(':') ? name : `minecraft:${name}`;
}
