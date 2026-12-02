import { describe, expect, it } from 'vitest';
import { addFrame, blank, frameCount, frameOf, get, mcmeta, oreOverlay, readMcmeta, removeFrame, set } from './pixels';

describe('animation strips', () => {
  it('counts square frames', () => {
    expect(frameCount(blank(16, 16))).toBe(1);
    expect(frameCount(blank(16, 64))).toBe(4);
    expect(frameCount(blank(16, 24))).toBe(1);
  });

  it('adds a copy of the last frame and takes the last one away', () => {
    const p = blank(2, 2);
    set(p, 1, 1, [255, 0, 0, 255]);
    const two = addFrame(p);
    expect(two.height).toBe(4);
    expect(get(two, 1, 3)).toEqual([255, 0, 0, 255]);
    expect(frameCount(two)).toBe(2);
    set(two, 0, 0, [0, 255, 0, 255]);
    expect(get(removeFrame(two), 0, 0)).toEqual([0, 255, 0, 255]);
    expect(removeFrame(two).height).toBe(2);
    expect(removeFrame(p)).toBe(p);
  });

  it('cuts out a frame', () => {
    const strip = addFrame(blank(2, 2));
    set(strip, 0, 2, [9, 9, 9, 255]);
    expect(get(frameOf(strip, 1), 0, 0)).toEqual([9, 9, 9, 255]);
    expect(get(frameOf(strip, 0), 0, 0)[3]).toBe(0);
  });

  it('writes and reads the mcmeta', () => {
    expect(JSON.parse(mcmeta(3, false))).toEqual({ animation: { frametime: 3 } });
    expect(JSON.parse(mcmeta(0, true))).toEqual({ animation: { frametime: 1, interpolate: true } });
    expect(readMcmeta(mcmeta(4, true))).toEqual({ frametime: 4, interpolate: true });
    expect(readMcmeta('{}')).toBeNull();
    expect(readMcmeta('not json')).toBeNull();
  });
});

describe('oreOverlay', () => {
  const stone = (() => {
    const p = blank(16, 16);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) set(p, x, y, [125, 125, 125, 255]);
    return p;
  })();

  it('adds coloured pixels to the stone and keeps its size', () => {
    const ore = oreOverlay(stone, [200, 40, 40, 255], 0);
    expect([ore.width, ore.height]).toEqual([16, 16]);
    let coloured = 0;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (get(ore, x, y)[0] > get(ore, x, y)[1] + 40) coloured++;
    expect(coloured).toBeGreaterThan(10);
    expect(coloured).toBeLessThan(120);
  });

  it('gives the same ore for the same pattern and another for another', () => {
    const a = oreOverlay(stone, [200, 40, 40, 255], 3);
    const b = oreOverlay(stone, [200, 40, 40, 255], 3);
    const c = oreOverlay(stone, [200, 40, 40, 255], 4);
    expect(Array.from(a.data)).toEqual(Array.from(b.data));
    expect(Array.from(a.data)).not.toEqual(Array.from(c.data));
  });

  it('does not change the stone it started from', () => {
    oreOverlay(stone, [1, 2, 3, 255], 0);
    expect(get(stone, 0, 0)).toEqual([125, 125, 125, 255]);
  });
});
