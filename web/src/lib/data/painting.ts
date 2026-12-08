// "New painting": a painting variant (data), its picture (assets), its name and artist (lang) and
// whether a placed painting may roll it (the `placeable` tag).
//
//   data/<ns>/painting_variant/<name>.json                 size in blocks, which picture
//   assets/<ns>/textures/painting/<name>.png               the picture (texture editor)
//   data/minecraft/tags/painting_variant/placeable.json    random paintings
//   assets/<ns>/lang/en_us.json                            title and author

type Json = Record<string, unknown>;

export interface Painting {
  id: string;
  width: number;
  height: number;
  title: string;
  author: string;
  /** Whether placing a painting can pick this one (otherwise only by command or creative tab). */
  placeable: boolean;
}

export const PLACEABLE_PATH = 'data/minecraft/tags/painting_variant/placeable.json';
/** Pixels per block in a vanilla painting. */
export const PIXELS_PER_BLOCK = 16;

const split = (id: string) => (id.includes(':') ? id.split(':', 2) : ['kubejs', id]);
export const paintingPath = (id: string) => `data/${split(id)[0]}/painting_variant/${split(id)[1]}.json`;
export const paintingTexture = (id: string) => `assets/${split(id)[0]}/textures/painting/${split(id)[1]}.png`;
export const langPath = (namespace: string) => `assets/${namespace}/lang/en_us.json`;
const langKey = (id: string, part: 'title' | 'author') => `painting.${split(id)[0]}.${split(id)[1]}.${part}`;

export function paintingIdOf(path: string): string | null {
  const m = path.match(/^data\/([^/]+)\/painting_variant\/(.+)\.json$/);
  return m ? `${m[1]}:${m[2]}` : null;
}

export const validPaintingId = (id: string) => /^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(id);

export const newPainting = (): Painting => ({ id: 'kubejs:', width: 2, height: 2, title: '', author: '', placeable: true });

const parse = (text: string | null): Json | null => {
  if (!text?.trim()) return null;
  try {
    const v = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
};
const values = (tag: Json | null): unknown[] => (Array.isArray(tag?.values) ? (tag!.values as unknown[]) : []);
const tagId = (v: unknown) => (typeof v === 'string' ? v : v && typeof v === 'object' ? (v as Json).id : undefined);

export function readPainting(id: string, variant: string | null, placeable: string | null, lang: string | null): Painting {
  const p = { ...newPainting(), id };
  const json = parse(variant);
  if (typeof json?.width === 'number') p.width = json.width;
  if (typeof json?.height === 'number') p.height = json.height;
  p.placeable = values(parse(placeable)).some((v) => tagId(v) === id);
  const l = parse(lang);
  if (typeof l?.[langKey(id, 'title')] === 'string') p.title = l[langKey(id, 'title')] as string;
  if (typeof l?.[langKey(id, 'author')] === 'string') p.author = l[langKey(id, 'author')] as string;
  return p;
}

const clampSize = (n: number) => Math.max(1, Math.min(16, Math.round(Number(n)) || 1));
const text = (j: unknown) => `${JSON.stringify(j, null, 2)}\n`;

/** The files to write; `before` holds the current texts (null = no file yet). */
export function writePainting(p: Painting, before: { variant: string | null; placeable: string | null; lang: string | null }): { path: string; content: string }[] {
  const [ns] = split(p.id);
  const variant = { ...(parse(before.variant) ?? {}), asset_id: p.id, width: clampSize(p.width), height: clampSize(p.height) };
  const files = [{ path: paintingPath(p.id), content: text(variant) }];

  // The tag is shared with other packs: only this painting's entry changes, `replace` stays off.
  const tag = parse(before.placeable) ?? { replace: false, values: [] };
  const others = values(tag).filter((v) => tagId(v) !== p.id);
  const nextValues = p.placeable ? [...others, p.id] : others;
  if (before.placeable !== null || p.placeable) files.push({ path: PLACEABLE_PATH, content: text({ ...tag, values: nextValues }) });

  const lang = { ...(parse(before.lang) ?? {}) };
  for (const part of ['title', 'author'] as const) {
    const value = part === 'title' ? p.title.trim() : p.author.trim();
    if (value) lang[langKey(p.id, part)] = value;
    else delete lang[langKey(p.id, part)];
  }
  if (before.lang !== null || p.title.trim() || p.author.trim()) files.push({ path: langPath(ns), content: text(lang) });
  return files;
}
