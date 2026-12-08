// The recipe form's model: which widget a recipe component gets, how a recipe call in a script
// reads into form values, and how form values are written back as code.
//
// Anything the form does not understand is kept as a piece of raw code, so editing a recipe in
// the form never drops what was there.

import { parse, type AnyNode, type Expression, type Node } from 'acorn';
import type { RecipeKey, RecipeType } from '../wiki/data';
import { registryOfName, registryOfType } from '../registryHints';
import { splitStack } from './components';
import { stackString } from '../target/syntax';
import { isLegacy } from '../target';
import { insertsInside } from '../forms/bodyLine';

// ------------------------------------------------------------ widgets

export type Widget =
  | { kind: 'item' }
  /** `registry` is the one the "other" tab opens on (an effect, a sound …). */
  | { kind: 'ingredient'; pick: 'item' | 'fluid' | 'block' | 'entity' | 'tag' | 'loot' | 'other'; registry?: string }
  | { kind: 'bool' }
  | { kind: 'number'; integer: boolean; min?: number; max?: number }
  | { kind: 'text' }
  | { kind: 'enum'; className: string }
  | { kind: 'list'; of: Widget }
  | { kind: 'pattern'; of: Widget }
  | { kind: 'code' };

type Definition = string | { type?: string; component?: Definition; min?: number; max?: number; [key: string]: unknown };

/** The widget for a recipe key, from its component definition and Java type. */
export function widgetFor(key: RecipeKey & { definition?: Definition }, enums: Set<string>): Widget {
  return widgetOf(key.definition ?? (isLegacy() ? legacyDefinition(key.component) : key.component), key.type, enums);
}

/** KubeJS 6 output names of the components that KubeJS 7 calls differently. */
const LEGACY_NAMES: Record<string, string> = {
  input_item: 'ingredient',
  output_item: 'item_stack',
  input_fluid: 'fluid_ingredient',
  output_fluid: 'fluid_stack',
  char: 'character',
  tag_key: 'tag',
};

/**
 * A KubeJS 6 component as it names itself (`input_item[]`, `input_item_pattern_key`,
 * `{input_fluid|input_item}`, `registry_element{minecraft:block}`) in the shape KubeJS 7 schemas
 * give: lists and pattern keys as objects, the rest as the KubeJS 7 name.
 */
export function legacyDefinition(component: string): Definition {
  const c = component.trim();
  if (c.endsWith('[]')) return { type: 'list', component: legacyDefinition(c.slice(0, -2)) };
  if (c.endsWith('_pattern_key')) return { type: 'pattern', component: legacyDefinition(c.slice(0, -'_pattern_key'.length)) };
  // Either of two: the first is what the form offers; the other still reads as code.
  const or = c.match(/^\{(.+)\|(.+)\}$/);
  if (or) return legacyDefinition(or[1]);
  const registry = c.match(/^registry_element\{(.+)\}$/);
  if (registry) return `registry_element{${registry[1]}}`;
  return LEGACY_NAMES[c] ?? c;
}

