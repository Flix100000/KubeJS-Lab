// The form for changing existing items and blocks in startup scripts:
//
//   ItemEvents.modification(event => {
//     event.modify('minecraft:ender_pearl', item => {
//       item.maxStackSize = 64
//       item.setFireResistant()
//     })
//   })
//
// Its fields come from the dump: the setters of what the `modify` callback receives
// (ItemModifications / BlockModifications and what they extend). Lines the form does not know
// are kept as written.

import { parse, type AnyNode, type Node } from 'acorn';
import { loadClass, loadEvents, methodsOf, type MethodEntry } from '../wiki/data';
import { emptyValue, isEmpty, readValue, valueCode, type Value, type Widget } from '../recipes/model';
import { registryOfType } from '../registryHints';
import { insertsInside } from './bodyLine';

export type ModifyKind = 'item' | 'block';
export const MODIFY_EVENTS: Record<ModifyKind, string> = { item: 'ItemEvents.modification', block: 'BlockEvents.modification' };

/**
 * One thing the form can set. `assign` writes `item.maxStackSize = 64` (a setter with one
 * argument); otherwise the method is called: `item.setFireResistant()`, `item.setFood(4, 0.3)`.
 */
export interface ModifyField {
  name: string;
  method: string;
  assign: boolean;
  params: { name?: string; widget: Widget }[];
  /** KubeJS' own description (`@Info`), English. */
  info?: string;
}

/** A field without parameters is on or off; the others hold one value per parameter. */
export type ModifyValue = { on: boolean } | { values: Value[] };

export interface ModifyCall {
  kind: ModifyKind;
  /** The event variable: `event` in `event.modify(...)`. */
  receiver: string;
  /** What is changed: ids, `#tags`, `@mods`; for blocks also states. */
  targets: string[];
  /** The callback's parameter: `item` in `item => { ... }`. */
  param: string;
  values: Record<string, ModifyValue>;
  /** Fields in the order the script sets them, so writing back keeps that order. */
  order: string[];
  /** Lines of the callback the form does not know, kept as written. */
  extra: string[];
  /** Item components set with `item.set('[...]')` (attributes, lore …), or ''. */
  components?: string;
}

export interface ModifyCatalog {
  fields: Record<ModifyKind, ModifyField[]>;
  enums: Map<string, string[]>;
}

/** Fields most scripts set, shown first; the rest are under "more". */
export const MODIFY_COMMON: Record<ModifyKind, string[]> = {
  item: ['maxStackSize', 'maxDamage', 'rarity', 'setFireResistant', 'burnTime', 'setFood', 'craftingRemainder', 'setUnbreakable', 'glow', 'itemName'],
  block: ['destroySpeed', 'explosionResistance', 'lightEmission', 'requiresTool', 'soundType', 'friction', 'speedFactor', 'jumpFactor', 'hasCollision'],
};

// ------------------------------------------------------------ fields

const SOUND_TYPE = 'net.minecraft.world.level.block.SoundType';
const NUMBER = /^(int|long|short|byte|java\.lang\.(Integer|Long|Short|Byte))$/;
const DECIMAL = /^(float|double|java\.lang\.(Float|Double|Number))$/;

function paramWidget(type: string, enums: Map<string, string[]>): Widget | null {
  if (NUMBER.test(type) || type.endsWith('.TickDuration')) return { kind: 'number', integer: true };
  if (DECIMAL.test(type)) return { kind: 'number', integer: false };
  if (type === 'boolean' || type === 'java.lang.Boolean') return { kind: 'bool' };
  const registry = registryOfType(type);
  if (registry) return { kind: 'ingredient', pick: 'other', registry };
  if (type === 'java.lang.String' || type.endsWith('.Component') || type.endsWith('.KubeColor') || type.endsWith('.ResourceLocation')) return { kind: 'text' };
  if (type === 'net.minecraft.world.item.Item' || type.endsWith('.ItemStack')) return { kind: 'ingredient', pick: 'item' };
  if (enums.has(type)) return { kind: 'enum', className: type };
  return null;
}

const SKIP = new Set(['item', 'block', 'equals', 'hashCode', 'toString', 'patch', 'set', 'remove', 'resetComponents', 'setUnit']);

/** Form fields from the methods of what the callback receives. */
export function modifyFields(methods: Map<string, MethodEntry[]>, enums: Map<string, string[]>): ModifyField[] {
  const fields: ModifyField[] = [];
  for (const [method, overloads] of methods) {
    if (SKIP.has(method) || method.startsWith('kjs$') || /^get[A-Z]/.test(method)) continue;
    const setter = /^set[A-Z]/.test(method);
    // Setters return nothing; the item behaviours (`glow(true)`) return themselves.
    const usable = overloads.filter((m) => (setter ? true : m.returns.endsWith('Functions')));
    if (usable.length === 0) continue;
    for (const overload of usable.slice().sort((a, b) => a.params.length - b.params.length)) {
      const widgets = overload.params.map((p) => paramWidget(p.type, enums));
      if (!widgets.every((w) => w !== null)) continue;
      const assign = setter && overload.params.length === 1;
      const name = assign ? method[3].toLowerCase() + method.slice(4) : method;
      fields.push({ name, method, assign, params: overload.params.map((p, i) => ({ name: p.name, widget: widgets[i]! })), info: overloads.find((m) => m.info)?.info });
      break;
    }
  }
  return fields;
}

