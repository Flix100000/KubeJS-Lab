// "Add ore": the three data files that make an ore generate in the world, as one form.
//
//   data/<ns>/worldgen/configured_feature/<name>.json   what a vein is: blocks, size
//   data/<ns>/worldgen/placed_feature/<name>.json       how often and at which heights
//   data/<ns>/forge/biome_modifier/<name>.json          in which biomes (Forge only)
//
// Keys the form does not know are kept when an existing ore is edited.
//
// Fabric has no biome modifiers, and KubeJS 6's `addOre` is switched off on 1.20: there the
// biome part is a startup script (startup_scripts/ores/<name>.js) that hands the placed feature
// to Fabric API. The form reads that script back from its own lines.

import { biomeScript, holderSet, holderText } from './biome';
import { BIOME_MODIFIER_FOLDER } from '../target/paths';

type Json = Record<string, unknown>;

/** What a vein replaces: the usual tags, or one block. */
export const REPLACES: { key: string; tag?: string; block?: string }[] = [
  { key: 'stone', tag: 'minecraft:stone_ore_replaceables' },
  { key: 'deepslate', tag: 'minecraft:deepslate_ore_replaceables' },
  { key: 'nether', tag: 'minecraft:base_stone_nether' },
  { key: 'end', block: 'minecraft:end_stone' },
];

/** Biome tags most ores use; any other biome tag or biome id can be typed. */
export const BIOME_PRESETS = ['#minecraft:is_overworld', '#minecraft:is_nether', '#minecraft:is_end'];

export interface OreTarget {
  /** A key of REPLACES, or '#tag' / 'block id' for anything else. */
  replaces: string;
  /** The ore block, with an optional state: `kubejs:ruby_ore` or `x[lit=true]`. */
  block: string;
}

export interface Ore {
  id: string;
  targets: OreTarget[];
  size: string;
  discard: string;
  frequency: 'count' | 'rarity';
  count: string;
  rarity: string;
  shape: 'uniform' | 'trapezoid';
  min: string;
  max: string;
  biomes: string;
  step: string;
}

export interface OreFiles {
  configured: Json | null;
  placed: Json | null;
  modifier: Json | null;
  /** The startup script on Fabric. */
  script?: string | null;
}

/** Whether ores are written as a WorldgenEvents script (Fabric). */
export const oreScript = biomeScript;

export const newOre = (): Ore => ({
  id: 'kubejs:',
  targets: [
    { replaces: 'stone', block: '' },
    { replaces: 'deepslate', block: '' },
  ],
  size: '9',
  discard: '0',
  frequency: 'count',
  count: '10',
  rarity: '4',
  shape: 'trapezoid',
  min: '-24',
  max: '56',
  biomes: '#minecraft:is_overworld',
  step: 'underground_ores',
});

export function orePaths(id: string): { configured: string; placed: string; modifier: string; script: string } {
  const [ns, name] = id.includes(':') ? id.split(':', 2) : ['kubejs', id];
  return {
    configured: `data/${ns}/worldgen/configured_feature/${name}.json`,
    placed: `data/${ns}/worldgen/placed_feature/${name}.json`,
    modifier: `data/${ns}/${BIOME_MODIFIER_FOLDER}/${name}.json`,
    script: `startup_scripts/ores/${ns === 'kubejs' ? '' : `${ns}_`}${name.replace(/\//g, '_')}.js`,
  };
}

/** Whether a path is where the ore form puts its scripts. */
export const isOreScriptPath = (path: string) => /^startup_scripts\/ores\/[^/]+\.js$/.test(path);

/** The ore id a path belongs to, if it is one of the three ore files. */
export function oreIdOf(path: string): string | null {
  const m = path.match(new RegExp(`^data/([^/]+)/(?:worldgen/(?:configured_feature|placed_feature)|forge/biome_modifier)/(.+)\\.json$`));
  return m ? `${m[1]}:${m[2]}` : null;
}

export const validOreId = (id: string) => /^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(id);

const obj = (v: unknown): Json => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {});
const num = (v: unknown, fallback: string) => (typeof v === 'number' ? String(v) : fallback);