function widgetOf(def: Definition | undefined, javaType: string | undefined, enums: Set<string>): Widget {
  if (def && typeof def === 'object') {
    const inner = javaType?.match(/<(.+)>$/)?.[1];
    if (def.type === 'list' && def.component) return { kind: 'list', of: widgetOf(def.component, inner, enums) };
    if (def.type === 'pattern' && def.component) return { kind: 'pattern', of: widgetOf(def.component, inner?.split(',').pop()?.trim(), enums) };
    if (def.type === 'float' || def.type === 'double') return { kind: 'number', integer: false, min: num(def.min), max: num(def.max) };
    if (def.type === 'int' || def.type === 'long') return { kind: 'number', integer: true, min: num(def.min), max: num(def.max) };
    return { kind: 'code' };
  }
  // `optional_x` takes the same values as `x`; whether it may stay empty comes from the key.
  const c = (def ?? '').replace(/^optional_/, '');
  if (c === 'item_stack' || c === 'item' || c === 'filtered_item_stack' || c.endsWith(':item_stack')) return { kind: 'item' };
  // Tags are written with # in front, the way KubeJS' tag components read them.
  if (/^(hashed_)?(item|block|fluid|entity_type|biome)_tag$/.test(c) || c === 'tag') return { kind: 'ingredient', pick: 'tag' };
  if (/^block(_state(_string)?)?$/.test(c)) return { kind: 'ingredient', pick: 'block' };
  if (c === 'loot_table_resource_key') return { kind: 'ingredient', pick: 'loot' };
  if (c.includes('fluid')) return { kind: 'ingredient', pick: 'fluid' };
  if (c.includes('ingredient')) return { kind: 'ingredient', pick: 'item' };
  if (c === 'boolean') return { kind: 'bool' };
  if (c === 'ticks' || c === 'int' || c === 'long') return { kind: 'number', integer: true, min: c === 'ticks' ? 0 : undefined };
  if (c === 'seconds' || c === 'minutes' || c === 'hours') return { kind: 'number', integer: false, min: 0 };
  const bounded = c.match(/^(non_negative|positive)_(int|long|float|double)$/);
  if (bounded) return { kind: 'number', integer: bounded[2] === 'int' || bounded[2] === 'long', min: bounded[1] === 'positive' && (bounded[2] === 'int' || bounded[2] === 'long') ? 1 : 0 };
  if (c === 'float' || c === 'double') return { kind: 'number', integer: false };
  if (c === 'string' || c === 'non_blank_string' || c === 'character') return { kind: 'text' };
  // KubeJS 6 names the registry right in the component: `registry_element{minecraft:block}`.
  const named = c.match(/^registry_element\{(.+)\}$/);
  if (named) return { kind: 'ingredient', pick: 'other', registry: named[1] };
  // An id of something with a registry of its own: the picker of that registry, not a bare box.
  const registry = registryOfType(javaType ?? '') ?? (c === 'id' || c.endsWith('resource_key') || c === 'registry_element' ? registryOfName(c) : null);
  if (registry) return { kind: 'ingredient', pick: 'other', registry };
  if (c === 'id' || c.endsWith('resource_key') || c === 'registry_element') return { kind: 'text' };
  if (javaType && enums.has(javaType)) return { kind: 'enum', className: javaType };
  return { kind: 'code' };
}

const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);

// ------------------------------------------------------------ values

export type Value =
  /** `components`: the component list after the id as written, `[...]` or ''. */
  | { kind: 'item'; id: string; count: number; components: string }
  | { kind: 'ingredient'; id: string }
  | { kind: 'bool'; value: boolean | null }
  | { kind: 'number'; value: string }
  | { kind: 'text'; value: string }
  | { kind: 'enum'; value: string }
  | { kind: 'list'; items: Value[] }
  | { kind: 'pattern'; entries: { key: string; value: Value }[] }
  | { kind: 'code'; code: string };

export function emptyValue(widget: Widget): Value {
  switch (widget.kind) {
    case 'item':
      return { kind: 'item', id: '', count: 1, components: '' };
    case 'ingredient':
      return { kind: 'ingredient', id: '' };
    case 'bool':
      return { kind: 'bool', value: null };
    case 'number':
      return { kind: 'number', value: '' };
    case 'text':
      return { kind: 'text', value: '' };
    case 'enum':
      return { kind: 'enum', value: '' };
    case 'list':
      return { kind: 'list', items: [] };
    case 'pattern':
      return { kind: 'pattern', entries: [] };
    case 'code':
      return { kind: 'code', code: '' };
  }
}

export function isEmpty(value: Value): boolean {
  switch (value.kind) {
    case 'item':
    case 'ingredient':
      return value.id.trim() === '';
    case 'bool':
      return value.value === null;
    case 'number':
    case 'text':
    case 'enum':
      return value.value.trim() === '';
    case 'list':
      return value.items.every(isEmpty);
    case 'pattern':
      return value.entries.every((e) => isEmpty(e.value));
    case 'code':
      return value.code.trim() === '';
  }
}

export const quote = (text: string) => `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;

/** The value as a script writes it. */
export function valueCode(value: Value): string {
  switch (value.kind) {
    case 'item':
      return quote(stackString(value.id.trim(), value.count, value.components));
    case 'ingredient':
      return quote(value.id.trim());
    case 'bool':
      return String(value.value === true);
    case 'number':
      return value.value.trim() || '0';
    case 'text':
    case 'enum':
      return quote(value.value);
    case 'list':
      return `[${value.items.filter((v) => !isEmpty(v)).map(valueCode).join(', ')}]`;
    case 'pattern': {
      const entries = value.entries.filter((e) => e.key && !isEmpty(e.value));
      if (entries.length === 0) return '{}';
      return `{ ${entries.map((e) => `${/^[A-Za-z_$][\w$]*$/.test(e.key) ? e.key : quote(e.key)}: ${valueCode(e.value)}`).join(', ')} }`;
    }
    case 'code': {
      const code = value.code.trim();
      // A bare id typed into a code field (an addon's own result type) is meant as text, not as code.
      return code === '' ? 'null' : BARE_ID.test(code) ? quote(code) : code;
    }
  }
}

/** `kubejs:ruby`, `#c:gems`, `2x minecraft:stone`: no valid code on its own, clearly an id. */
const BARE_ID = /^(\d+x )?#?[a-z0-9_.-]+:[a-z0-9_./-]+$/;

