import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_TARGET, setTarget } from '../target';
import { readPainting, writePainting, newPainting, PAINTING_SCRIPT } from './painting';
import { newSound, readSound, songPath, writeSound, DISC_SCRIPT } from './sound';
import { advancementPath } from './advancement';

const FORGE = { minecraft: '1.20.1', kubejs: 6 as const, loader: 'forge' as const };

afterEach(() => setTarget(DEFAULT_TARGET));

describe('data forms on Minecraft 1.20', () => {
  it('registers paintings in a startup script, size in pixels', () => {
    setTarget(FORGE);
    const p = { ...newPainting(), id: 'kubejs:sunset', width: 2, height: 1, placeable: false };
    const [script] = writePainting(p, { variant: null, placeable: null, lang: null });
    expect(script.path).toBe(PAINTING_SCRIPT);
    expect(script.content).toBe("StartupEvents.registry('painting_variant', event => {\n  event.create('kubejs:sunset').width(32).height(16)\n})\n");
    const back = readPainting('kubejs:sunset', script.content, null, null);
    expect([back.width, back.height]).toEqual([2, 1]);
    // Writing again replaces the line instead of adding one.
    const again = writePainting({ ...p, width: 3 }, { variant: script.content, placeable: null, lang: null })[0].content;
    expect(again.match(/event\.create/g)).toHaveLength(1);
    expect(again).toContain('.width(48)');
  });

  it('makes a music disc from a sound event and the lang title', () => {
    setTarget(FORGE);
    const s = { ...newSound(), id: 'kubejs:theme', title: 'Me - Theme', seconds: 95.4, comparator: 7 };
    const files = writeSound(s, { sounds: null, song: null, script: null });
    expect(files.map((f) => f.path)).toEqual(['assets/kubejs/sounds.json', 'assets/kubejs/lang/en_us.json', DISC_SCRIPT]);
    expect(songPath(s.id)).toBe('assets/kubejs/lang/en_us.json');
    expect(JSON.parse(files[1].content)).toEqual({ 'item.kubejs.theme_disc.desc': 'Me - Theme' });
    const script = files[2].content;
    expect(script).toContain("event.create('theme_disc', 'music_disc').song('kubejs:theme', 95).analogOutput(7)");
    expect(script).toContain("StartupEvents.registry('sound_event', event => {\n  event.create('kubejs:theme')\n})");
    const back = readSound(s.id, { sounds: files[0].content, song: files[1].content, script });
    expect(back).toMatchObject({ disc: true, title: 'Me - Theme', seconds: 95, comparator: 7, look: '13' });
  });

  it('keeps 1.21 paths without a target', () => {
    expect(advancementPath('kubejs:a')).toBe('data/kubejs/advancement/a.json');
    expect(songPath('kubejs:theme')).toBe('data/kubejs/jukebox_song/theme.json');
    setTarget(FORGE);
    expect(advancementPath('kubejs:a')).toBe('data/kubejs/advancements/a.json');
  });
});
