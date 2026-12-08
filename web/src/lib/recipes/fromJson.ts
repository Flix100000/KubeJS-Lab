// A recipe the game has loaded, as data pack JSON, turned into the call the recipe form edits.
// Where the JSON holds something the form cannot show (custom ingredients, components on the
// result, keys the schema does not know), the recipe is written as `event.custom(json)` instead.

import type { RecipeType } from '../wiki/data';
import type { RecipeCatalog } from './catalog';
import { emptyValue, newCall, quote, type RecipeCall, type Value, type Widget } from './model';
import { resultId } from '../target/syntax';

type Json = any;

class Unreadable extends Error {}

/** An ingredient as KubeJS writes it: `minecraft:stick` or `#c:rods/wooden`. */
function ingredientId(json: Json): string {
  if (typeof json === 'string') return json;
  // Any one of several: KubeJS reads `[minecraft:coal, minecraft:charcoal]` as such a list.
  if (Array.isArray(json) && json.length > 0) return `[${json.map(ingredientId).join(', ')}]`;
  if (json && typeof json === 'object' && !Array.isArray(json)) {
    const keys = Object.keys(json);
    if (keys.length === 1 && typeof json.item === 'string') return json.item;
    if (keys.length === 1 && typeof json.tag === 'string') return `#${json.tag}`;
    if (keys.length === 1 && typeof json.fluid === 'string') return json.fluid;
  }
  throw new Unreadable();
}

function readJsonValue(json: Json, widget: Widget): Value {
  switch (widget.kind) {
    case 'item': {
      if (typeof json === 'string') return { kind: 'item', id: json, count: 1, components: '' };
      // `{id, count}` on 1.21, `{item, count}` on 1.20.
      const id = resultId(json);
      if (id === null) throw new Unreadable();
      // Components (or NBT) on a result need SNBT the form writes itself; such recipes stay JSON.
      if (Object.keys(json).some((k) => k !== 'id' && k !== 'item' && k !== 'count')) throw new Unreadable();
      return { kind: 'item', id, count: typeof json.count === 'number' ? json.count : 1, components: '' };
    }
    case 'ingredient':
      return { kind: 'ingredient', id: ingredientId(json) };
    case 'bool':
      if (typeof json !== 'boolean') throw new Unreadable();
      return { kind: 'bool', value: json };
    case 'number':
      if (typeof json !== 'number') throw new Unreadable();
      return { kind: 'number', value: String(json) };
    case 'text':
    case 'enum':
      if (typeof json !== 'string') throw new Unreadable();
      return { kind: widget.kind, value: json };
    case 'list':
      if (!Array.isArray(json)) throw new Unreadable();
      return { kind: 'list', items: json.map((item) => readJsonValue(item, widget.of)) };
    case 'pattern':
      if (!json || typeof json !== 'object' || Array.isArray(json)) throw new Unreadable();
      return { kind: 'pattern', entries: Object.entries(json).map(([key, value]) => ({ key, value: readJsonValue(value, widget.of) })) };
    case 'code':
      return { kind: 'code', code: JSON.stringify(json) };
  }
}

/** The recipe as a form call, or null if the JSON holds more than the form can show. */
export function callFromJson(json: Json, catalog: RecipeCatalog, receiver: string): RecipeCall | null {
  if (!json || typeof json !== 'object' || typeof json.type !== 'string') return null;
  const type: RecipeType | undefined = catalog.types.find((t) => t.id === json.type);
  if (!type) return null;
  const call = newCall(type, receiver, catalog.keyWidget);
  const known = new Set<string>(['type']);
  try {
    for (const key of type.keys) {
      key.names.forEach((n) => known.add(n));
      if (key.excluded) continue;
      const name = key.names.find((n) => json[n] !== undefined);
      if (name === undefined) continue;
      const widget = catalog.keyWidget(key);
      const value = readJsonValue(json[name], widget);
      // A default the game wrote out (category "misc", group "") is left to the form's default.
      if ((value.kind === 'text' || value.kind === 'enum') && key.optional && (value.value === '' || value.value === key.defaultValue?.replace(/^"|"$/g, ''))) {
        call.values[key.names[0]] = emptyValue(widget);
        continue;
      }
      call.values[key.names[0]] = value;
    }
  } catch (error) {
    if (error instanceof Unreadable) return null;
    throw error;
  }
  // The recipe book group: every KubeJS recipe has `.group('...')`, and vanilla writes it often.
  if (!type.keys.some((k) => k.names.includes('group')) && json.group !== undefined) {
    if (typeof json.group !== 'string') return null;
    known.add('group');
    if (json.group) call.extra.push(`.group(${quote(json.group)})`);
  }
  if (Object.keys(json).some((k) => !known.has(k))) return null;
  return call;
}

/** The fallback: the JSON as it is, which KubeJS takes for any recipe type. */
export function customCall(json: Json, receiver: string, id: string, indent: string): string {
  const body = JSON.stringify(json, null, 2).split('\n').join(`\n${indent}`);
  return `${receiver}.custom(${body})${id ? `.id(${JSON.stringify(id).replace(/^"|"$/g, "'")})` : ''}`;
}
