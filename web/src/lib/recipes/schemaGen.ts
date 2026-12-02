// Teaches KubeJS a recipe type it has no fields for: a recipe schema written from recipes of that
// type the game has loaded. KubeJS 7 reads these as JSON from `kubejs/data/<ns>/kubejs/recipe_schema/`,
// so the type gets a real form (and `event.recipes.<mod>.<type>(...)`) without any addon.

export type SchemaRole = 'input' | 'output' | 'other';

/** A component type as the schema file writes it: a name, or an object for the parametrised ones. */
export type ComponentType = string | { type: string; [key: string]: unknown };

export interface SchemaKey {
  name: string;
  role: SchemaRole;
  /** The component of one value; `list` wraps it as a list. */
  component: string;
  list: boolean;
  /** Written as `{ "type": "float" }` and the like, where the plain name cannot be negative-safe. */
  signed: boolean;
  /** The key is missing from some of the recipes seen: written as optional. */
  optional: boolean;
  /** Where the types the recipes use disagree, the key keeps its value as it is. */
  mixed: boolean;
}

/** Component types the form offers; the schema file knows more, these are the ones that can be guessed. */
export const COMPONENTS = [
  'ingredient',
  'item_stack',
  'sized_ingredient',
  'flat_sized_ingredient',
  'fluid_ingredient',
  'flat_sized_fluid_ingredient',
  'fluid_stack',
  'item_tag',
  'block',
  'id',
  'string',
  'boolean',
  'non_negative_int',
  'positive_int',
  'non_negative_float',
  'int',
  'float',
  'ticks',
  'seconds',
  'ignore',
] as const;

/** Keys every recipe has that are not part of its fields. */
const SKIPPED = new Set(['type', 'neoforge:conditions', 'fabric:load_conditions', 'conditions']);
const OUTPUT_NAME = /^(result|results|output|outputs|product|products|byproduct|byproducts|fluid_result|fluid_results|fluid_output|item_output)$/i;
const TIME_NAME = /(time|duration|ticks)/i;
const ID = /^#?[a-z0-9_.-]+:[a-z0-9_./-]+$/;
const NUMBERS = new Set(['non_negative_int', 'non_negative_float', 'int', 'float']);

type Json = unknown;
const isObject = (v: Json): v is Record<string, Json> => v !== null && typeof v === 'object' && !Array.isArray(v);

/** The component that reads one value, and whether a signed number type is needed. */
export function classify(name: string, value: Json): { component: string; signed: boolean } {
  if (typeof value === 'boolean') return { component: 'boolean', signed: false };
  if (typeof value === 'number') {
    if (Number.isInteger(value)) {
      if (TIME_NAME.test(name) && value >= 0) return { component: 'ticks', signed: false };
      return value >= 0 ? { component: 'non_negative_int', signed: false } : { component: 'int', signed: true };
    }
    return value >= 0 ? { component: 'non_negative_float', signed: false } : { component: 'float', signed: true };
  }
  if (typeof value === 'string') return { component: ID.test(value) && !value.startsWith('#') ? 'id' : 'string', signed: false };
  if (isObject(value)) {
    const keys = Object.keys(value);
    if (typeof value.fluid === 'string' || typeof value.fluid_tag === 'string') {
      return { component: keys.includes('amount') ? 'flat_sized_fluid_ingredient' : 'fluid_ingredient', signed: false };
    }
    if (typeof value.id === 'string' && keys.includes('amount')) return { component: 'fluid_stack', signed: false };
    if (typeof value.id === 'string') return { component: 'item_stack', signed: false };
    if (isObject(value.ingredient) || Array.isArray(value.ingredient)) return { component: 'sized_ingredient', signed: false };
    if ((typeof value.item === 'string' || typeof value.tag === 'string') && keys.includes('count')) return { component: 'flat_sized_ingredient', signed: false };
    if (typeof value.item === 'string' || typeof value.tag === 'string') return { component: 'ingredient', signed: false };
  }
  return { component: 'ignore', signed: false };
}

/** The role from the key's name, else from what it holds. */
export function roleOf(name: string, component: string): SchemaRole {
  if (OUTPUT_NAME.test(name)) return 'output';
  if (['ingredient', 'sized_ingredient', 'flat_sized_ingredient', 'fluid_ingredient', 'flat_sized_fluid_ingredient', 'item_tag'].includes(component)) return 'input';
  return 'other';
}

/** One key from the values it had in each recipe (missing ones left out of the list). */
function keyFrom(name: string, values: Json[], recipes: number): SchemaKey {
  const flat = values.flatMap((v) => (Array.isArray(v) ? (v.length > 0 ? v : []) : [v]));
  const isList = values.some((v) => Array.isArray(v));
  const kinds = flat.map((v) => classify(name, v));
  const counts = new Map<string, number>();
  for (const k of kinds) counts.set(k.component, (counts.get(k.component) ?? 0) + 1);
  let component = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'ignore';
  const mixed = counts.size > 1;
  // An id and a plain string are the same to a person: the looser one covers both.
  if (mixed && [...counts.keys()].every((k) => k === 'id' || k === 'string')) component = 'string';
  else if (mixed && [...counts.keys()].every((k) => NUMBERS.has(k))) {
    // JSON writes 0.0 as 0: whole and fractional numbers of one field are fractional numbers.
    component = kinds.some((k) => k.signed) ? 'float' : 'non_negative_float';
  } else if (mixed) component = 'ignore';
  return {
    name,
    role: roleOf(name, component),
    component,
    list: isList && component !== 'ignore',
    signed: kinds.some((k) => k.signed),
    optional: values.length < recipes,
    mixed: mixed && component === 'ignore',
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

/**
 * What an optional key holds when a script does not set it. Numbers and booleans get a neutral
 * value; anything else "null" (`default_optional`), which writes nothing. An empty string would
 * fail: KubeJS' string component refuses it.
 */
function optionalDefault(key: SchemaKey): { optional: unknown } | { default_optional: true } {
  if (key.list) return { default_optional: true };
  if (key.component === 'boolean') return { optional: false };
  if (['non_negative_int', 'positive_int', 'int', 'ticks', 'seconds', 'non_negative_float', 'float'].includes(key.component)) {
    return { optional: key.component === 'positive_int' ? 1 : 0 };
  }
  return { default_optional: true };
}

function typeOf(key: SchemaKey): ComponentType {
  const one: ComponentType = key.signed && key.component === 'int' ? { type: 'int' } : key.signed && key.component === 'float' ? { type: 'float' } : key.component;
  return key.list ? { type: 'list', component: one } : one;
}

/** The schema file as KubeJS reads it. */
export function schemaJson(keys: SchemaKey[]): string {
  const out = {
    keys: keys.map((key) => ({
      name: key.name,
      ...(key.role === 'other' ? {} : { role: key.role }),
      type: typeOf(key),
      ...(key.optional ? optionalDefault(key) : {}),
    })),
  };
  return `${JSON.stringify(out, null, 2)}\n`;
}

/** Where the schema of a recipe type is written: `create:mixing` → data/create/kubejs/recipe_schema/mixing.json. */
export function schemaPath(type: string): string {
  const [ns, path] = type.includes(':') ? [type.slice(0, type.indexOf(':')), type.slice(type.indexOf(':') + 1)] : ['minecraft', type];
  return `data/${ns}/kubejs/recipe_schema/${path}.json`;
}
