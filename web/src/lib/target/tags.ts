// Common tags: the shared names mods agree on. NeoForge and Fabric on 1.21 use `c:ingots/iron`;
// Forge on 1.20 has `forge:ingots/iron`, Fabric on 1.20 `c:iron_ingots`.
import { getTarget, isLegacy, type Target } from './index';

/** `ingots`, `iron` → the target's common tag for iron ingots (no `#`). Without a material, the group tag. */
export function commonTag(group: string, material?: string, t: Target = getTarget()): string {
  if (!isLegacy(t)) return material ? `c:${group}/${material}` : `c:${group}`;
  if (t.loader === 'forge') return material ? `forge:${group}/${material}` : `forge:${group}`;
  return material ? `c:${material}_${group}` : `c:${group}`;
}

/** The common namespace mods use for shared tags on the target. */
export const commonNamespace = (t: Target = getTarget()) => (isLegacy(t) && t.loader === 'forge' ? 'forge' : 'c');

/** A biome tag such as `is_desert`, as the target names it. */
export function biomeTag(name: string, t: Target = getTarget()): string {
  if (!isLegacy(t)) return `c:${name}`;
  if (t.loader === 'forge') return `forge:${name}`;
  return `c:${name.replace(/^is_/, '')}`;
}

/** Namespaces of tags every pack has, mods or not. */
export function builtinTagNamespaces(t: Target = getTarget()): string[] {
  return isLegacy(t) ? ['minecraft', 'c', 'forge', 'fabric'] : ['minecraft', 'c', 'neoforge'];
}
