// Everything one mod brings to scripts, told by where the Java code comes from. Used by the home
// page, the mod list and each mod's page.

import type { BuilderRegistry, ClassIndex, EventGroup, Meta, RecipeNamespace } from './data';

export interface PackData {
  meta: Meta | null;
  groups: EventGroup[];
  namespaces: RecipeNamespace[];
  classIndex: ClassIndex | null;
  builders: BuilderRegistry[];
}

export function modParts(modId: string, d: PackData) {
  const allTypes = d.namespaces.flatMap((ns) => ns.types);
  const ownNamespace = d.namespaces.find((ns) => ns.name === modId);
  return {
    groups: d.groups.filter((g) => g.mod === modId),
    bindings: (d.classIndex?.bindings ?? []).filter((b) => b.mod === modId),
    // Recipe types of the mod's own namespace, and types of other mods this one makes scriptable.
    ownRecipes: ownNamespace?.types ?? [],
    addedRecipes: allTypes.filter((tp) => tp.addon === modId && !tp.id.startsWith(`${modId}:`)),
    // Who makes this mod's recipe types scriptable, when that is another mod.
    helpedBy: [...new Set((ownNamespace?.types ?? []).map((tp) => tp.addon).filter((a): a is string => !!a && a !== modId))],
    builderTypes: d.builders.flatMap((r) => r.types.map((tp) => ({ ...tp, registry: r.registry }))).filter((tp) => tp.mod === modId),
    plugins: (d.meta?.plugins ?? []).filter((plugin) => plugin.mod === modId),
  };
}

export function modCounts(modId: string, d: PackData) {
  const p = modParts(modId, d);
  return {
    events: p.groups.reduce((sum, g) => sum + g.events.length, 0),
    bindings: p.bindings.length,
    recipes: p.ownRecipes.length + p.addedRecipes.length,
    builders: p.builderTypes.length,
    // KubeJS itself ships the base plugin; it is not an addon of itself.
    addon: p.plugins.length > 0 && modId !== 'kubejs',
  };
}
