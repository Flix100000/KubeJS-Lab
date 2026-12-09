// Teaches KubeJS a recipe type it has no fields for: a recipe schema written from recipes of that
// type the game has loaded. KubeJS 6 takes schemas from a startup script
// (`StartupEvents.recipeSchemaRegistry`), so the type gets a real form and
// `event.recipes.<mod>.<type>(...)` without any addon, after a restart.

import { quote } from '../forms/calls';

export type SchemaRole = 'input' | 'output' | 'other';

export interface SchemaKey {
  name: string;
  role: SchemaRole;
  /** KubeJS 6's component for one value (`inputItem`, `ticks`, ...); `list` makes it an array. */
  component: string;
  list: boolean;
  /** The key is missing from some of the recipes seen: written as optional. */
  optional: boolean;
  /** The recipes disagree about the value: the key is left out of the schema (recipes keep it). */
  mixed: boolean;
}

/** Components the form offers: KubeJS 6's own names (`event.components`). */
export const COMPONENTS = [
  'inputItem',
  'outputItem',
  'inputFluid',
  'outputFluid',
  'inputBlock',
  'outputBlock',
  'id',
  'anyString',
  'bool',
  'intNumber',
  'anyIntNumber',
  'floatNumber',
  'anyFloatNumber',
  'ticks',
  'ignore',
] as const;

/** Keys every recipe has that are not part of its fields. */
const SKIPPED = new Set(['type', 'conditions', 'forge:conditions', 'fabric:load_conditions']);
const OUTPUT_NAME = /^(result|results|output|outputs|product|products|byproduct|byproducts|fluid_result|fluid_results|fluid_output|item_output)$/i;
const TIME_NAME = /(time|duration|ticks)/i;
const ID = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/;
const NUMBERS = new Set(['intNumber', 'anyIntNumber', 'floatNumber', 'anyFloatNumber', 'ticks']);
/** Components with a ready array form; any other list is written with `.asArray()`. */
const ARRAYS = new Set(['inputItem', 'outputItem', 'inputFluid', 'outputFluid']);

type Json = unknown;
const isObject = (v: Json): v is Record<string, Json> => v !== null && typeof v === 'object' && !Array.isArray(v);

/** The component that reads one value. Items and fluids get their side from the key's name. */
export function classify(name: string, value: Json): string {
  const output = OUTPUT_NAME.test(name);
  if (typeof value === 'boolean') return 'bool';
  if (typeof value === 'number') {
    if (Number.isInteger(value)) return TIME_NAME.test(name) && value >= 0 ? 'ticks' : value >= 0 ? 'intNumber' : 'anyIntNumber';
    return value >= 0 ? 'floatNumber' : 'anyFloatNumber';
  }
  if (typeof value === 'string') return ID.test(value) ? 'id' : 'anyString';
  if (isObject(value)) {
    if (typeof value.fluid === 'string' || typeof value.fluidTag === 'string' || typeof value.fluid_tag === 'string') return output ? 'outputFluid' : 'inputFluid';
    if (typeof value.item === 'string' || typeof value.tag === 'string') return output ? 'outputItem' : 'inputItem';
    if (typeof value.block === 'string' || typeof value.Name === 'string') return output ? 'outputBlock' : 'inputBlock';
  }
  return 'ignore';
}

export function roleOf(component: string): SchemaRole {
  if (component.startsWith('output')) return 'output';
  if (component.startsWith('input')) return 'input';
  return 'other';
}

