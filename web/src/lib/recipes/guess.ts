// A form for recipe types no script schema describes. The fields are guessed from recipes of
// that type the game already has: what each value looks like (an item, a tag, a number) and
// which keys only some of them have (optional ones). The form edits the recipe JSON in place,
// so anything it does not understand stays as it was.
import { resultKey } from '../target/syntax';

type Json = unknown;
type JsonObject = Record<string, Json>;

export type Shape =
  /** `{"item": "..."}` or `{"tag": "..."}`, edited as `minecraft:stone` or `#c:ingots`. */
  | { kind: 'ingredient' }
  /** `{"id": "...", "count": n}`, a result item; `count`: whether the game's recipes give one. */
  | { kind: 'stack'; count: boolean }
  /** `{"id": "...", "amount": n}`, a fluid. */
  | { kind: 'fluid' }
  | { kind: 'number'; integer: boolean }
  | { kind: 'bool' }
  /** A registry id like `minecraft:stone`. */
  | { kind: 'id' }
  /** `options`: the few values the game's recipes use (a mode, a category), offered to pick. */
  | { kind: 'text'; options?: string[] }
  | { kind: 'list'; of: Shape }
  | { kind: 'object'; fields: Field[] }
  /** Values that differ too much to guess: edited as JSON. */
  | { kind: 'raw' };

export interface Field {
  name: string;
  shape: Shape;
  /** Some recipes of the type leave it out. */
  optional: boolean;
}

const isObject = (v: Json): v is JsonObject => !!v && typeof v === 'object' && !Array.isArray(v);
const ID = /^#?[a-z0-9_.-]+:[a-z0-9_/.-]+$/;
const only = (o: JsonObject, allowed: string[]) => Object.keys(o).every((k) => allowed.includes(k));

function isIngredient(v: Json): boolean {
  if (!isObject(v)) return false;
  const keys = Object.keys(v);
  return keys.length === 1 && (typeof v.item === 'string' || typeof v.tag === 'string');
}
// 1.21 writes stacks as `{id, count, components}`, 1.20 as `{item, count, nbt}`; a bare `{item}` is an ingredient.
const isStack = (v: Json) =>
  isObject(v) &&
  (v.count === undefined || typeof v.count === 'number') &&
  ((typeof v.id === 'string' && only(v, ['id', 'count', 'components'])) ||
    (typeof v.item === 'string' && only(v, ['item', 'count', 'nbt']) && Object.keys(v).length > 1));

/** The key that holds a stack's item id: `id` (1.21) or `item` (1.20). */
export const stackKey = (v: Json): 'id' | 'item' => (isObject(v) && v.id === undefined && typeof v.item === 'string' ? 'item' : 'id');
const isFluid = (v: Json) => isObject(v) && typeof v.id === 'string' && typeof v.amount === 'number' && only(v, ['id', 'amount', 'components']);

/** The shape all the given values share; `raw` when they do not share one. */
export function shapeOf(values: Json[]): Shape {
  if (values.length === 0) return { kind: 'raw' };
  if (values.every((v) => typeof v === 'number'))
    return {
      kind: 'number',
      integer: values.every((v) => Number.isInteger(v)),
    };
  if (values.every((v) => typeof v === 'boolean')) return { kind: 'bool' };
  if (values.every((v) => typeof v === 'string')) {
    if (values.every((v) => ID.test(v as string))) return { kind: 'id' };
    const options = [...new Set(values as string[])].filter(Boolean).sort();
    return options.length && options.length <= 12 ? { kind: 'text', options } : { kind: 'text' };
  }
  if (values.every(isIngredient)) return { kind: 'ingredient' };
  if (values.every(isFluid)) return { kind: 'fluid' };
  if (values.every(isStack))
    return {
      kind: 'stack',
      count: values.some((v) => (v as JsonObject).count !== undefined),
    };
  if (values.every(Array.isArray)) {
    const items = (values as Json[][]).flat();
    return {
      kind: 'list',
      of: items.length ? shapeOf(items) : { kind: 'raw' },
    };
  }
  if (values.every(isObject)) return objectShape(values as JsonObject[]);
  return { kind: 'raw' };
}

function objectShape(objects: JsonObject[]): Shape {
  const names: string[] = [];
  for (const o of objects) for (const k of Object.keys(o)) if (!names.includes(k)) names.push(k);
  return {
    kind: 'object',
    fields: names.map((name) => {
      const present = objects.filter((o) => o[name] !== undefined).map((o) => o[name]);
      return {
        name,
        shape: shapeOf(present),
        optional: present.length < objects.length,
      };
    }),
  };
}

