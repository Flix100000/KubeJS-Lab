// Common tags: the shared names mods agree on. Forge on 1.20 has `forge:ingots/iron`, Fabric
// `c:iron_ingots`.
import { getTarget, type Target } from './index';

/** `ingots`, `iron` → the loader's common tag for iron ingots (no `#`). Without a material, the group tag. */
export function commonTag(group: string, material?: string, t: Target = getTarget()): string {
  if (t.loader === 'forge') return material ? `forge:${group}/${material}` : `forge:${group}`;
  return material ? `c:${material}_${group}` : `c:${group}`;
}

/** The common namespace mods use for shared tags on the loader. */
export const commonNamespace = (t: Target = getTarget()) => (t.loader === 'forge' ? 'forge' : 'c');

/** A biome tag such as `is_desert`, as the loader names it. */
export function biomeTag(name: string, t: Target = getTarget()): string {
  return t.loader === 'forge' ? `forge:${name}` : `c:${name.replace(/^is_/, '')}`;
}

/** Namespaces of tags every pack has, mods or not. */
export const BUILTIN_TAG_NAMESPACES = ['minecraft', 'c', 'forge', 'fabric'];