/** Reads an argument of a script into a value; what does not fit stays raw code. */
export function readValue(node: Node | null, widget: Widget, source: string): Value {
  if (!node) return emptyValue(widget);
  const n = node as AnyNode;
  const raw = (): Value => ({ kind: 'code', code: source.slice(n.start, n.end) });
  const string = n.type === 'Literal' && typeof n.value === 'string' ? n.value : null;
  switch (widget.kind) {
    case 'item': {
      if (string !== null) {
        const match = string.match(/^(\d+)x\s+(.+)$/s);
        const { id, components } = splitStack(match ? match[2] : string);
        return { kind: 'item', id, count: match ? Number(match[1]) : 1, components };
      }
      // Item.of('minecraft:stick', 4)
      if (
        n.type === 'CallExpression' &&
        n.callee.type === 'MemberExpression' &&
        n.callee.object.type === 'Identifier' &&
        n.callee.object.name === 'Item' &&
        n.callee.property.type === 'Identifier' &&
        n.callee.property.name === 'of' &&
        n.arguments.length >= 1 &&
        n.arguments.length <= 3
      ) {
        // Item.of('minecraft:stick', 4, '[custom_name=...]'): the components (or NBT on 1.20) as a string.
        const [id, count, extra] = n.arguments;
        const countValue = count ? (count.type === 'Literal' && typeof count.value === 'number' ? count.value : null) : 1;
        const extraValue = extra ? (extra.type === 'Literal' && typeof extra.value === 'string' && /^[[{]/.test(extra.value.trim()) ? extra.value.trim() : null) : '';
        if (id.type === 'Literal' && typeof id.value === 'string' && countValue !== null && extraValue !== null && !id.value.match(/^\d+x /)) {
          const split = splitStack(id.value);
          if (!split.components || !extraValue) return { kind: 'item', id: split.id, count: countValue, components: split.components || extraValue };
        }
      }
      return raw();
    }
    case 'ingredient':
      return string !== null ? { kind: 'ingredient', id: string } : raw();
    case 'bool':
      return n.type === 'Literal' && typeof n.value === 'boolean' ? { kind: 'bool', value: n.value } : raw();
    case 'number':
      if (n.type === 'Literal' && typeof n.value === 'number') return { kind: 'number', value: String(n.value) };
      return raw();
    case 'text':
      return string !== null ? { kind: 'text', value: string } : raw();
    case 'enum':
      return string !== null ? { kind: 'enum', value: string } : raw();
    case 'list':
      if (n.type === 'ArrayExpression' && n.elements.every((e) => e && e.type !== 'SpreadElement')) {
        return { kind: 'list', items: n.elements.map((e) => readValue(e as Node, widget.of, source)) };
      }
      // KubeJS also takes a single value where a list is expected.
      if (string !== null) return { kind: 'list', items: [readValue(n, widget.of, source)] };
      return raw();
    case 'pattern':
      if (n.type === 'ObjectExpression' && n.properties.every((p) => p.type === 'Property' && !p.computed && p.kind === 'init')) {
        return {
          kind: 'pattern',
          entries: n.properties.map((p) => {
            const property = p as AnyNode & { type: 'Property' };
            const key = property.key.type === 'Identifier' ? property.key.name : String((property.key as { value: unknown }).value);
            return { key, value: readValue(property.value as Node, widget.of, source) };
          }),
        };
      }
      return raw();
    case 'code':
      return raw();
  }
}

// ------------------------------------------------------------ recipe calls

export interface RecipeCall {
  type: RecipeType;
  /** The event variable the call goes to, e.g. `event`. */
  receiver: string;
  /** How the call was written: `event.shaped(...)` (short) or `event.recipes.minecraft.shaped(...)`. */
  short?: string;
  values: Record<string, Value>;
  /** The recipe id set with `.id('...')`, or ''. */
  id: string;
  /** Chained calls the form does not know, kept as written: `.stage('x')`. */
  extra: string[];
  /** For `event.custom({...})` of a type without fields: the recipe JSON the form edits. */
  json?: Record<string, unknown>;
}

/** A literal object, array or value as JSON; undefined for anything else (a variable, a call). */
function literalJson(node: AnyNode): unknown {
  switch (node.type) {
    case 'Literal':
      return typeof node.value === 'string' || typeof node.value === 'number' || typeof node.value === 'boolean' || node.value === null ? node.value : undefined;
    case 'UnaryExpression':
      if (node.operator === '-' && node.argument.type === 'Literal' && typeof node.argument.value === 'number') return -node.argument.value;
      return undefined;
    case 'ArrayExpression': {
      const out: unknown[] = [];
      for (const el of node.elements) {
        const v = el && el.type !== 'SpreadElement' ? literalJson(el) : undefined;
        if (v === undefined) return undefined;
        out.push(v);
      }
      return out;
    }
    case 'ObjectExpression': {
      const out: Record<string, unknown> = {};
      for (const prop of node.properties) {
        if (prop.type !== 'Property' || prop.computed || prop.kind !== 'init') return undefined;
        const key = prop.key.type === 'Identifier' ? prop.key.name : prop.key.type === 'Literal' ? String(prop.key.value) : undefined;
        const v = literalJson(prop.value);
        if (key === undefined || v === undefined) return undefined;
        out[key] = v;
      }
      return out;
    }
    default:
      return undefined;
  }
}

/** The recipe type behind `event.<short>(...)`: KubeJS' shortcuts for vanilla types, camelCase. */
export function typeForShort(short: string, types: RecipeType[]): RecipeType | undefined {
  const snake = short.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
  // KubeJS replaces the vanilla crafting types with its own, which take the same arguments.
  return types.find((t) => t.id === `kubejs:${snake}`) ?? types.find((t) => t.id === `minecraft:${snake}`);
}

/**
 * Reads a recipe call (with chained calls) into the form. Null if it is not a recipe call the
 * dump knows.
 */
export function readCall(expression: Node, source: string, types: RecipeType[], keyWidget: (key: RecipeKey) => Widget): RecipeCall | null {
  const chain: { name: string; args: Node[]; text: string }[] = [];
  let node = expression as AnyNode;
  // Walk down `a(...).b(...).c(...)` to the first call.
  while (
    node.type === 'CallExpression' &&
    node.callee.type === 'MemberExpression' &&
    !node.callee.computed &&
    node.callee.property.type === 'Identifier' &&
    node.callee.object.type === 'CallExpression'
  ) {
    chain.unshift({
      name: node.callee.property.name,
      args: node.arguments as Node[],
      text: source.slice(node.callee.object.end, node.end).replace(/^\s+/, ''),
    });
    node = node.callee.object;
  }
  if (node.type !== 'CallExpression' || node.callee.type !== 'MemberExpression' || node.callee.computed) return null;
  if (node.callee.property.type !== 'Identifier' || node.arguments.some((a) => a.type === 'SpreadElement')) return null;
  const method = node.callee.property.name;
  const object = node.callee.object;
  let type: RecipeType | undefined;
  let receiver: string | undefined;
  let short: string | undefined;
  if (object.type === 'Identifier') {
    // event.shaped(...)
    type = typeForShort(method, types);
    receiver = object.name;
    short = method;
  } else if (
    object.type === 'MemberExpression' &&
    !object.computed &&
    object.property.type === 'Identifier' &&
    object.object.type === 'MemberExpression' &&
    !object.object.computed &&
    object.object.property.type === 'Identifier' &&
    object.object.property.name === 'recipes' &&
    object.object.object.type === 'Identifier'
  ) {
    // event.recipes.<mod>.<type>(...)
    type = types.find((t) => t.id === `${(object.property as { name: string }).name}:${method}`);
    receiver = object.object.object.name;
  }
  if (method === 'custom' && object.type === 'Identifier' && node.arguments.length === 1) {
    // event.custom({...}) of a type no schema describes: the guessed form edits its JSON.
    const json = literalJson(node.arguments[0] as AnyNode);
    const typeId = json && typeof json === 'object' && !Array.isArray(json) ? (json as Record<string, unknown>).type : undefined;
    const custom = typeof typeId === 'string' ? types.find((tp) => tp.id === typeId) : undefined;
    if (!custom || !custom.keys.every((k) => k.excluded)) return null;
    const call: RecipeCall = { type: custom, receiver: object.name, values: {}, id: '', extra: [], json: json as Record<string, unknown> };
    for (const link of chain) {
      const idArg = link.args[0] as AnyNode | undefined;
      if (link.name === 'id' && link.args.length === 1 && idArg?.type === 'Literal' && typeof idArg.value === 'string' && !call.id) call.id = idArg.value;
      else call.extra.push(link.text);
    }
    return call;
  }
  if (!type || !receiver) return null;
  const constructor = type.constructors.find((c) => c.length === node.arguments.length);
  if (!constructor) return null;
  const keys = new Map(type.keys.map((key) => [key.names[0], key]));
  const values: Record<string, Value> = {};
  for (const key of type.keys) if (!key.excluded) values[key.names[0]] = emptyValue(keyWidget(key));
  constructor.forEach((name, i) => {
    const key = keys.get(name);
    values[name] = key ? readValue(node.arguments[i] as Node, keyWidget(key), source) : { kind: 'code', code: source.slice(node.arguments[i].start, node.arguments[i].end) };
  });
  const call: RecipeCall = { type, receiver, short, values, id: '', extra: [] };
  for (const link of chain) {
    const key = link.args.length === 1 ? type.keys.find((k) => k.functions?.includes(link.name) && !k.excluded) : undefined;
    const idArg = link.args[0] as AnyNode | undefined;
    if (link.name === 'id' && link.args.length === 1 && idArg?.type === 'Literal' && typeof idArg.value === 'string' && !call.id) {
      call.id = idArg.value;
    } else if (key) {
      call.values[key.names[0]] = readValue(link.args[0], keyWidget(key), source);
    } else {
      call.extra.push(link.text);
    }
  }
  return call;
}

/** A new, empty recipe of a type. */
export function newCall(type: RecipeType, receiver: string, keyWidget: (key: RecipeKey) => Widget): RecipeCall {
  const values: Record<string, Value> = {};
  for (const key of type.keys) if (!key.excluded) values[key.names[0]] = emptyValue(keyWidget(key));
  return { type, receiver, values, id: '', extra: [] };
}

export interface Written {
  code: string;
  /** Keys a recipe needs that are still empty. */
  missing: string[];
  /** Keys that are set but cannot be written: in no matching constructor and without a function. */
  dropped: string[];
}

/**
 * The call as code. Picks the longest constructor whose keys are all set and adds the other set
 * keys as chained calls, e.g. `.xp(0.35)`.
 */
export function writeCall(call: RecipeCall, indent = ''): Written {
  const set = (name: string) => call.values[name] && !isEmpty(call.values[name]);
  const constructors = call.type.constructors.slice().sort((a, b) => b.length - a.length);
  const full = constructors.find((c) => c.every(set));
  const chosen = full ?? constructors[constructors.length - 1] ?? [];
  const missing = full ? [] : chosen.filter((name) => !set(name));
  const args = chosen.map((name) => (set(name) ? valueCode(call.values[name]) : "''"));
  const [namespace, path] = call.type.id.split(':');
  const head = call.short && typeForShort(call.short, [call.type]) ? `${call.receiver}.${call.short}` : `${call.receiver}.recipes.${namespace}.${path}`;
  const links: string[] = [];
  const dropped: string[] = [];
  for (const key of call.type.keys) {
    const name = key.names[0];
    if (key.excluded || chosen.includes(name) || !set(name)) continue;
    const fn = key.functions?.[0];
    if (fn) links.push(`.${fn}(${valueCode(call.values[name])})`);
    else dropped.push(name);
  }
  links.push(...call.extra);
  if (call.id.trim()) links.push(`.id(${quote(call.id.trim())})`);
  const base = `${head}(${args.join(', ')})`;
  const oneLine = base + links.join('');
  const code = oneLine.length <= 100 || links.length === 0 ? oneLine : [base, ...links.map((l) => `${indent}  ${l}`)].join('\n');
  return { code, missing, dropped };
}

// ------------------------------------------------------------ finding calls in a script

const OPTIONS = { ecmaVersion: 'latest', sourceType: 'script', allowReturnOutsideFunction: true } as const;

export interface FoundCall {
  call: RecipeCall;
  /** Offsets of the call expression in the script, to replace it. */
  start: number;
  end: number;
}

/**
 * The recipe call around `offset`, if any, and the event variable at that spot (the parameter of
 * the `ServerEvents.recipes` callback around it), for a new recipe.
 */
export function findAt(
  source: string,
  offset: number,
  types: RecipeType[],
  keyWidget: (key: RecipeKey) => Widget,
): { found: FoundCall | null; receiver: string | null } {
  let program;
  try {
    program = parse(source, OPTIONS);
  } catch {
    return { found: null, receiver: null };
  }
  let found: FoundCall | null = null;
  let receiver: string | null = null;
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
      n.callee.property.name === 'recipes' &&
      n.arguments.length >= 1
    ) {
      const callback = n.arguments[n.arguments.length - 1];
      if (callback.type === 'ArrowFunctionExpression' && callback.params[0]?.type === 'Identifier') {
        receiver = callback.params[0].name;
        inside = insertsInside(source, offset, callback);
      }
    }
    if (n.type === 'ExpressionStatement' && n.expression.type === 'CallExpression') {
      const call = readCall(n.expression, source, types, keyWidget);
      if (call) found = { call, start: n.expression.start, end: n.expression.end };
    }
    for (const value of Object.values(n)) if (value && typeof value === 'object') visit(value);
  };
  visit(program);
  // A new recipe goes below the cursor's line: on the event's closing line that would be outside it.
  if (!found && !inside) receiver = null;
  return { found, receiver };
}