let loading: Promise<ModifyCatalog> | null = null;

export function loadModifyCatalog(): Promise<ModifyCatalog> {
  loading ??= buildCatalog().catch((error) => {
    loading = null;
    throw error;
  });
  return loading;
}

/** The class a `modify` callback receives, from the event's `modify(predicate, Consumer<X>)`. */
async function callbackClass(eventName: string): Promise<string | null> {
  const [group, name] = eventName.split('.');
  const groups = await loadEvents();
  const event = groups.find((g) => g.name === group)?.events.find((e) => e.name === name);
  if (!event?.eventClass) return null;
  const entry = await loadClass(event.eventClass);
  const modify = entry?.methods.find((m) => m.name === 'modify' && m.params.length === 2);
  return modify?.params[1].type.match(/<([\w.$]+)>/)?.[1] ?? null;
}

async function buildCatalog(): Promise<ModifyCatalog> {
  const enums = new Map<string, string[]>();
  const fields = { item: [] as ModifyField[], block: [] as ModifyField[] };
  for (const kind of ['item', 'block'] as const) {
    const className = await callbackClass(MODIFY_EVENTS[kind]);
    if (!className) continue;
    const { methods } = await methodsOf(className, false);
    const types = new Set<string>();
    for (const list of methods.values()) for (const m of list) for (const p of m.params) if (/^[a-z][\w.]*\.[A-Z][\w$]*$/.test(p.type)) types.add(p.type);
    await Promise.all(
      [...types].filter((type) => !enums.has(type)).map(async (type) => {
        const entry = await loadClass(type).catch(() => undefined);
        if (entry?.kind === 'enum') enums.set(type, entry.enumConstants.map((c) => c.toLowerCase()));
        // KubeJS reads a sound type from the name of one of the game's constants: 'wood', 'stone' ...
        else if (type === SOUND_TYPE && entry) enums.set(type, entry.fields.filter((f) => f.isStatic && f.type === SOUND_TYPE).map((f) => f.name.toLowerCase()));
      }),
    );
    fields[kind] = modifyFields(methods, enums);
  }
  return { fields, enums };
}

// ------------------------------------------------------------ values

export function emptyModifyValue(field: ModifyField): ModifyValue {
  return field.params.length === 0 ? { on: false } : { values: field.params.map((p) => emptyValue(p.widget)) };
}

export function isModifySet(value: ModifyValue | undefined): boolean {
  if (!value) return false;
  return 'on' in value ? value.on : value.values.every((v) => !isEmpty(v));
}

