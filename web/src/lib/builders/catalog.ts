// What the startup form needs from the dump: the registries and builder types KubeJS can create,
// and the form fields of each builder class.

import { loadBuilders, loadClass, methodsOf, type BuilderRegistry } from '../wiki/data';
import type { Node } from 'acorn';
import { fieldsOf, readBuilder, registryId, type BuilderCall, type Field } from './model';

export interface BuilderCatalog {
  registries: BuilderRegistry[];
  /** Fields for a registry and a type as written in `create(id, type)` ('' = default). */
  fields(registry: string, type: string): Promise<Field[]>;
  enums: Map<string, string[]>;
}

/**
 * Types that are not enums but take a name from a fixed list, as KubeJS reads them: tool tiers by
 * the name of Minecraft's `Tiers` (others come from `toolTierRegistry`), armour materials by id.
 */
const PSEUDO_ENUMS: [string, string[]][] = [
  ['net.minecraft.world.item.Tier', ['wood', 'stone', 'iron', 'gold', 'diamond', 'netherite']],
  ['net.minecraft.core.Holder<net.minecraft.world.item.ArmorMaterial>', ['leather', 'chainmail', 'iron', 'gold', 'diamond', 'turtle', 'netherite', 'armadillo']],
];

let loading: Promise<BuilderCatalog> | null = null;

export function loadBuilderCatalog(): Promise<BuilderCatalog> {
  loading ??= build().catch((error) => {
    loading = null;
    throw error;
  });
  return loading;
}

/** The builder type a `create` call means: `sword`, `kubejs:sword` or none for the default. */
export function builderType(registry: BuilderRegistry, type: string) {
  if (!type) return registry.types.find((t) => t.type === registry.defaultType) ?? null;
  return registry.types.find((t) => t.type === type || t.type.split(':')[1] === type) ?? null;
}

/** Reads a `create` call, with the fields of every type of its registry loaded first. */
export async function readBuilderCall(catalog: BuilderCatalog, expression: Node, source: string, registry: string): Promise<BuilderCall | null> {
  const entry = catalog.registries.find((r) => r.registry === registryId(registry));
  if (!entry) return null;
  const byType = new Map<string, Field[]>();
  byType.set('', await catalog.fields(entry.registry, ''));
  for (const type of entry.types) {
    const fields = await catalog.fields(entry.registry, type.type);
    byType.set(type.type, fields);
    byType.set(type.type.split(':')[1], fields);
  }
  return readBuilder(expression, source, registry, (type) => byType.get(type) ?? byType.get('') ?? []);
}

async function build(): Promise<BuilderCatalog> {
  const registries = await loadBuilders();
  const enums = new Map<string, string[]>(PSEUDO_ENUMS);
  const fieldCache = new Map<string, Promise<Field[]>>();

  async function fieldsOfClass(className: string): Promise<Field[]> {
    const { methods } = await methodsOf(className, false);
    // Parameters of an enum type get a dropdown with its constants.
    const types = new Set<string>();
    for (const list of methods.values()) for (const m of list) for (const p of m.params) if (/^[a-z][\w.]*\.[A-Z][\w$]*$/.test(p.type)) types.add(p.type);
    await Promise.all(
      [...types].filter((name) => !enums.has(name)).map(async (name) => {
        const entry = await loadClass(name).catch(() => undefined);
        if (entry?.kind === 'enum') enums.set(name, entry.enumConstants.map((c) => c.toLowerCase()));
      }),
    );
    return fieldsOf(methods, new Set(enums.keys()));
  }

  return {
    registries,
    enums,
    fields(registry, type) {
      const entry = registries.find((r) => r.registry === registry);
      const builder = entry ? builderType(entry, type) : null;
      if (!builder) return Promise.resolve([]);
      let fields = fieldCache.get(builder.builderClass);
      if (!fields) {
        fields = fieldsOfClass(builder.builderClass);
        fieldCache.set(builder.builderClass, fields);
      }
      return fields;
    },
  };
}
