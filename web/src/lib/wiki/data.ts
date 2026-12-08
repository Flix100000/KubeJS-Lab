// The shapes of the dump parts the server sends, and helpers to show them.

import { getDump } from '../api';
import { setMods, setTarget, targetOf, type Target } from '../target';

export type ScriptType = 'startup' | 'server' | 'client';

export interface Meta {
  minecraft: string;
  /** The NeoForge version; null on other loaders. */
  neoforge?: string | null;
  /** The game the mod runs in; missing on mods made before the 1.20.1 port (1.21.1, NeoForge, KubeJS 7). */
  target?: Partial<Target> | null;
  /** The loader's version on any loader. */
  loaderVersion?: string;
  kubejs: string;
  editor: string;
  mods: { id: string; name: string; version: string; description?: string }[];
  plugins: { className: string; mod?: string }[];
}

export interface EventEntry {
  name: string;
  scriptTypes: ScriptType[];
  eventClass?: string;
  mod?: string;
  hasResult: boolean;
  target?: string;
  targetRequired: boolean;
}

export interface EventGroup {
  name: string;
  mod?: string;
  events: EventEntry[];
}

export interface Binding {
  name: string;
  scriptTypes: ScriptType[];
  kind: 'class' | 'object' | 'value';
  type?: string;
  /** The mod its Java class ships in. */
  mod?: string;
}

export interface ClassIndex {
  bindings: Binding[];
  eventClasses: string[];
  packages: { name: string; classes: string[] }[];
  classCount: number;
  truncated: boolean;
}

export interface Param {
  name?: string;
  type: string;
}

export interface MethodEntry {
  name: string;
  isStatic: boolean;
  params: Param[];
  returns: string;
  varargs: boolean;
  property?: string;
  /** KubeJS' own description of the method (`@Info`), English only. */
  info?: string;
}

export interface ClassEntry {
  name: string;
  packageName: string;
  simpleName: string;
  kind: 'class' | 'interface' | 'enum' | 'record' | 'annotation';
  isAbstract: boolean;
  typeParams: string[];
  superclass?: string;
  interfaces: string[];
  enumConstants: string[];
  constructors: MethodEntry[];
  fields: { name: string; type: string; isStatic: boolean; isFinal: boolean }[];
  methods: MethodEntry[];
  mod?: string;
  error?: string;
}

export interface RecipeKey {
  names: string[];
  component: string;
  type?: string;
  role: 'input' | 'output' | 'other';
  optional: boolean;
  defaultValue?: string;
  excluded: boolean;
  /** Builder methods that set this value on a created recipe, e.g. `.experience(0.5)`. */
  functions?: string[];
  /** The component as a tree, e.g. `{ type: 'list', component: 'ingredient' }` or `{ type: 'float', min: 0 }`. */
  definition?: string | Record<string, unknown>;
}

export interface RecipeType {
  id: string;
  parent?: string;
  hidden: boolean;
  keys: RecipeKey[];
  constructors: string[][];
  functions: string[];
  /** The addon whose code makes this type scriptable, when that is not KubeJS itself. */
  addon?: string;
}

export interface RecipeNamespace {
  name: string;
  types: RecipeType[];
}

export interface Wrapper {
  type: string;
  string?: string;
  description?: string;
}

export interface RegistryInfo {
  name: string;
  entries: number;
  tags: number;
}

/** A block state property: `axis` with x, y, z, placed as y. */
export interface StateProperty {
  name: string;
  values: string[];
  defaultValue: string;
}

export interface RegistryEntry {
  id: string;
  name?: string;
  icon?: string;
  /** Blocks only. */
  states?: StateProperty[];
}

export interface RegistryContents {
  name: string;
  entries: RegistryEntry[];
  tags: { id: string; values: string[] }[];
}

/** Each part is fetched once per page load; the browser revalidates it with the ETag. */
const cache = new Map<string, Promise<unknown>>();

/**
 * Forgets what a reload can change (recipes, tags, data ids), so it is fetched again the next time
 * it is shown. The server sends it anew too; the ETag only saves the transfer when nothing changed.
 */
export function forgetReloadable(): void {
  for (const key of [...cache.keys()]) {
    if (key === 'recipes' || key === 'recipe-ids' || key === 'data-ids' || key.startsWith('registry?') || key.startsWith('loot-sources?') || key === 'advancements') cache.delete(key);
  }
}

function load<T>(part: string): Promise<T> {
  let promise = cache.get(part) as Promise<T> | undefined;
  if (!promise) {
    promise = getDump<T>(part);
    // A failed load may work on the next try, e.g. once the server is back.
    promise.catch(() => cache.delete(part));
    cache.set(part, promise);
  }
  return promise;
}

/** The meta; loading it also tells the editor which game it writes for. */
export const loadMeta = () =>
  load<Meta>('meta').then((meta) => {
    setTarget(targetOf(meta));
    setMods(meta.mods?.map((m) => m.id) ?? null);
    return meta;
  });
export const loadEvents = () => load<{ groups: EventGroup[] }>('events').then((d) => d.groups);
export const loadClassIndex = () => load<ClassIndex>('classes');
export const loadPackage = (name: string) =>
  load<{ classes: ClassEntry[] }>(`classes/package?name=${encodeURIComponent(name)}`).then((d) => d.classes);
