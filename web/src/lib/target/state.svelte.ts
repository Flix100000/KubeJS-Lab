// The game the editor writes for: Minecraft 1.20.1 with KubeJS 6, on Forge or Fabric. The mod
// reports its loader in the dump's meta; until the meta is there the editor assumes Forge.
// Generators and parsers that differ between the loaders ask here instead of hardcoding one.

export type Loader = 'forge' | 'fabric';

export interface Target {
  minecraft: string;
  loader: Loader;
}

export const DEFAULT_TARGET: Target = { minecraft: '1.20.1', loader: 'forge' };

/** The target a dump's meta names; Forge for a meta without one. */
export function targetOf(meta: { target?: Partial<Target> | null } | null | undefined): Target {
  const t = meta?.target;
  return { minecraft: t?.minecraft || DEFAULT_TARGET.minecraft, loader: t?.loader === 'fabric' ? 'fabric' : 'forge' };
}

let current = $state<Target>(DEFAULT_TARGET);

/** The game the editor writes for right now. */
export const getTarget = (): Target => current;

/** Set once the meta is loaded, before the first form opens. */
export function setTarget(target: Target) {
  current = target;
}

let mods = $state<Set<string> | null>(null);

/** The mods the game reports, set with the target; null before the meta is there. */
export const getMods = (): Set<string> | null => mods;
export function setMods(ids: string[] | null) {
  mods = ids ? new Set(ids) : null;
}

/** The loader's name as its makers write it. */
export const loaderName = (t: Target = current) => ({ forge: 'Forge', fabric: 'Fabric' })[t.loader];
