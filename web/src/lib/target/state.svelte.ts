// The game the editor writes for. The mod reports it in the dump's meta; without one it is the
// game this branch was made for: Minecraft 1.21.1, NeoForge, KubeJS 7. Every generator and parser
// that differs between games asks here instead of hardcoding one game's names and syntax.

export type Loader = 'neoforge' | 'forge' | 'fabric';

export interface Target {
  minecraft: string;
  /** The KubeJS generation: 7 (Minecraft 1.21) or 6 (Minecraft 1.20). */
  kubejs: 6 | 7;
  loader: Loader;
}

export const DEFAULT_TARGET: Target = { minecraft: '1.21.1', kubejs: 7, loader: 'neoforge' };

/** The target a dump's meta names; the default for a mod that names none. */
export function targetOf(meta: { target?: Partial<Target> | null } | null | undefined): Target {
  const t = meta?.target;
  if (!t) return DEFAULT_TARGET;
  const kubejs = t.kubejs === 6 ? 6 : 7;
  const loader: Loader = t.loader === 'forge' || t.loader === 'fabric' ? t.loader : 'neoforge';
  return { minecraft: t.minecraft || (kubejs === 6 ? '1.20.1' : '1.21.1'), kubejs, loader };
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

/** KubeJS 6 on Minecraft 1.20: the older names, syntax and folders. */
export const isLegacy = (t: Target = current) => t.kubejs === 6;

/** The loader's name as its makers write it. */
export const loaderName = (t: Target = current) => ({ neoforge: 'NeoForge', forge: 'Forge', fabric: 'Fabric' })[t.loader];
