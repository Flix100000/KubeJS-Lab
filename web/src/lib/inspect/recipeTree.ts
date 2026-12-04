// The way an item is made, all the way down to what cannot be crafted: for each item the recipe
// that makes it (one of possibly several, the player can switch), its ingredients with how many are
// needed, and so on. Loops ("A needs B needs A") are marked, not followed.

import type { RecipeEntry } from '../wiki/data';

export interface TreeNode {
  item: string;
  /** How many are needed (of this item) for the whole tree above it. */
  amount: number;
  /** The recipe used here, or null for a raw material or a loop. */
  recipe: RecipeEntry | null;
  /** Every recipe that makes the item, for switching. */
  alternatives: RecipeEntry[];
  /** The item is already being made further up: the chain goes around. */
  loop: boolean;
  /** Ran into the limits of depth or size, so the rest is not shown. */
  cut: boolean;
  children: TreeNode[];
}

export const MAX_DEPTH = 7;
export const MAX_NODES = 250;

export function indexByOutput(recipes: readonly RecipeEntry[]): Map<string, RecipeEntry[]> {
  const map = new Map<string, RecipeEntry[]>();
  for (const r of recipes) {
    if (!r.output) continue;
    const list = map.get(r.output) ?? [];
    list.push(r);
    map.set(r.output, list);
  }
  return map;
}

/** Crafting before cooking before the rest, vanilla before mods; fewer ingredients first; then by id, so the choice is stable. */
function rank(r: RecipeEntry): [number, number, string] {
  // The game's own recipe before a mod's, as the more usual way to make it.
  const type = r.serializer ?? r.type ?? '';
  const kind = /crafting/.test(type) ? 0 : /smelting|blasting|smoking|campfire/.test(type) ? 1 : 2;
  return [kind * 2 + (r.id.startsWith('minecraft:') ? 0 : 1), (r.inputs ?? []).filter(Boolean).length, r.id];
}

export function sortRecipes(list: readonly RecipeEntry[]): RecipeEntry[] {
  return [...list].sort((a, b) => {
    const [ak, an, ai] = rank(a);
    const [bk, bn, bi] = rank(b);
    return ak - bk || an - bn || (ai < bi ? -1 : ai > bi ? 1 : 0);
  });
}

/** The ingredients of a recipe with how many of each (equal items are added up). */
export function ingredientsOf(recipe: RecipeEntry): [string, number][] {
  const counts = new Map<string, number>();
  for (const item of recipe.inputs ?? []) if (item) counts.set(item, (counts.get(item) ?? 0) + 1);
  return [...counts];
}

/**
 * The tree for `amount` of `item`. `choice` says which recipe to use for an item (by recipe id);
 * without a choice the first one that does not go around in a loop is taken.
 */
export function buildTree(item: string, amount: number, byOutput: Map<string, RecipeEntry[]>, choice: ReadonlyMap<string, string> = new Map()): TreeNode {
  let nodes = 0;
  const grow = (current: string, needed: number, path: string[]): TreeNode => {
    nodes++;
    const alternatives = sortRecipes(byOutput.get(current) ?? []);
    const loop = path.includes(current);
    const node: TreeNode = { item: current, amount: needed, recipe: null, alternatives, loop, cut: false, children: [] };
    if (loop || alternatives.length === 0) return node;
    const chosen = choice.get(pathKey([...path, current]));
    const wanted = alternatives.find((r) => r.id === chosen);
    // Not a recipe that takes back what the item itself makes (an ingot from the block that is made
    // from ingots, or from nuggets), nor one that needs something already being made above. Only
    // when there is none: a recipe whose ingredients can at least also be made another way (a block
    // from ingots that also come from ore).
    const backTo = (i: string, all: boolean) => {
      const made = byOutput.get(i) ?? [];
      const back = (r: RecipeEntry) => ingredientsOf(r).some(([b]) => b === current);
      return all ? made.length > 0 && made.every(back) : made.some(back);
    };
    const freeOf = (all: boolean) => alternatives.find((r) => !ingredientsOf(r).some(([i]) => path.includes(i) || i === current || backTo(i, all)));
    // When every recipe only goes around (cobblestone from stone, stone from cobblestone), the item is
    // a raw material: it is mined, not made. The player can still pick one of its recipes. A loop the
    // player's own choice above leads into is shown as such, so they see why.
    const intoChoice = alternatives.find((r) => ingredientsOf(r).some(([i]) => path.includes(i)));
    const picked = wanted ?? freeOf(false) ?? freeOf(true) ?? intoChoice;
    if (!picked) return node;
    node.recipe = picked;
    if (path.length + 1 >= MAX_DEPTH || nodes >= MAX_NODES) {
      node.cut = true;
      return node;
    }
    const crafts = Math.ceil(needed / Math.max(1, node.recipe.count ?? 1));
    for (const [input, times] of ingredientsOf(node.recipe)) {
      if (nodes >= MAX_NODES) {
        node.cut = true;
        break;
      }
      node.children.push(grow(input, crafts * times, [...path, current]));
    }
    return node;
  };
  return grow(item, amount, []);
}

/** The key under which the recipe choice of a node is kept: the items from the top down to it. */
export const pathKey = (path: readonly string[]) => path.join(' > ');

/** What cannot be crafted any further (or ends in a loop) and how many of it the whole tree needs. */
export function rawTotals(root: TreeNode): [string, number][] {
  const totals = new Map<string, number>();
  const walk = (node: TreeNode) => {
    if (node.children.length === 0 && !(node.recipe && !node.cut)) totals.set(node.item, (totals.get(node.item) ?? 0) + node.amount);
    node.children.forEach(walk);
  };
  walk(root);
  return [...totals].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
}

/** The first loop found, as the items it goes around ("a", "b", "a"), or null. */
export function findLoop(root: TreeNode): string[] | null {
  const walk = (node: TreeNode, path: string[]): string[] | null => {
    if (node.loop) return [...path.slice(path.indexOf(node.item)), node.item];
    for (const child of node.children) {
      const found = walk(child, [...path, node.item]);
      if (found) return found;
    }
    return null;
  };
  return walk(root, []);
}