const quote = (text: string) => `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/** The `modify` call as code. */
export function writeModify(call: ModifyCall, fields: ModifyField[], indent = ''): { code: string; missing: boolean } {
  const targets = call.targets.map((t) => t.trim()).filter(Boolean);
  const target = targets.length === 1 ? quote(targets[0]) : `[${targets.map(quote).join(', ')}]`;
  const lines: string[] = [];
  const ordered = [...call.order.map((name) => fields.find((f) => f.name === name)).filter((f): f is ModifyField => !!f), ...fields.filter((f) => !call.order.includes(f.name))];
  for (const field of ordered) {
    const value = call.values[field.name];
    if (!isModifySet(value)) continue;
    if ('on' in value) lines.push(`${call.param}.${field.method}()`);
    else if (field.assign) lines.push(`${call.param}.${field.name} = ${valueCode(value.values[0])}`);
    else lines.push(`${call.param}.${field.method}(${value.values.map(valueCode).join(', ')})`);
  }
  if (call.components) lines.push(`${call.param}.set(${quote(call.components)})`);
  lines.push(...call.extra);
  const body = lines.length === 0 ? '{}' : `{\n${lines.map((l) => `${indent}  ${l}`).join('\n')}\n${indent}}`;
  return { code: `${call.receiver}.modify(${target}, ${call.param} => ${body})`, missing: targets.length === 0 };
}

/** Reads `event.modify(target, item => { ... })`; null if it is something else. */
export function readModify(expression: Node, source: string, kind: ModifyKind, fields: ModifyField[]): ModifyCall | null {
  const n = expression as AnyNode;
  if (
    n.type !== 'CallExpression' ||
    n.callee.type !== 'MemberExpression' ||
    n.callee.computed ||
    n.callee.object.type !== 'Identifier' ||
    n.callee.property.type !== 'Identifier' ||
    n.callee.property.name !== 'modify' ||
    n.arguments.length !== 2
  ) {
    return null;
  }
  const [targetArg, callback] = n.arguments as AnyNode[];
  const string = (node: AnyNode | null) => (node && node.type === 'Literal' && typeof node.value === 'string' ? node.value : null);
  let targets: string[];
  if (string(targetArg) !== null) targets = [string(targetArg)!];
  else if (targetArg.type === 'ArrayExpression' && targetArg.elements.every((e) => string(e as AnyNode) !== null)) targets = targetArg.elements.map((e) => string(e as AnyNode)!);
  else return null;
  if (
    (callback.type !== 'ArrowFunctionExpression' && callback.type !== 'FunctionExpression') ||
    callback.params.length !== 1 ||
    callback.params[0].type !== 'Identifier' ||
    callback.body.type !== 'BlockStatement'
  ) {
    return null;
  }
  const param = callback.params[0].name;
  const call: ModifyCall = { kind, receiver: n.callee.object.name, targets, param, values: {}, order: [], extra: [] };
  for (const field of fields) call.values[field.name] = emptyModifyValue(field);
  const onParam = (node: AnyNode): string | null =>
    node.type === 'MemberExpression' && !node.computed && node.object.type === 'Identifier' && node.object.name === param && node.property.type === 'Identifier' ? node.property.name : null;

  for (const statement of callback.body.body as AnyNode[]) {
    const text = source.slice(statement.start, statement.end).replace(/;$/, '');
    const e = statement.type === 'ExpressionStatement' ? statement.expression : null;
    let read = false;
    // item.maxStackSize = 64
    if (e?.type === 'AssignmentExpression' && e.operator === '=') {
      const name = onParam(e.left as AnyNode);
      const field = fields.find((f) => f.assign && f.name === name);
      if (field && !isModifySet(call.values[field.name])) {
        call.values[field.name] = { values: [readValue(e.right, field.params[0].widget, source)] };
        call.order.push(field.name);
        read = true;
      }
    }
    // item.setFireResistant(), item.setFood(4, 0.3), item.glow(true), item.setMaxStackSize(64)
    if (e?.type === 'CallExpression') {
      const method = onParam(e.callee as AnyNode);
      const field = fields.find((f) => f.method === method && f.params.length === e.arguments.length);
      if (field && !isModifySet(call.values[field.name])) {
        call.values[field.name] = field.params.length === 0 ? { on: true } : { values: field.params.map((p, i) => readValue(e.arguments[i], p.widget, source)) };
        call.order.push(field.name);
        read = true;
      }
    }
    // item.set('[attribute_modifiers=...]'): components, edited with the item data dialog.
    if (!read && e?.type === 'CallExpression' && onParam(e.callee as AnyNode) === 'set' && e.arguments.length === 1 && !call.components) {
      const arg = e.arguments[0] as AnyNode;
      if (arg.type === 'Literal' && typeof arg.value === 'string' && arg.value.trim().startsWith('[')) {
        call.components = arg.value.trim();
        read = true;
      }
    }
    if (!read) call.extra.push(text);
  }
  return call;
}

// ------------------------------------------------------------ finding calls

const OPTIONS = { ecmaVersion: 'latest', sourceType: 'script', allowReturnOutsideFunction: true } as const;

export interface ModifySpot {
  /** The modification event around the cursor. */
  event: { kind: ModifyKind; receiver: string } | null;
  /** The `modify` call around the cursor, with its offsets. */
  found: { expression: Node; start: number; end: number } | null;
}

/** Where the cursor is: in which modification event, and in which `modify` call. */
export function modifyAt(source: string, offset: number): ModifySpot {
  let program;
  try {
    program = parse(source, OPTIONS);
  } catch {
    return { event: null, found: null };
  }
  const spot: ModifySpot = { event: null, found: null };
  let inside = false;
  const visit = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach(visit);
    const n = node as AnyNode;
    if (typeof n.start === 'number' && (offset < n.start || offset > n.end)) return;
    if (
      n.type === 'CallExpression' &&
      n.callee.type === 'MemberExpression' &&
      n.callee.object.type === 'Identifier' &&
      n.callee.property.type === 'Identifier' &&
      n.callee.property.name === 'modification' &&
      (n.callee.object.name === 'ItemEvents' || n.callee.object.name === 'BlockEvents') &&
      n.arguments.length === 1 &&
      (n.arguments[0].type === 'ArrowFunctionExpression' || n.arguments[0].type === 'FunctionExpression') &&
      n.arguments[0].params[0]?.type === 'Identifier'
    ) {
      spot.event = { kind: n.callee.object.name === 'ItemEvents' ? 'item' : 'block', receiver: n.arguments[0].params[0].name };
      inside = insertsInside(source, offset, n.arguments[0]);
    }
    if (
      n.type === 'ExpressionStatement' &&
      spot.event &&
      !spot.found &&
      n.expression.type === 'CallExpression' &&
      n.expression.callee.type === 'MemberExpression' &&
      n.expression.callee.property.type === 'Identifier' &&
      n.expression.callee.property.name === 'modify'
    ) {
      spot.found = { expression: n.expression, start: n.expression.start, end: n.expression.end };
    }
    for (const value of Object.values(n)) if (value && typeof value === 'object') visit(value);
  };
  visit(program);
  // New code goes below the cursor's line: on the event's closing line that would be outside it.
  if (!spot.found && !inside) spot.event = null;
  return spot;
}
