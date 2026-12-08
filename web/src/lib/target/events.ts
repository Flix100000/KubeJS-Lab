// Event names. Some forms and the rule triggers name events by a shared name (the newer KubeJS
// spelling, `ItemEvents.modifyTooltips`); this module turns it into the KubeJS 6 event the game
// has (`ItemEvents.tooltip`), or null when it has none. Events of other mods pass through
// unchanged: the checks compare them with the events the game reports.
import { getMods, getTarget, type Target } from './index';

/** KubeJS 6's own events, by group (from KubeJS 2001.6.5). */
export const KUBEJS6: Record<string, string[]> = {
  BlockEvents: ['broken', 'detectorChanged', 'detectorPowered', 'detectorUnpowered', 'farmlandTrampled', 'leftClicked', 'modification', 'placed', 'rightClicked'],
  ClientEvents: ['atlasSpriteRegistry', 'highPriorityAssets', 'init', 'lang', 'leftDebugInfo', 'loggedIn', 'loggedOut', 'paintScreen', 'painterUpdated', 'rightDebugInfo', 'tick'],
  EntityEvents: ['checkSpawn', 'death', 'hurt', 'spawned'],
  GameStageEvents: ['stageAdded', 'stageRemoved'],
  ItemEvents: ['armorTierRegistry', 'canPickUp', 'crafted', 'dropped', 'entityInteracted', 'firstLeftClicked', 'firstRightClicked', 'foodEaten', 'modelProperties', 'modification', 'pickedUp', 'rightClicked', 'smelted', 'toolTierRegistry', 'tooltip'],
  LevelEvents: ['afterExplosion', 'beforeExplosion', 'loaded', 'tick', 'unloaded'],
  NetworkEvents: ['dataReceived'],
  PlayerEvents: ['advancement', 'chat', 'chestClosed', 'chestOpened', 'decorateChat', 'inventoryChanged', 'inventoryClosed', 'inventoryOpened', 'loggedIn', 'loggedOut', 'respawned', 'tick'],
  ServerEvents: ['afterRecipes', 'blockLootTables', 'chestLootTables', 'command', 'commandRegistry', 'compostableRecipes', 'customCommand', 'entityLootTables', 'fishingLootTables', 'genericLootTables', 'giftLootTables', 'highPriorityData', 'loaded', 'lowPriorityData', 'recipes', 'specialRecipeSerializers', 'tags', 'tick', 'unloaded'],
  StartupEvents: ['init', 'modifyCreativeTab', 'postInit', 'recipeSchemaRegistry', 'registry'],
  WorldgenEvents: ['add', 'remove'],
};

/** Shared names of events KubeJS 6 calls differently (with the same kind of callback). */
const RENAMED: Record<string, string> = {
  'ItemEvents.modifyTooltips': 'ItemEvents.tooltip',
  'EntityEvents.beforeHurt': 'EntityEvents.hurt',
  'PlayerEvents.stageAdded': 'GameStageEvents.stageAdded',
  'PlayerEvents.stageRemoved': 'GameStageEvents.stageRemoved',
  'ServerEvents.generateData': 'ServerEvents.highPriorityData',
  'ServerEvents.recipeSchemaRegistry': 'StartupEvents.recipeSchemaRegistry',
};

/** Groups newer KubeJS versions have and KubeJS 6 does not; their events are all absent. */
const GONE_GROUPS = new Set(['KeyBindEvents', 'LootEvents', 'RecipeViewerEvents']);

/** `ItemEvents.modifyTooltips` → the event the target calls it; null when the target has none. */
export function eventName(seven: string, t: Target = getTarget()): string | null {
  const name = RENAMED[seven] ?? seven;
  const dot = name.indexOf('.');
  const group = name.slice(0, dot);
  if (GONE_GROUPS.has(group)) return null;
  const own = KUBEJS6[group];
  if (!own) return name;
  // KubeJS 6 has stage events only on Forge, and only with the GameStages mod installed.
  if (group === 'GameStageEvents' && (t.loader !== 'forge' || !(getMods()?.has('gamestages') ?? true))) return null;
  return own.includes(name.slice(dot + 1)) ? name : null;
}

/** Back from a KubeJS 6 name to the name the forms know: `ItemEvents.tooltip` → `ItemEvents.modifyTooltips`. */
const BACK: Record<string, string> = Object.fromEntries(Object.entries(RENAMED).map(([seven, six]) => [six, seven]));

/** The name the forms know for an event in either game's spelling. */
export const canonicalEvent = (name: string): string => BACK[name] ?? name;

/** Whether the target has the event (always true for events of other mods). */
export const hasEvent = (name: string, t: Target = getTarget()) => eventName(name, t) !== null;
