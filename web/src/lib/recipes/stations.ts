// Vanilla recipe types drawn like their station in the game: what goes in on the left, an arrow, the
// result on the right. Only vanilla types: addons keep the plain form (no per-addon layouts).
// The shaped crafting grid has its own code (model.ts) and is not listed here.

export interface Station {
  kind: 'cooking' | 'single' | 'smithing' | 'shapeless';
  /** The keys that go into the input slots, in the order the game shows them. */
  inputs: string[];
  /** The key of the result, or null where the game shows none (armour trims). */
  result: string | null;
}

const STATIONS: [RegExp, Station][] = [
  [/^minecraft:(smelting|blasting|smoking|campfire_cooking)$/, { kind: 'cooking', inputs: ['ingredient'], result: 'result' }],
  [/^minecraft:stonecutting$/, { kind: 'single', inputs: ['ingredient'], result: 'result' }],
  [/^minecraft:smithing_transform$/, { kind: 'smithing', inputs: ['template', 'base', 'addition'], result: 'result' }],
  [/^minecraft:smithing_trim$/, { kind: 'smithing', inputs: ['template', 'base', 'addition'], result: null }],
  [/^minecraft:crafting_shapeless$/, { kind: 'shapeless', inputs: ['ingredients'], result: 'result' }],
];

/** The station of a recipe type, if the type has every key the station needs. */
export function stationFor(type: string, keys: string[]): Station | null {
  const station = STATIONS.find(([pattern]) => pattern.test(type))?.[1];
  if (!station) return null;
  const has = new Set(keys);
  const needed = station.result ? [...station.inputs, station.result] : station.inputs;
  return needed.every((k) => has.has(k)) ? { ...station, inputs: [...station.inputs] } : null;
}
