import { describe, expect, it } from 'vitest';
import { newSpawnCall, spawnAt, writeSpawn } from './spawn';

describe('writeSpawn', () => {
  it('refuses to stop every spawn of every mob', () => {
    expect(writeSpawn(newSpawnCall('block')).missing).toBe(true);
  });

  it('stops one mob everywhere', () => {
    const written = writeSpawn(newSpawnCall('block', 'minecraft:phantom'));
    expect(written.missing).toBe(false);
    expect(written.code).toBe("EntityEvents.checkSpawn('minecraft:phantom', event => {\n  event.cancel()\n})");
  });

  it('stops every mob under a condition', () => {
    const call = { ...newSpawnCall('block'), dimensions: ['minecraft:the_nether'] };
    const written = writeSpawn(call);
    expect(written.missing).toBe(false);
    expect(written.code).toContain("if (!['minecraft:the_nether'].includes(String(event.block.dimension))) return");
  });

  it('reads back what it wrote', () => {
    const call = { ...newSpawnCall('block', 'minecraft:zombie'), maxY: 40, reasons: ['NATURAL'] };
    const code = writeSpawn(call).code;
    const read = spawnAt(code, 5)!.call;
    expect(read.target).toBe('minecraft:zombie');
    expect(read.maxY).toBe(40);
    expect(read.reasons).toEqual(['NATURAL']);
    expect(read.extra).toEqual([]);
  });
});
