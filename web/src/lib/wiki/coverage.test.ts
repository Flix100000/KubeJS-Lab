// Every KubeJS 6 event is either reachable from a form or a rule, or listed below with the
// milestone that brings it in. The list must match exactly, so it shrinks as milestones land.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_TARGET, setMods, setTarget } from '../target';
import { KUBEJS6 } from '../target/events';
import { DEBUG_EVENTS } from '../forms/debugLines';
import { eventTask } from './tasks';

/** Events with a form that is not opened from the wiki (the client file picker opens it). */
const OWN_ENTRY: string[] = Object.values(DEBUG_EVENTS);

/** Events no form writes yet, with the ROADMAP-1.20.1.md milestone that adds one. */
const PENDING: Record<string, string> = {
  'ItemEvents.armorTierRegistry': '6.2',
  'ServerEvents.chestLootTables': '6.3',
  'ServerEvents.fishingLootTables': '6.3',
  'ServerEvents.giftLootTables': '6.3',
  'ServerEvents.genericLootTables': '6.3',
  'BlockEvents.detectorChanged': '6.4',
  'BlockEvents.detectorPowered': '6.4',
  'BlockEvents.detectorUnpowered': '6.4',
  'ItemEvents.firstLeftClicked': '6.4',
  'ItemEvents.firstRightClicked': '6.4',
  'ItemEvents.pickedUp': '6.4',
  'LevelEvents.loaded': '6.4',
  'LevelEvents.tick': '6.4',
  'LevelEvents.unloaded': '6.4',
  'ServerEvents.tick': '6.4',
  'ServerEvents.unloaded': '6.4',
  'NetworkEvents.dataReceived': '6.4',
  'PlayerEvents.decorateChat': '6.4',
  'ServerEvents.commandRegistry': '6.5',
  'ServerEvents.customCommand': '6.5',
  'ClientEvents.paintScreen': '6.6',
  'ClientEvents.painterUpdated': '6.6',
  'ClientEvents.loggedIn': '6.7',
  'ClientEvents.loggedOut': '6.7',
  'ClientEvents.tick': '6.7',
  'ClientEvents.lang': '6.7',
  'ClientEvents.atlasSpriteRegistry': '6.7',
  'ItemEvents.modelProperties': '6.7',
  'StartupEvents.recipeSchemaRegistry': '6.8',
  'ServerEvents.specialRecipeSerializers': '6.8',
  'ServerEvents.afterRecipes': '6.8',
  'StartupEvents.init': '6.10',
  'StartupEvents.postInit': '6.10',
  'ClientEvents.init': '6.10',
  'ServerEvents.highPriorityData': '6.10',
  'ServerEvents.lowPriorityData': '6.10',
  'ClientEvents.highPriorityAssets': '6.10',
};

const ALL = Object.entries(KUBEJS6).flatMap(([group, events]) => events.map((e) => `${group}.${e}`));

describe('KubeJS 6 coverage', () => {
  beforeEach(() => {
    // Forge with GameStages and JEI: every optional event is there.
    setTarget({ minecraft: '1.20.1', loader: 'forge' });
    setMods(['kubejs', 'gamestages', 'jei']);
  });
  afterEach(() => {
    setTarget(DEFAULT_TARGET);
    setMods(null);
  });

  it('lists exactly the events no form covers yet', () => {
    const uncovered = ALL.filter((id) => !OWN_ENTRY.includes(id) && !eventTask(id));
    expect(uncovered.sort()).toEqual(Object.keys(PENDING).sort());
  });
});
