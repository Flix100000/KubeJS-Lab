// "New trim material": an item that can colour armour trims at the smithing table.
//
//   data/<ns>/trim_material/<name>.json                   the material: item, name, colour
//   data/minecraft/tags/item/trim_materials.json          the item counts as a trim material
//   assets/<ns>/textures/trims/color_palettes/<name>.png  8 shades the trim is painted with
//   assets/minecraft/atlases/armor_trims.json            paints the vanilla trims in them
//
// The trim shows on worn armour. The armour item's own icon keeps its look: that would need a
// model override for every armour item.

import { dataPath } from '../target/paths';

type Json = Record<string, unknown>;

export interface TrimMaterial {
  id: string;
  /** What the item tooltip says, e.g. "Ruby Material". */
  name: string;
  /** The item put into the smithing table. */
  ingredient: string;
  /** The trim's main colour, also the colour of the name. */
  color: string;
}

/** The item tag of trim materials (`tags/items` on 1.20). */
export const trimTagPath = () => dataPath('tags/item', 'minecraft:trim_materials');
export const TRIM_ATLAS_PATH = 'assets/minecraft/atlases/armor_trims.json';
/** The vanilla trim patterns the new material colours. */
const PATTERNS = ['coast', 'sentry', 'dune', 'wild', 'ward', 'eye', 'vex', 'tide', 'snout', 'rib', 'spire', 'wayfinder', 'shaper', 'silence', 'raiser', 'host', 'flow', 'bolt'];
const ATLAS_TEXTURES = PATTERNS.flatMap((p) => [`trims/models/armor/${p}`, `trims/models/armor/${p}_leggings`]);

const split = (id: string) => (id.includes(':') ? id.split(':', 2) : ['kubejs', id]);
export const trimPath = (id: string) => `data/${split(id)[0]}/trim_material/${split(id)[1]}.json`;
export const palettePath = (id: string) => `assets/${split(id)[0]}/textures/trims/color_palettes/${split(id)[1]}.png`;
const paletteId = (id: string) => `${split(id)[0]}:trims/color_palettes/${split(id)[1]}`;
/** The name the game adds to trim sprites; it has to be unique among materials. */
const assetName = (id: string) => (split(id)[0] === 'kubejs' || split(id)[0] === 'minecraft' ? split(id)[1] : `${split(id)[0]}_${split(id)[1]}`);

export function trimIdOf(path: string): string | null {
  const m = path.match(/^data\/([^/]+)\/trim_material\/(.+)\.json$/);
  return m ? `${m[1]}:${m[2]}` : null;
}

export const validTrimId = (id: string) => /^[a-z0-9_.-]+:[a-z0-9_.-]+$/.test(id);
export const newTrim = (): TrimMaterial => ({ id: 'kubejs:', name: '', ingredient: '', color: '#e0115f' });

const parse = (text: string | null): Json | null => {
  if (!text?.trim()) return null;
  try {
    const v = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
};
const obj = (v: unknown): Json => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {});

export function readTrim(id: string, text: string | null): TrimMaterial {
  const t = { ...newTrim(), id };
  const json = parse(text);
  if (!json) return t;
  if (typeof json.ingredient === 'string') t.ingredient = json.ingredient;
  const d = obj(json.description);
  if (typeof d.text === 'string') t.name = d.text;
  if (typeof d.color === 'string') t.color = d.color.toLowerCase();
  return t;
}

/**
 * The 8 shades of a palette, in the order of the game's key palette (light to dark). Like the
 * vanilla ones: one lighter shade, the colour itself, then six darker ones.
 */
export function shades(color: string): string[] {
  const m = /^#?([0-9a-f]{6})$/i.exec(color.trim());
  const n = m ? parseInt(m[1], 16) : 0xe0115f;
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const hex = (c: number[]) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const lighter = rgb.map((v) => v + (255 - v) * 0.3);
  const darker = [0.78, 0.62, 0.5, 0.4, 0.28, 0.18].map((f) => rgb.map((v) => v * f));
  return [hex(lighter), hex(rgb), ...darker.map(hex)];
}

const text = (j: unknown) => `${JSON.stringify(j, null, 2)}\n`;

/** The text files (the palette picture is written on its own). */
export function writeTrim(t: TrimMaterial, before: { material: string | null; tag: string | null; atlas: string | null }): { path: string; content: string }[] {
  const material = {
    ...(parse(before.material) ?? {}),
    asset_name: assetName(t.id),
    description: { text: t.name.trim() || split(t.id)[1], color: t.color },
    ingredient: t.ingredient.trim(),
    item_model_index: 0.95,
  };

  // The tag and the atlas are shared: only this material's entries change.
  const tag = parse(before.tag) ?? { replace: false, values: [] };
  const values = Array.isArray(tag.values) ? (tag.values as unknown[]).filter((v) => v !== t.ingredient.trim()) : [];
  values.push(t.ingredient.trim());

  const atlas = parse(before.atlas) ?? { sources: [] };
  const sources = Array.isArray(atlas.sources) ? (atlas.sources as unknown[]).map(obj) : [];
  let own = sources.find((s) => s.type === 'paletted_permutations' && s.palette_key === 'trims/color_palettes/trim_palette');
  if (!own) {
    own = { type: 'paletted_permutations', textures: ATLAS_TEXTURES, palette_key: 'trims/color_palettes/trim_palette', permutations: {} };
    sources.push(own);
  }
  own.permutations = { ...obj(own.permutations), [assetName(t.id)]: paletteId(t.id) };

  return [
    { path: trimPath(t.id), content: text(material) },
    { path: trimTagPath(), content: text({ ...tag, values }) },
    { path: TRIM_ATLAS_PATH, content: text({ ...atlas, sources }) },
  ];
}