/** The fields of a recipe type, from recipes of it; `type` itself is not a field. */
export function guessFields(recipes: Json[]): Field[] {
  const objects = recipes.filter(isObject);
  const shape = objects.length ? objectShape(objects) : { kind: 'object' as const, fields: [] };
  return shape.kind === 'object' ? shape.fields.filter((f) => f.name !== 'type') : [];
}

/**
 * The fields to show for a value: the guessed ones, plus keys the value has that the guess does
 * not know (typed in the JSON, say), as raw fields, so nothing is hidden.
 */
export function fieldsFor(fields: Field[], value: JsonObject, skip: string[] = []): Field[] {
  const known = new Set(fields.map((f) => f.name));
  const extra = Object.keys(value)
    .filter((k) => !known.has(k) && !skip.includes(k))
    .map((name) => ({ name, shape: shapeOf([value[name]]), optional: true }));
  return [...fields.filter((f) => !skip.includes(f.name)), ...extra];
}

/** A fresh value for a field someone adds. */
export function emptyFor(shape: Shape): Json {
  switch (shape.kind) {
    case 'ingredient':
      return { item: '' };
    case 'stack':
      return shape.count ? { [resultKey()]: '', count: 1 } : { [resultKey()]: '' };
    case 'fluid':
      return { id: '', amount: 1000 };
    case 'number':
      return 0;
    case 'bool':
      return false;
    case 'id':
    case 'text':
      return '';
    case 'list':
      return [];
    case 'object':
      return Object.fromEntries(shape.fields.filter((f) => !f.optional).map((f) => [f.name, emptyFor(f.shape)]));
    case 'raw':
      return null;
  }
}

/** An ingredient as one line: `minecraft:stone` or `#c:ingots`. */
export const ingredientText = (v: Json) => (isObject(v) ? (typeof v.tag === 'string' ? `#${v.tag}` : String(v.item ?? '')) : '');
export const ingredientJson = (text: string): JsonObject => (text.trim().startsWith('#') ? { tag: text.trim().slice(1) } : { item: text.trim() });

/** Where a required id is still empty, as field paths like `result` or `ingredients[1]`. */
export function emptyIds(fields: Field[], value: JsonObject): string[] {
  const out: string[] = [];
  const walk = (shape: Shape, v: Json, path: string) => {
    if (shape.kind === 'ingredient' && !ingredientText(v).replace('#', '').trim()) out.push(path);
    else if ((shape.kind === 'stack' || shape.kind === 'fluid') && isObject(v) && !String(v.id ?? v.item ?? '').trim()) out.push(path);
    else if (shape.kind === 'list' && Array.isArray(v)) v.forEach((item, i) => walk(shape.of, item, `${path}[${i}]`));
    else if (shape.kind === 'object' && isObject(v)) for (const f of shape.fields) if (v[f.name] !== undefined) walk(f.shape, v[f.name], `${path}.${f.name}`);
  };
  for (const f of fields) if (value[f.name] !== undefined) walk(f.shape, value[f.name], f.name);
  return out;
}

/** What the picker should offer for an id, told by the field's name. */
export function pickKindFor(name: string): 'item' | 'fluid' | 'block' | 'entity' {
  const n = name.toLowerCase();
  if (n.includes('fluid')) return 'fluid';
  if (n.includes('block')) return 'block';
  if (n.includes('entity')) return 'entity';
  return 'item';
}

/** The id of the recipe's result (`result`, `output` or the first of `results`/`outputs`), or ''. */
export function resultIdOf(value: JsonObject | null): string {
  if (!value) return '';
  const idOf = (v: Json): string => {
    if (typeof v === 'string') return v;
    if (Array.isArray(v)) return v.length ? idOf(v[0]) : '';
    if (isObject(v)) return String(v.id ?? v.item ?? v.fluid ?? '');
    return '';
  };
  for (const key of ['result', 'output', 'results', 'outputs']) {
    const id = idOf(value[key]).trim();
    if (id && !id.startsWith('#')) return id;
  }
  return '';
}

/** A missing path from {@link emptyIds} (`ingredients[1].item`) as its field and position: `ingredients`, 2. */
export function missingField(path: string): { name: string; position: number | null } {
  const name = path.match(/^[^.[]+/)?.[0] ?? path;
  const index = path.slice(name.length).match(/^\[(\d+)\]/);
  return { name, position: index ? Number(index[1]) + 1 : null };
}
