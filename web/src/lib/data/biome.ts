// "Change biomes": one NeoForge (or Forge) biome modifier file that adds or removes mob spawns, or removes
// world features (e.g. a vanilla ore), in a set of biomes.
//
//   data/<ns>/neoforge/biome_modifier/<name>.json   (forge/biome_modifier on Forge)
//
// Adding features is the ore form's job. Keys the form does not know are kept when editing.
//
// Fabric on 1.20 has no biome modifier files: there the change is a startup script of KubeJS's
// own WorldgenEvents (startup_scripts/biomes/<name>.js), written anew each time.

import { biomeModifierFolder, BIOME_MODIFIER_PATTERN, loaderNamespace } from '../target/paths';
import { biomeTag } from '../target/tags';
import { getTarget, isLegacy } from '../target';

/** Whether biome changes are written as a WorldgenEvents script (Fabric on 1.20). */
export const biomeScript = () => isLegacy() && getTarget().loader === 'fabric';

type Json = Record<string, unknown>;

export type BiomeChangeKind = 'addSpawns' | 'removeSpawns' | 'removeFeatures';
export const BIOME_CHANGE_KINDS: BiomeChangeKind[] = ['addSpawns', 'removeSpawns', 'removeFeatures'];
/** The modifier type of each kind, without the loader's namespace. */
const TYPES: Record<BiomeChangeKind, string> = {
  addSpawns: 'add_spawns',
  removeSpawns: 'remove_spawns',
  removeFeatures: 'remove_features',
};

/** Biome tags people reach for most; anything else can be typed or picked. */
export const BIOME_TAGS = [
  '#minecraft:is_overworld',
  '#minecraft:is_nether',
  '#minecraft:is_end',
  '#minecraft:is_forest',
  '#minecraft:is_ocean',
  '#minecraft:is_mountain',
  '#minecraft:is_badlands',
  '#minecraft:is_jungle',
  '#minecraft:is_taiga',
];

/** The biome tags of the form's list, with the target's common tags. */
export const biomeTags = () => [...BIOME_TAGS, ...['is_desert', 'is_plains', 'is_snowy'].map((name) => `#${biomeTag(name)}`)];

/** The steps of world generation a feature can belong to; empty = all of them. */
export const STEPS = [
  'raw_generation',
  'lakes',
  'local_modifications',
  'underground_structures',
  'surface_structures',
  'strongholds',
  'underground_ores',
  'underground_decoration',
  'fluid_springs',
  'vegetal_decoration',
  'top_layer_modification',
];

export interface Spawn {
  entity: string;
  weight: string;
  min: string;
  max: string;
}

export interface BiomeChange {
  id: string;
  kind: BiomeChangeKind;
  /** One tag, one biome, or several biome ids separated by commas. */
  biomes: string;
  spawns: Spawn[];
  /** Entities to stop spawning, or features to remove: ids, or one tag. */
  ids: string[];
  /** For removed features: the generation step, '' = every step. */
  step: string;
}

export const newSpawn = (): Spawn => ({ entity: '', weight: '20', min: '1', max: '4' });

export const newBiomeChange = (kind: BiomeChangeKind = 'addSpawns'): BiomeChange => ({
  id: 'kubejs:',
  kind,
  biomes: '#minecraft:is_overworld',
  spawns: [newSpawn()],
  ids: [''],
  step: '',
});

export function biomeChangePath(id: string): string {
  const [ns, name] = id.includes(':') ? id.split(':', 2) : ['kubejs', id];
  if (biomeScript()) return `startup_scripts/biomes/${ns === 'kubejs' ? '' : `${ns}_`}${name}.js`;
  return `data/${ns}/${biomeModifierFolder()}/${name}.json`;
}

export function biomeChangeIdOf(path: string): string | null {
  const m = path.match(new RegExp(`^data/([^/]+)/${BIOME_MODIFIER_PATTERN}/(.+)\\.json$`));
  return m ? `${m[1]}:${m[2]}` : null;
}

/** The kind a modifier file has, or null for any other (e.g. an ore's add_features). */
export function biomeChangeKind(json: Json | null): BiomeChangeKind | null {
  const type = json?.type;
  return BIOME_CHANGE_KINDS.find((k) => type === `neoforge:${TYPES[k]}` || type === `forge:${TYPES[k]}`) ?? null;
}

const obj = (v: unknown): Json => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {});
const n = (text: string | number) => Number(String(text).replace(',', '.'));

/**
 * A holder set as NeoForge reads it: one tag or id as text, several ids as a list. A tag cannot
 * share a list with others, so that case is reported as invalid.
 */
export function holderSet(text: string): string | string[] | null {
  const parts = text
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  if (parts.length === 1) return parts[0];
  if (parts.some((p) => p.startsWith('#'))) return null;
  return parts;
}

/** A holder set from a file back into the text the form shows. */
export function holderText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === 'string').join(', ');
  return '';
}