/** Whether a piece of code is a single expression (for raw code fields). */
export function isExpression(code: string): boolean {
  try {
    const program = parse(`(${code}\n)`, OPTIONS);
    return program.body.length === 1 && program.body[0].type === 'ExpressionStatement';
  } catch {
    return false;
  }
}

export type { Expression };

// ------------------------------------------------------------ crafting grid

/** A shaped recipe as a grid: one ingredient id per cell, '' for empty, row by row. */
export interface Grid {
  size: number;
  cells: string[];
}

/** Whether a recipe type has a pattern and a key, so it can be shown as a grid. */
export function hasGrid(type: RecipeType): boolean {
  const names = new Set(type.keys.map((k) => k.names[0]));
  return names.has('pattern') && names.has('key');
}

/** Reads pattern rows and key into a grid; null if they hold anything a grid cannot show. */
export function gridFrom(pattern: Value | undefined, key: Value | undefined, minSize = 3): Grid | null {
  const rows = pattern?.kind === 'list' ? pattern.items : pattern && isEmpty(pattern) ? [] : null;
  const entries = key?.kind === 'pattern' ? key.entries : key && isEmpty(key) ? [] : null;
  if (!rows || !entries) return null;
  if (!rows.every((r) => r.kind === 'text') || !entries.every((e) => e.key.length === 1 && e.value.kind === 'ingredient')) return null;
  const lines = rows.map((r) => (r as { value: string }).value);
  const ids = new Map(entries.map((e) => [e.key, (e.value as { id: string }).id]));
  const size = Math.max(minSize, lines.length, ...lines.map((l) => l.length));
  if (size > 9) return null;
  const cells = new Array<string>(size * size).fill('');
  for (let r = 0; r < lines.length; r++) {
    for (let c = 0; c < lines[r].length; c++) {
      const ch = lines[r][c];
      if (ch === ' ') continue;
      const id = ids.get(ch);
      if (id === undefined) return null;
      cells[r * size + c] = id;
    }
  }
  return { size, cells };
}