/** One key from the values it had in each recipe (missing ones left out of the list). */
function keyFrom(name: string, values: Json[], recipes: number): SchemaKey {
  // A list of items is a list; an ingredient may also be written as a list of alternatives, which
  // reads the same way for KubeJS's input item component.
  const isList = values.some((v) => Array.isArray(v)) && (OUTPUT_NAME.test(name) || /s$/.test(name));
  const flat = values.flatMap((v) => (Array.isArray(v) ? v : [v]));
  const kinds = flat.map((v) => classify(name, v));
  const counts = new Map<string, number>();
  for (const k of kinds) counts.set(k, (counts.get(k) ?? 0) + 1);
  let component = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'ignore';
  const mixed = counts.size > 1;
  // An id and a plain string are the same to a person: the looser one covers both.
  if (mixed && [...counts.keys()].every((k) => k === 'id' || k === 'anyString')) component = 'anyString';
  else if (mixed && [...counts.keys()].every((k) => NUMBERS.has(k))) {
    // JSON writes 0.0 as 0: whole and fractional numbers of one field are fractional numbers.
    component = kinds.some((k) => k.startsWith('any')) ? 'anyFloatNumber' : 'floatNumber';
  } else if (mixed) component = 'ignore';
  return {
    name,
    role: roleOf(component),
    component,
    list: isList && component !== 'ignore',
    optional: values.length < recipes,
    mixed: component === 'ignore',
  };
}

/** The keys of a recipe type from recipes of it: outputs first, then inputs, then the rest; required before optional. */
export function buildKeys(samples: Record<string, Json>[]): SchemaKey[] {
  const names: string[] = [];
  for (const sample of samples) for (const key of Object.keys(sample)) if (!SKIPPED.has(key) && !names.includes(key)) names.push(key);
  const keys = names.map((name) =>
    keyFrom(
      name,
      samples.filter((s) => name in s).map((s) => s[name]),
      samples.length,
    ),
  );
  const rank = (k: SchemaKey) => (k.optional ? 3 : 0) + (k.role === 'output' ? 0 : k.role === 'input' ? 1 : 2);
  return keys.sort((a, b) => rank(a) - rank(b));
}

/** The component a key's role asks for: an item key marked "result" reads as an output item. */
function componentOf(key: SchemaKey): string {
  const side = key.component.match(/^(input|output)(Item|Fluid|Block)$/);
  if (side && key.role !== 'other') return `${key.role}${side[2]}`;
  return key.component;
}

/** One key as KubeJS 6 builds it: `Components.get('inputItem')().key('ingredient')`. */
function keyCode(key: SchemaKey): string {
  const component = componentOf(key);
  const base = key.list && ARRAYS.has(component) ? `Components.get(${quote(`${component}Array`)})()` : `Components.get(${quote(component)})()${key.list ? '.asArray()' : ''}`;
  let out = `${base}.key(${quote(key.name)})`;
  if (key.optional) {
    if (key.list) out += '.defaultOptional()';
    else if (component === 'bool') out += '.optional(false)';
    else if (NUMBERS.has(component)) out += '.optional(0)';
    else out += '.defaultOptional()';
  }
  return out;
}

/** The startup script: one `registerBasic` for the type, keys in the order given. */
export function schemaScript(type: string, keys: SchemaKey[]): string {
  const [ns, path] = splitType(type);
  const used = keys.filter((k) => k.component !== 'ignore');
  return [
    `// ${type}: fields for event.recipes.${ns}.${path}(...) (written by KubeJS Lab, read at game start)`,
    'StartupEvents.recipeSchemaRegistry(event => {',
    '  const Components = event.components',
    `  event.namespace(${quote(ns)}).registerBasic(${quote(path)},`,
    used.map((k) => `    ${keyCode(k)}`).join(',\n'),
    '  )',
    '})',
    '',
  ].join('\n');
}

const splitType = (type: string): [string, string] =>
  type.includes(':') ? [type.slice(0, type.indexOf(':')), type.slice(type.indexOf(':') + 1)] : ['minecraft', type];

/** Where the schema of a recipe type is written: `create:mixing` → startup_scripts/recipe_schemas/create_mixing.js. */
export function schemaPath(type: string): string {
  const [ns, path] = splitType(type);
  return `startup_scripts/recipe_schemas/${ns}_${path.replace(/[^a-z0-9_]/g, '_')}.js`;
}