export const loadRecipes = () => load<{ namespaces: RecipeNamespace[] }>('recipes').then((d) => d.namespaces);
export const loadWrappers = () => load<{ wrappers: Wrapper[] }>('wrappers').then((d) => d.wrappers);
export const loadRegistries = () => load<{ registries: RegistryInfo[] }>('registries').then((d) => d.registries);
export const loadRegistry = (name: string) => load<RegistryContents>(`registry?name=${encodeURIComponent(name)}`);
export const loadDataIds = () =>
  load<{ lootTables: string[]; predicates: string[]; itemModifiers: string[]; advancements: string[] }>('data-ids');
export interface BuilderRegistry {
  registry: string;
  defaultType: string | null;
  types: { type: string; builderClass: string; mod?: string }[];
}
/** What startup registry events can create: per registry the builder types and their classes. */
export const loadBuilders = () => load<{ registries: BuilderRegistry[] }>('builders').then((d) => d.registries);
/** A loaded recipe, as the recipe browser and the picker show it. */
export interface RecipeEntry {
  id: string;
  /** The recipe type, e.g. `minecraft:crafting`. */
  type?: string;
  /** The recipe's own type, as KubeJS filters name it: `minecraft:crafting_shaped`. */
  serializer?: string;
  output?: string;
  count?: number;
  /** One item per ingredient, null for an empty slot. */
  inputs?: (string | null)[];
  /** Every item any ingredient accepts. */
  uses?: string[];
  /** Grid width of a shaped recipe, 0 otherwise. */
  width?: number;
}
/** Every advancement the game has with its parent, icon and title (none for ones without a display). */
export const loadAdvancements = () =>
  load<{ advancements: { id: string; parent: string | null; icon: string | null; title: string | null; frame: string | null }[] }>('advancements').then((d) => d.advancements);

/** The loot tables that can give an item (`via` is "item", or the tag that listed it). */
export const loadLootSources = (item: string) =>
  load<{ sources: { table: string; via: string }[] }>(`loot-sources?item=${encodeURIComponent(item)}`).then((d) => d.sources);
export const loadRecipeIds = () => load<{ recipes: RecipeEntry[] }>('recipe-ids').then((d) => d.recipes);

/** Loads the class a full name points at, from its package. */
export async function loadClass(fullName: string): Promise<ClassEntry | undefined> {
  const index = await loadClassIndex();
  const pkg = index.packages.find((p) => fullName.startsWith(`${p.name}.`) && p.classes.includes(fullName.slice(p.name.length + 1)));
  if (!pkg) return undefined;
  return (await loadPackage(pkg.name)).find((c) => c.name === fullName);
}

const OBJECT_METHODS = new Set(['equals', 'hashCode', 'toString', 'getClass', 'wait', 'notify', 'notifyAll']);

/** Methods of a class and everything it extends, grouped by name; instance or static ones. */
export async function methodsOf(className: string, statics: boolean): Promise<{ owner: string; methods: Map<string, MethodEntry[]> }> {
  const methods = new Map<string, MethodEntry[]>();
  const seen = new Set<string>();
  const queue = [className];
  while (queue.length > 0) {
    const name = queue.shift()!.replace(/<.*$/, '');
    if (seen.has(name) || name === 'java.lang.Object') continue;
    seen.add(name);
    const entry = await loadClass(name).catch(() => undefined);
    if (!entry) continue;
    for (const method of entry.methods) {
      if (method.isStatic !== statics || OBJECT_METHODS.has(method.name)) continue;
      const list = methods.get(method.name) ?? [];
      const signature = method.params.map((p) => p.type).join(',');
      if (!list.some((m) => m.params.map((p) => p.type).join(',') === signature)) list.push(method);
      methods.set(method.name, list);
    }
    // Static methods belong to the class itself; instance ones are inherited.
    if (!statics) {
      if (entry.superclass) queue.push(entry.superclass);
      queue.push(...entry.interfaces);
    }
  }
  return { owner: shortName(className), methods: new Map([...methods.entries()].sort(([a], [b]) => a.localeCompare(b))) };
}

/** Full class names in the dump, for turning type names into links. */
export async function knownClasses(): Promise<Set<string>> {
  const index = await loadClassIndex();
  const set = new Set<string>();
  for (const pkg of index.packages) for (const name of pkg.classes) set.add(`${pkg.name}.${name}`);
  return set;
}

/** One piece of a type as shown: plain text, or a class name that may be a link. */
export interface TypePart {
  text: string;
  className?: string;
}

/**
 * Splits a Java type like `java.util.List<net.minecraft.world.item.ItemStack>` into readable
 * pieces: `List`, `<`, `ItemStack`, `>`. Each class name keeps its full name for linking.
 */
export function typeParts(type: string): TypePart[] {
  const parts: TypePart[] = [];
  const pattern = /[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*/g;
  let last = 0;
  for (const match of type.matchAll(pattern)) {
    const start = match.index ?? 0;
    if (start > last) parts.push({ text: type.slice(last, start) });
    const full = match[0];
    const isQualified = full.includes('.');
    parts.push({ text: shortName(full), className: isQualified ? full : undefined });
    last = start + full.length;
  }
  if (last < type.length) parts.push({ text: type.slice(last) });
  return parts;
}

/** `net.minecraft.world.item.ItemStack` → `ItemStack`; nested `Outer$Inner` → `Outer.Inner`. */
export function shortName(name: string): string {
  return name.slice(name.lastIndexOf('.') + 1).replaceAll('$', '.');
}

export function shortType(type: string): string {
  return typeParts(type).map((p) => p.text).join('');
}

/** Which mod an id belongs to: the part before the colon. */
export function namespaceOf(id: string): string {
  return id.includes(':') ? id.split(':')[0] : 'minecraft';
}