/** Pattern rows and key for a grid: trimmed to the used area, one letter per ingredient. */
export function gridToValues(grid: Grid): { pattern: Value; key: Value } {
  const used = grid.cells.map((id, i) => ({ id: id.trim(), r: Math.floor(i / grid.size), c: i % grid.size })).filter((cell) => cell.id);
  if (used.length === 0) return { pattern: { kind: 'list', items: [] }, key: { kind: 'pattern', entries: [] } };
  const top = Math.min(...used.map((u) => u.r));
  const bottom = Math.max(...used.map((u) => u.r));
  const left = Math.min(...used.map((u) => u.c));
  const right = Math.max(...used.map((u) => u.c));
  const letters = new Map<string, string>();
  const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (const cell of used) if (!letters.has(cell.id)) letters.set(cell.id, ALPHABET[letters.size] ?? '?');
  const items: Value[] = [];
  for (let r = top; r <= bottom; r++) {
    let line = '';
    for (let c = left; c <= right; c++) line += letters.get(grid.cells[r * grid.size + c].trim()) ?? ' ';
    items.push({ kind: 'text', value: line });
  }
  return {
    pattern: { kind: 'list', items },
    key: { kind: 'pattern', entries: [...letters].map(([id, letter]) => ({ key: letter, value: { kind: 'ingredient', id } })) },
  };
}
