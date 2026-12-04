// @vitest-environment node
/// <reference types="node" />
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { crc32, makeZip, readZip } from './zip';

const text = (s: string) => new TextEncoder().encode(s);

describe('zip', () => {
  it('has the standard crc', () => {
    expect(crc32(text('123456789'))).toBe(0xcbf43926);
  });

  it('reads back what it wrote, with UTF-8 names and binary data', async () => {
    const files = [
      { path: 'server_scripts/rules.js', data: text('PlayerEvents.loggedIn(e => {})\n') },
      { path: 'assets/kubejs/lang/de_de.json', data: text('{"x": "Größe"}') },
      { path: 'assets/kubejs/textures/item/ruby.png', data: new Uint8Array([137, 80, 78, 71, 0, 255, 128]) },
    ];
    const back = await readZip(makeZip(files));
    expect(back.map((f) => f.path)).toEqual(files.map((f) => f.path));
    expect(Array.from(back[2].data)).toEqual([137, 80, 78, 71, 0, 255, 128]);
    expect(new TextDecoder().decode(back[1].data)).toBe('{"x": "Größe"}');
  });

  it('reads a zip made with deflate, as any zip tool makes', async () => {
    const data = text('hello hello hello hello hello hello');
    const packed = deflateRawSync(Buffer.from(data));
    const name = text('a.txt');
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt32LE(crc, 16);
    entry.writeUInt32LE(packed.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(name.length, 28);
    const centralAt = 30 + name.length + packed.length;
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(1, 8);
    end.writeUInt16LE(1, 10);
    end.writeUInt32LE(46 + name.length, 12);
    end.writeUInt32LE(centralAt, 16);
    const zip = Buffer.concat([local, Buffer.from(name), packed, entry, Buffer.from(name), end]);
    const files = await readZip(new Uint8Array(zip));
    expect(files).toHaveLength(1);
    expect(new TextDecoder().decode(files[0].data)).toBe('hello hello hello hello hello hello');
  });

  it('refuses what is not a zip', async () => {
    await expect(readZip(text('just some text, not a zip file at all'))).rejects.toThrow();
  });

  it('writes an empty zip that reads back empty', async () => {
    expect(await readZip(makeZip([]))).toEqual([]);
  });
});