/** `kubejs:x[a=b,c=d]` as a block state in JSON: `{ Name, Properties }`. */
function stateJson(block: string): Json {
  const m = block.trim().match(/^([^[]+)(?:\[(.*)\])?$/);
  const name = m?.[1] ?? block.trim();
  const props = (m?.[2] ?? '')
    .split(',')
    .map((p) => p.split('='))
    .filter((p) => p.length === 2 && p[0].trim());
  return props.length ? { Name: name, Properties: Object.fromEntries(props.map(([k, v]) => [k.trim(), v.trim()])) } : { Name: name };
}

function stateText(state: unknown): string {
  const s = obj(state);
  const name = typeof s.Name === 'string' ? s.Name : '';
  const props = Object.entries(obj(s.Properties)).map(([k, v]) => `${k}=${v}`);
  return props.length ? `${name}[${props.join(',')}]` : name;
}

function targetJson(t: OreTarget): Json {
  const preset = REPLACES.find((r) => r.key === t.replaces);
  const target = preset?.tag
    ? { predicate_type: 'minecraft:tag_match', tag: preset.tag }
    : preset?.block
      ? { predicate_type: 'minecraft:block_match', block: preset.block }
      : t.replaces.startsWith('#')
        ? { predicate_type: 'minecraft:tag_match', tag: t.replaces.slice(1) }
        : { predicate_type: 'minecraft:block_match', block: t.replaces };
  return { target, state: stateJson(t.block) };
}

function targetFrom(json: unknown): OreTarget | null {
  const j = obj(json);
  const target = obj(j.target);
  const block = stateText(j.state);
  if (target.predicate_type === 'minecraft:tag_match' && typeof target.tag === 'string') {
    const preset = REPLACES.find((r) => r.tag === target.tag);
    return { replaces: preset ? preset.key : `#${target.tag}`, block };
  }
  if (target.predicate_type === 'minecraft:block_match' && typeof target.block === 'string') {
    const preset = REPLACES.find((r) => r.block === target.block);
    return { replaces: preset ? preset.key : target.block, block };
  }
  return null;
}

/** A height in the form: a plain number is an absolute Y. */
function heightFrom(v: unknown, fallback: string): string {
  const h = obj(v);
  return typeof h.absolute === 'number' ? String(h.absolute) : fallback;
}

/** Reads the three files into the form; missing files give the defaults. */
export function readOre(id: string, files: OreFiles): Ore {
  const ore = { ...newOre(), id };
  const config = obj(files.configured?.config);
  if (Array.isArray(config.targets)) {
    const targets = config.targets.map(targetFrom).filter((t): t is OreTarget => !!t);
    if (targets.length) ore.targets = targets;
  }
  ore.size = num(config.size, ore.size);
  ore.discard = num(config.discard_chance_on_air_exposure, ore.discard);
  const placement = Array.isArray(files.placed?.placement) ? (files.placed!.placement as unknown[]).map(obj) : [];
  for (const p of placement) {
    if (p.type === 'minecraft:count' && typeof p.count === 'number') {
      ore.frequency = 'count';
      ore.count = String(p.count);
    } else if (p.type === 'minecraft:rarity_filter' && typeof p.chance === 'number') {
      ore.frequency = 'rarity';
      ore.rarity = String(p.chance);
    } else if (p.type === 'minecraft:height_range') {
      const h = obj(p.height);
      ore.shape = h.type === 'minecraft:uniform' ? 'uniform' : 'trapezoid';
      ore.min = heightFrom(h.min_inclusive, ore.min);
      ore.max = heightFrom(h.max_inclusive, ore.max);
    }
  }
  const modifier = files.modifier;
  if (modifier && holderText(modifier.biomes)) ore.biomes = holderText(modifier.biomes);
  if (modifier && typeof modifier.step === 'string') ore.step = modifier.step;
  const script = files.script ? readOreScript(files.script) : null;
  if (script?.biomes) ore.biomes = script.biomes;
  if (script) ore.step = script.step;
  return ore;
}

const KNOWN_PLACEMENT = new Set(['minecraft:count', 'minecraft:rarity_filter', 'minecraft:in_square', 'minecraft:height_range', 'minecraft:biome']);
// Number inputs hand back numbers, typed text strings; both count.
const n = (text: string | number) => Number(String(text).replace(',', '.'));

/** What is still missing before the files can be written; empty when complete. */
export function oreMissing(ore: Ore): string[] {
  const missing: string[] = [];
  if (!validOreId(ore.id)) missing.push('id');
  if (!ore.targets.some((t) => t.block.trim())) missing.push('block');
  // Several biomes become a list; a tag must stand alone.
  if (holderSet(ore.biomes) === null) missing.push('biomes');
  return missing;
}

/** The three files as JSON text, merged into what they held before. */
export function writeOre(ore: Ore, before: OreFiles): { configured: string; placed: string; modifier: string } {
  const configured = {
    ...(before.configured ?? {}),
    type: 'minecraft:ore',
    config: {
      ...obj(before.configured?.config),
      size: Math.round(n(ore.size)) || 1,
      discard_chance_on_air_exposure: n(ore.discard) || 0,
      targets: ore.targets.filter((t) => t.block.trim()).map(targetJson),
    },
  };
  const old = Array.isArray(before.placed?.placement) ? (before.placed!.placement as unknown[]).map(obj) : [];
  const unknown = old.filter((p) => !KNOWN_PLACEMENT.has(String(p.type)));
  const height = { type: `minecraft:${ore.shape}`, min_inclusive: { absolute: Math.round(n(ore.min)) }, max_inclusive: { absolute: Math.round(n(ore.max)) } };
  const placed = {
    ...(before.placed ?? {}),
    feature: ore.id,
    placement: [
      ore.frequency === 'count' ? { type: 'minecraft:count', count: Math.round(n(ore.count)) || 1 } : { type: 'minecraft:rarity_filter', chance: Math.round(n(ore.rarity)) || 1 },
      { type: 'minecraft:in_square' },
      { type: 'minecraft:height_range', height },
      ...unknown,
      { type: 'minecraft:biome' },
    ],
  };
  const modifier = {
    ...(before.modifier ?? {}),
    type: 'forge:add_features',
    biomes: holderSet(ore.biomes),
    features: ore.id,
    step: ore.step || 'underground_ores',
  };
  const text = (j: unknown) => `${JSON.stringify(j, null, 2)}\n`;
  return { configured: text(configured), placed: text(placed), modifier: text(modifier) };
}

const quote = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/**
 * The biome part of the ore on Fabric: a startup script that adds the placed feature to the
 * biomes through Fabric API. KubeJS 6's own `WorldgenEvents.add` / `addOre` only logs "not
 * supported in 1.20", so the script calls Fabric API directly. The vein and its placement stay
 * the two data files.
 */
export function writeOreScript(ore: Ore): string {
  const set = holderSet(ore.biomes) ?? [];
  const list = Array.isArray(set) ? set : [set];
  const selector =
    list.length === 1 && list[0].startsWith('#')
      ? `$BiomeSelectors.tag($TagKey.create($Registries.BIOME, ${quote(list[0].slice(1))}))`
      : `$BiomeSelectors.includeByKey(${list.map((id) => `$ResourceKey.create($Registries.BIOME, ${quote(id)})`).join(', ')})`;
  const lines = [
    `// ${ore.id}: made with KubeJS Lab's ore form. Adds the ore's placed feature to its biomes`,
    '// through Fabric API; the vein and its placement are the data files of the same name.',
    '(() => {',
    "  const $BiomeModifications = Java.loadClass('net.fabricmc.fabric.api.biome.v1.BiomeModifications')",
    "  const $BiomeSelectors = Java.loadClass('net.fabricmc.fabric.api.biome.v1.BiomeSelectors')",
    "  const $Registries = Java.loadClass('net.minecraft.core.registries.Registries')",
    "  const $ResourceKey = Java.loadClass('net.minecraft.resources.ResourceKey')",
    "  const $TagKey = Java.loadClass('net.minecraft.tags.TagKey')",
    '  $BiomeModifications.addFeature(',
    `    ${selector},`,
    `    ${quote(ore.step || 'underground_ores')},`,
    `    $ResourceKey.create($Registries.PLACED_FEATURE, ${quote(ore.id)})`,
    '  )',
    '})()',
  ];
  return `${lines.join('\n')}\n`;
}

const STRING = String.raw`'((?:[^'\\]|\\.)*)'`;
const unquote = (s: string) => s.replace(/\\(.)/g, '$1');

/** What the ore script says: the ore id, its biomes and step; null if it is no ore script. */
export function readOreScript(text: string): { id: string; biomes: string; step: string } | null {
  const add = text.indexOf('BiomeModifications.addFeature(');
  if (add < 0) return null;
  const call = text.slice(add);
  const id = call.match(new RegExp(String.raw`PLACED_FEATURE\s*,\s*${STRING}`));
  if (!id) return null;
  const tag = call.match(new RegExp(String.raw`BiomeSelectors\.tag\([^)]*?BIOME\s*,\s*${STRING}`));
  const keys = [...(call.match(/BiomeSelectors\.includeByKey\(([\s\S]*?)\),\s*\n/)?.[1] ?? '').matchAll(new RegExp(String.raw`BIOME\s*,\s*${STRING}`, 'g'))].map((m) => unquote(m[1]));
  // The second argument, on its own line after the biome selector.
  const step = call.match(new RegExp(String.raw`addFeature\(\s*\n.*,\s*\n\s*${STRING}\s*,`));
  return {
    id: unquote(id[1]),
    biomes: tag ? `#${unquote(tag[1])}` : keys.join(', '),
    step: step ? unquote(step[1]) : 'underground_ores',
  };
}