const listOf = (value: unknown): string[] => {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === 'string');
  return [];
};

export function readBiomeChange(id: string, json: Json | null): BiomeChange {
  const change = newBiomeChange(biomeChangeKind(json) ?? 'addSpawns');
  change.id = id;
  if (!json) return change;
  change.biomes = holderText(json.biomes) || change.biomes;
  if (change.kind === 'addSpawns') {
    const raw = Array.isArray(json.spawners) ? json.spawners : json.spawners ? [json.spawners] : [];
    const spawns = raw.map(obj).map((s) => ({
      entity: typeof s.type === 'string' ? s.type : '',
      weight: String(s.weight ?? '20'),
      min: String(s.minCount ?? '1'),
      max: String(s.maxCount ?? '4'),
    }));
    if (spawns.length) change.spawns = spawns;
  } else {
    const ids = listOf(change.kind === 'removeSpawns' ? json.entity_types : json.features);
    if (ids.length) change.ids = ids;
    if (change.kind === 'removeFeatures') {
      const steps = listOf(json.steps);
      change.step = steps.length === 1 ? steps[0] : '';
    }
  }
  return change;
}

/** What is still missing; empty when the file can be written. */
export function biomeChangeMissing(change: BiomeChange): string[] {
  const missing: string[] = [];
  if (!/^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(change.id)) missing.push('id');
  if (holderSet(change.biomes) === null) missing.push('biomes');
  if (change.kind === 'addSpawns' ? !change.spawns.some((s) => s.entity.trim()) : holderSet(change.ids.join(',')) === null) missing.push('ids');
  return missing;
}

const quote = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
/** A holder set as KubeJS's BiomeFilter reads it: one text, or a list. */
const filterCode = (set: string | string[]) => (Array.isArray(set) ? `[${set.map(quote).join(', ')}]` : quote(set));

/** The change as a KubeJS 6 WorldgenEvents startup script. */
export function biomeChangeScript(change: BiomeChange): string {
  const biomes = filterCode(holderSet(change.biomes) ?? []);
  const lines = [`// ${change.id}: made with KubeJS Lab's biome form`];
  if (change.kind === 'addSpawns') {
    lines.push('WorldgenEvents.add(event => {');
    for (const s of change.spawns.filter((x) => x.entity.trim())) {
      const min = Math.max(1, Math.round(n(s.min)) || 1);
      lines.push(
        '  event.addSpawn(spawn => {',
        `    spawn.biomes = ${biomes}`,
        `    spawn.entity = ${quote(s.entity.trim())}`,
        // The mob's own category (monster, creature …), as a data file would take it.
        '    spawn._category = spawn._entity.getCategory()',
        `    spawn.weight = ${Math.max(1, Math.round(n(s.weight)) || 1)}`,
        `    spawn.minCount = ${min}`,
        `    spawn.maxCount = ${Math.max(min, Math.round(n(s.max)) || min)}`,
        '  })',
      );
    }
  } else {
    const ids = holderSet(change.ids.join(',')) ?? [];
    lines.push('WorldgenEvents.remove(event => {');
    if (change.kind === 'removeSpawns') {
      lines.push('  event.removeSpawns(spawns => {', `    spawns.biomes = ${biomes}`, `    spawns.mobs = ${filterCode(ids)}`, '  })');
    } else {
      const list = `[${(Array.isArray(ids) ? ids : [ids]).map(quote).join(', ')}]`;
      for (const step of change.step ? [change.step] : STEPS) lines.push(`  event.removeFeatureById(${biomes}, ${quote(step)}, ${list})`);
    }
  }
  lines.push('})');
  return `${lines.join('\n')}\n`;
}

export function writeBiomeChange(change: BiomeChange, before: Json | null): string {
  if (biomeScript()) return biomeChangeScript(change);
  // Fields of the other kinds go when the kind changes; unknown extra keys stay.
  const keep = { ...(before ?? {}) };
  for (const key of ['spawners', 'entity_types', 'features', 'steps']) delete keep[key];
  const json: Json = { ...keep, type: `${loaderNamespace()}:${TYPES[change.kind]}`, biomes: holderSet(change.biomes) };
  if (change.kind === 'addSpawns') {
    json.spawners = change.spawns
      .filter((s) => s.entity.trim())
      .map((s) => {
        const min = Math.max(1, Math.round(n(s.min)) || 1);
        return { type: s.entity.trim(), weight: Math.max(1, Math.round(n(s.weight)) || 1), minCount: min, maxCount: Math.max(min, Math.round(n(s.max)) || min) };
      });
  } else {
    const ids = holderSet(change.ids.join(','));
    if (change.kind === 'removeSpawns') json.entity_types = ids;
    else {
      json.features = ids;
      if (change.step) json.steps = change.step;
    }
  }
  return `${JSON.stringify(json, null, 2)}\n`;
}
