// @vitest-environment node
/// <reference types="node" />
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { crc32, makeZip, readZip, ZipTooLargeError } from './zip';

const text = (s: string) => new TextEncoder().encode(s);

/** One file in a zip made with deflate, the way common zip tools make them. */
function deflatedZip(path: string, data: Uint8Array): Uint8Array {
  const packed = deflateRawSync(Buffer.from(data));
  const name = text(path);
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
  return new Uint8Array(Buffer.concat([local, Buffer.from(name), packed, entry, Buffer.from(name), end]));
}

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
    const files = await readZip(deflatedZip('a.txt', text('hello hello hello hello hello hello')));
    expect(files).toHaveLength(1);
    expect(new TextDecoder().decode(files[0].data)).toBe('hello hello hello hello hello hello');
  });

  it('stops unpacking a zip bomb at the size limit', async () => {
    // 8 MiB of zeros packs into a few KiB; unpacked it is over the 1 MiB limit given here.
    const bomb = deflatedZip('server_scripts/bomb.js', new Uint8Array(8 * 1024 * 1024));
    expect(bomb.length).toBeLessThan(64 * 1024);
    await expect(readZip(bomb, 2000, 1024 * 1024)).rejects.toBeInstanceOf(ZipTooLargeError);
  });

  it('counts stored files against the size limit too', async () => {
    const zip = makeZip([{ path: 'a.txt', data: new Uint8Array(600) }, { path: 'b.txt', data: new Uint8Array(600) }]);
    await expect(readZip(zip, 2000, 1000)).rejects.toBeInstanceOf(ZipTooLargeError);
    expect(await readZip(zip, 2000, 1200)).toHaveLength(2);
  });

  it('refuses what is not a zip', async () => {
    await expect(readZip(text('just some text, not a zip file at all'))).rejects.toThrow();
  });

  it('writes an empty zip that reads back empty', async () => {
    expect(await readZip(makeZip([]))).toEqual([]);
  });
});
