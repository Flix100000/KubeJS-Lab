import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_TARGET, setMods, setTarget } from '../target/state.svelte';
import { spotAt } from './calls';
import { newViewerCall, readViewer, VIEWER_EVENTS, viewerEventOf, wrapViewer, writeViewer, type ViewerCall } from './viewer';

/** Writes the call in its event, finds it at the call's line like the editor does, and reads it back. */
function roundTrip(call: ViewerCall): { code: string; read: ViewerCall | null } {
  const code = wrapViewer(call, writeViewer(call).code);
  const spot = spotAt(code, code.indexOf('\n') + 4, VIEWER_EVENTS);
  const event = spot.event ? viewerEventOf(spot.event.name, spot.event.target) : null;
  return { code, read: spot.call && event ? readViewer(spot.call, event.action, 'event', event.entryType, event.viewer) : null };
}

describe('every KubeJS 6 viewer event reads back what the form writes', () => {
  afterEach(() => {
    setTarget(DEFAULT_TARGET);
    setMods(null);
  });

  it('JEI on Forge', () => {
    setTarget({ minecraft: '1.20.1', loader: 'forge' });
    setMods(['kubejs', 'jei']);
    const calls: ViewerCall[] = [
      { ...newViewerCall('removeEntries', 'event', 'fluid'), ids: ['minecraft:lava'] },
      { ...newViewerCall('addEntries', 'event'), ids: ['minecraft:debug_stick', 'minecraft:barrier'] },
      { ...newViewerCall('addInformation', 'event'), ids: ['minecraft:stick'], lines: ['A stick.', 'Wood.'] },
      { ...newViewerCall('removeCategories', 'event'), ids: ['minecraft:smelting'] },
      { ...newViewerCall('removeRecipes', 'event'), category: 'minecraft:crafting', ids: ['minecraft:stick', 'minecraft:torch'] },
      { ...newViewerCall('subtypes', 'event'), ids: ['minecraft:potion'], nbtKey: 'Potion' },
      { ...newViewerCall('subtypes', 'event'), ids: ['minecraft:written_book'] },
    ];
    for (const call of calls) expect(roundTrip(call).read).toEqual(call);
    expect(roundTrip(calls[4]).code).toBe("JEIEvents.removeRecipes(event => {\n  event.remove('minecraft:crafting', ['minecraft:stick', 'minecraft:torch'])\n})");
    expect(roundTrip(calls[5]).code).toBe("JEIEvents.subtypes(event => {\n  event.useNBTKey('minecraft:potion', 'Potion')\n})");
    expect(writeViewer({ ...calls[4], category: '' }).missing).toBe(true);
  });

  it('REI on Fabric', () => {
    setTarget({ minecraft: '1.20.1', loader: 'fabric' });
    setMods(['kubejs', 'roughlyenoughitems']);
    const calls: ViewerCall[] = [
      { ...newViewerCall('removeEntries', 'event', 'fluid'), ids: ['minecraft:lava'] },
      { ...newViewerCall('addInformation', 'event'), ids: ['minecraft:stick'], lines: ['Stick', 'Made from planks.'] },
      { ...newViewerCall('groupEntries', 'event'), ids: ['#c:gems'], groupId: 'kubejs:gems', title: 'Gems' },
      { ...newViewerCall('removeRecipes', 'event'), ids: ['minecraft:stick'] },
      { ...newViewerCall('removeRecipes', 'event'), category: 'minecraft:plugins/crafting', ids: ['minecraft:stick'] },
    ];
    for (const call of calls) expect(roundTrip(call).read).toEqual(call);
    expect(writeViewer(calls[3]).code).toBe("event.removeFromAll('minecraft:stick')");
  });
});
