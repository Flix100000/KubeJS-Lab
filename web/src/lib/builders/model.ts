// The startup form's model: which methods of a KubeJS builder (ItemBuilder, BlockBuilder, ...)
// become form fields, how `event.create('x').displayName('X').maxStackSize(16)` reads into the
// form, and how the form writes it back. Calls the form does not know are kept as written.

import { parse, type AnyNode, type Node } from 'acorn';
import type { MethodEntry } from '../wiki/data';
import { emptyValue, isEmpty, readValue, valueCode, type Value, type Widget } from '../recipes/model';

// ------------------------------------------------------------ fields

export type Field = (
  /** A method without arguments, like `.unstackable()`; `withBoolean` if it also takes `(true/false)`. */
  | { kind: 'flag'; name: string; withBoolean: boolean }
  /** A method with simple arguments, like `.maxStackSize(16)` or `.food(4, 0.3)`. */
  | { kind: 'args'; name: string; params: { name?: string; widget: Widget }[] }
  /** One of several methods without arguments that exclude each other, like the sound types. */
  | { kind: 'choice'; name: string; options: string[] }
) & {
  /** KubeJS' own description (`@Info`), English: the fallback when the form has no help text. */
  info?: string;
};

/** A flag is unset, on (`.x()`), or explicitly off (`.x(false)`, only where the method takes a boolean). */
export type FlagState = '' | 'on' | 'off';

export type FieldValue = { kind: 'flag'; state: FlagState } | { kind: 'args'; values: Value[] } | { kind: 'choice'; option: string };

export function emptyFieldValue(field: Field): FieldValue {
  if (field.kind === 'flag') return { kind: 'flag', state: '' };
  if (field.kind === 'choice') return { kind: 'choice', option: '' };
  return { kind: 'args', values: field.params.map((p) => emptyValue(p.widget)) };
}

function isSet(value: FieldValue | undefined): boolean {
  if (!value) return false;
  if (value.kind === 'flag') return value.state !== '';
  if (value.kind === 'choice') return value.option !== '';
  return value.values.every((v) => !isEmpty(v));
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
  if (type === 'java.lang.String' || type.endsWith('.Component')) return { kind: 'text' };
  if (type.endsWith('.ResourceLocation')) return /item/i.test(method) ? { kind: 'ingredient', pick: 'item' } : { kind: 'text' };
  if (type.endsWith('.ResourceLocation[]')) return { kind: 'list', of: { kind: 'text' } };
  if (enums.has(type)) return { kind: 'enum', className: type };
  return null;
}

/** Form fields from the methods of a builder class (and what it extends). */
export function fieldsOf(methods: Map<string, MethodEntry[]>, enums: Set<string>): Field[] {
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
    for (const overload of chainable.slice().sort((a, b) => a.params.length - b.params.length)) {
      const widgets = overload.params.map((p) => paramWidget(p.type, name, enums));
      if (widgets.every((w) => w !== null)) {
        fields.push({ kind: 'args', name, params: overload.params.map((p, i) => ({ name: p.name, widget: widgets[i]! })), info: infoOf(overloads) });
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
    if (fresh && field.kind === 'flag' && link.args.length === 0) call.values[field.name] = { kind: 'flag', state: 'on' };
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

/** The builder call as code, one chained call per line when there are several. */
export function writeBuilder(call: BuilderCall, fields: Field[], indent = ''): { code: string; missing: boolean } {
  const head = `${call.receiver}.create(${quote(call.id.trim())}${call.type ? `, ${quote(call.type)}` : ''})`;
  const links: string[] = [];
  for (const field of fields) {
    const value = call.values[field.name];
    if (!isSet(value)) continue;
    if (field.kind === 'flag' && value.kind === 'flag') links.push(value.state === 'off' ? `.${field.name}(false)` : `.${field.name}()`);
    else if (field.kind === 'choice' && value.kind === 'choice') links.push(`.${value.option}()`);
    else if (field.kind === 'args' && value.kind === 'args') links.push(`.${field.name}(${value.values.map(argCode).join(', ')})`);
  }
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
    }
    if (n.type === 'ExpressionStatement' && spot.event && isCreateChain(n.expression)) {
      spot.found = { expression: n.expression, start: n.expression.start, end: n.expression.end, registry: spot.event.registry };
    }
    for (const value of Object.values(n)) if (value && typeof value === 'object') visit(value);
  };
  visit(program);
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
