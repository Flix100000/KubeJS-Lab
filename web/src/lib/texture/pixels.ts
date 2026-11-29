// Pixel work for the texture editor, on plain RGBA buffers so it needs no canvas.

export interface Picture {
  width: number;
  height: number;
  /** RGBA, 4 bytes per pixel, rows top to bottom. */
  data: Uint8ClampedArray;
}

export type Rgba = [number, number, number, number];

export const blank = (width: number, height: number): Picture => ({ width, height, data: new Uint8ClampedArray(width * height * 4) });
export const copy = (p: Picture): Picture => ({ width: p.width, height: p.height, data: new Uint8ClampedArray(p.data) });

export function get(p: Picture, x: number, y: number): Rgba {
  const i = (y * p.width + x) * 4;
  return [p.data[i], p.data[i + 1], p.data[i + 2], p.data[i + 3]];
}

export function set(p: Picture, x: number, y: number, c: Rgba) {
  if (x < 0 || y < 0 || x >= p.width || y >= p.height) return;
  const i = (y * p.width + x) * 4;
  p.data[i] = c[0];
  p.data[i + 1] = c[1];
  p.data[i + 2] = c[2];
  p.data[i + 3] = c[3];
}

const same = (a: Rgba, b: Rgba) => (a[3] === 0 && b[3] === 0) || (a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3]);

/** Fills the area of one colour around (x, y), the four neighbours each step. */
export function fill(p: Picture, x: number, y: number, c: Rgba) {
  const from = get(p, x, y);
  if (same(from, c)) return;
  const stack = [[x, y]];
  while (stack.length) {
    const [px, py] = stack.pop()!;
    if (px < 0 || py < 0 || px >= p.width || py >= p.height || !same(get(p, px, py), from)) continue;
    set(p, px, py, c);
    stack.push([px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]);
  }
}

/** Mirrors the whole picture left to right or top to bottom. */
export function flip(p: Picture, horizontal: boolean): Picture {
  const out = blank(p.width, p.height);
  for (let y = 0; y < p.height; y++)
    for (let x = 0; x < p.width; x++) set(out, horizontal ? p.width - 1 - x : x, horizontal ? y : p.height - 1 - y, get(p, x, y));
  return out;
}

const lightOf = (d: Uint8ClampedArray, i: number) => (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;

/**
 * Colours the picture like Minecraft tints grass and leaves: each pixel's brightness times the
 * colour. The brightest pixel counts as full brightness, so the result has the chosen colour and
 * keeps the shading. `strength` 0 keeps the picture, 1 is the full tint. Clear pixels stay clear.
 */
export function tint(p: Picture, color: Rgba, strength: number): Picture {
  const out = copy(p);
  const s = Math.max(0, Math.min(1, strength));
  let brightest = 0;
  for (let i = 0; i < p.data.length; i += 4) if (p.data[i + 3] > 0) brightest = Math.max(brightest, lightOf(p.data, i));
  for (let i = 0; i < out.data.length; i += 4) {
    if (out.data[i + 3] === 0) continue;
    const light = brightest > 0 ? lightOf(p.data, i) / brightest : 0;
    for (let k = 0; k < 3; k++) out.data[i + k] = Math.round(p.data[i + k] * (1 - s) + light * color[k] * s);
  }
  return out;
}

/** The picture scaled to a new size, nearest pixel (keeps the pixel look). */
export function resize(p: Picture, width: number, height: number): Picture {
  const out = blank(width, height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) set(out, x, y, get(p, Math.floor((x * p.width) / width), Math.floor((y * p.height) / height)));
  return out;
}

/** The colours in the picture, most used first, without clear pixels. */
export function colorsOf(p: Picture, max = 24): string[] {
  const counts = new Map<string, number>();
  for (let i = 0; i < p.data.length; i += 4) {
    if (p.data[i + 3] === 0) continue;
    const hex = toHex([p.data[i], p.data[i + 1], p.data[i + 2], 255]);
    counts.set(hex, (counts.get(hex) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, max).map(([hex]) => hex);
}

export function toHex(c: Rgba): string {
  return '#' + c.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('');
}

export function fromHex(hex: string, alpha = 255): Rgba {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [0, 0, 0, alpha];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, alpha];
}

/** Where a texture id (`kubejs:item/ruby`) lives below kubejs/. */
export function texturePath(texture: string): string {
  const [ns, path] = texture.includes(':') ? texture.split(':', 2) : ['minecraft', texture];
  return `assets/${ns}/textures/${path.replace(/\.png$/, '')}.png`;
}

/** The texture id a KubeJS item or block uses when the script names none: `kubejs:item/ruby` for `ruby`. */
export function defaultTexture(kind: 'item' | 'block', id: string): string | null {
  const clean = id.trim();
  if (!/^([a-z0-9_.-]+:)?[a-z0-9_./-]+$/.test(clean)) return null;
  const [ns, path] = clean.includes(':') ? clean.split(':', 2) : ['kubejs', clean];
  return `${ns}:${kind}/${path}`;
}
