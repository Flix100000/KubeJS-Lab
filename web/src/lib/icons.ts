// Picture URLs from the game's icon endpoint. Kept apart from api.ts (which reads the token on load)
// so pure modules and tests can use them.

/** A texture from the game's loaded resources (`minecraft`, `item/diamond`); works in an img tag. */
export function textureUrl(namespace: string, path: string): string {
  return `/icons/texture/${namespace}/${path}.png`;
}

/** Where the picture of an item is; works in an img tag, no token needed. */
export function itemIcon(id: string): string {
  // A block state (`minecraft:oak_log[axis=x]`) shows its block.
  id = id.replace(/\[.*$/, '');
  const [namespace, path] = id.includes(':') ? id.split(':', 2) : ['minecraft', id];
  return `/icons/item/${namespace}/${path}.png`;
}

/** A block as the game shows it: its item, or the block model when it has no item (fire, crops …). */
export function blockIcon(id: string): string {
  id = id.replace(/\[.*$/, '');
  const [namespace, path] = id.includes(':') ? id.split(':', 2) : ['minecraft', id];
  return `/icons/block/${namespace}/${path}.png`;
}

/** An entity as a 3D model; only a game client can draw it (the spawn egg is the fallback). */
export function entityIcon(id: string): string {
  const [namespace, path] = id.includes(':') ? id.split(':', 2) : ['minecraft', id];
  return `/icons/entity/${namespace}/${path}.png`;
}

/** The spawn egg of an entity, for where its 3D picture cannot be drawn. */
export function spawnEggIcon(id: string): string {
  const [namespace, path] = id.includes(':') ? id.split(':', 2) : ['minecraft', id];
  return itemIcon(`${namespace}:${path}_spawn_egg`);
}
