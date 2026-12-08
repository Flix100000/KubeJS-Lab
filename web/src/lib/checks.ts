// Checks beyond syntax and types, from what the running game has loaded: an event in a script
// folder where it never fires, an id nothing in the game has (with the closest real one), and a
// recipe type no mod registers. They are hints (warnings), never errors: scripts may create ids
// that only exist after the next restart.

import { loadDataIds, loadEvents, loadMeta, loadRecipeIds, loadRecipes, loadRegistry, type ScriptType } from './wiki/data';
import { t } from './i18n.svelte';
import { classFilterDenied } from './api';
import { headerIssues } from './scriptHeaders';
import { oldSyntaxIssues } from './oldSyntax';
import { builtinTagNamespaces } from './target/tags';

/** A change that makes a finding go away: replaces the text from `start` to `end`. */
export interface Fix {
  title: string;
  /** The text between `start` and `end` when the finding was made; a fix only applies to that. */
  expected: string;
  start: number;
  end: number;
  text: string;
}

export interface Finding {
  start: number;
  end: number;
  message: string;
  fix?: Fix;
}

interface Known {
  /** `ServerEvents.recipes` → where it fires. */
  events: Map<string, ScriptType[]>;
  /** `ServerEvents` → the names of its events. */
  groups: Map<string, string[]>;
  ids: Set<string>;
  tags: Set<string>;
  /** Ids of items, blocks, fluids, entities: the ones a typo is compared with. */
  common: string[];
  mods: Set<string>;
  recipeTypes: Set<string>;
}

let known: Promise<Known> | null = null;

/** Forgets what the game had loaded, after a reload. */
export function forgetChecks(): void {
  known = null;
}

function loadKnown(): Promise<Known> {
  known ??= (async () => {
    const [groups, meta, recipes, recipeIds, dataIds] = await Promise.all([loadEvents(), loadMeta(), loadRecipes(), loadRecipeIds(), loadDataIds()]);
    const events = new Map<string, ScriptType[]>();
    const groupNames = new Map<string, string[]>();
    for (const g of groups) {
      groupNames.set(g.name, g.events.map((e) => e.name));
      for (const e of g.events) events.set(`${g.name}.${e.name}`, e.scriptTypes);
    }
    const ids = new Set<string>();
    const tags = new Set<string>();
    const common: string[] = [];
    for (const name of ['minecraft:item', 'minecraft:block', 'minecraft:fluid', 'minecraft:entity_type', 'minecraft:mob_effect', 'minecraft:enchantment', 'minecraft:potion', 'minecraft:sound_event', 'minecraft:attribute', 'minecraft:particle_type', 'minecraft:dimension']) {
      const r = await loadRegistry(name).catch(() => null);
      for (const e of r?.entries ?? []) {
        ids.add(e.id);
        if (['minecraft:item', 'minecraft:block', 'minecraft:fluid', 'minecraft:entity_type'].includes(name)) common.push(e.id);
      }
      for (const tag of r?.tags ?? []) tags.add(tag.id);
    }
    // The three vanilla dimensions, even where the dump lists no dimension registry.
    for (const id of ['minecraft:overworld', 'minecraft:the_nether', 'minecraft:the_end']) ids.add(id);
    for (const r of recipeIds) ids.add(r.id);
    for (const list of [dataIds.lootTables, dataIds.advancements, dataIds.predicates, dataIds.itemModifiers]) for (const id of list ?? []) ids.add(id);
    const recipeTypes = new Set<string>();
    for (const ns of recipes) for (const type of ns.types) recipeTypes.add(type.id);
    const mods = new Set([...builtinTagNamespaces(), ...meta.mods.map((m) => m.id)]);
    return { events, groups: groupNames, ids, tags, common: [...new Set(common)], mods, recipeTypes };
  })().catch((error) => {
    known = null;
    throw error;
  });
  return known;
}

/** Edit distance, capped: anything above `max` counts as far. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, row[j]);
    }
    if (best > max) return max + 1;
    prev = row;
  }
  return prev[b.length];
}

function closest(id: string, candidates: string[]): string | null {
  let best: string | null = null;
  let bestDistance = 3;
  for (const c of candidates) {
    const d = distance(id, c, 2);
    if (d < bestDistance) {
      best = c;
      bestDistance = d;
    }
  }
  return best;
}

/** Strings right after these calls name something new, not something the game must know. */
const DEFINING = /\.(id|create|displayName|texture|model|parentModel|tag|tagBlock|tagItem|tagBoth|translationKey|stage|group|add|remove|removeAll)\(\s*$/;
const ID = /^(#?)([a-z0-9_.-]+):([a-z0-9_./-]+)$/;

const classAnswers = new Map<string, boolean>();

/** Which of these classes the game's class filter refuses for scripts of this type. */
async function deniedClasses(type: ScriptType, names: string[]): Promise<Set<string>> {
  const unknown = [...new Set(names)].filter((name) => !classAnswers.has(`${type}:${name}`));
  if (unknown.length > 0) {
    const denied = new Set(await classFilterDenied(type, unknown).catch(() => []));
    for (const name of unknown) classAnswers.set(`${type}:${name}`, denied.has(name));
  }
  return new Set(names.filter((name) => classAnswers.get(`${type}:${name}`)));
}

/** All findings for one script. */
export async function checkAgainstGame(text: string, scriptType: ScriptType | null): Promise<Finding[]> {
  const k = await loadKnown();
  const out: Finding[] = [];

  // Events in the wrong folder.
  for (const m of text.matchAll(/\b([A-Z][A-Za-z]*Events)\.([a-zA-Z]+)\s*\(/g)) {
    const name = `${m[1]}.${m[2]}`;
    const types = k.events.get(name);
    if (!types || !scriptType || types.includes(scriptType)) continue;
    out.push({
      start: m.index!,
      end: m.index! + name.length,
      message: t('check.wrongFolder', { event: name, folders: types.map((x) => `${x}_scripts`).join(', '), here: `${scriptType}_scripts` }),
    });
  }

  const headers = headerIssues(text, k.mods);
  const needsMod = /^\s*\/\/\s*requires\s*[:=]?\s*\w+\s*$/m.test(text);

  // Events that do not exist in a group that does. Skipped when the file is made for another mod.
  if (!needsMod) {
    for (const m of text.matchAll(/\b([A-Z][A-Za-z]*Events)\.([a-zA-Z]+)\s*\(/g)) {
      const names = k.groups.get(m[1]);
      if (!names || names.includes(m[2])) continue;
      const event = `${m[1]}.${m[2]}`;
      const near = closest(m[2], names);
      out.push({
        start: m.index!,
        end: m.index! + event.length,
        message: near ? t('check.unknownEvent', { event, near: `${m[1]}.${near}` }) : t('check.unknownEventPlain', { event }),
      });
    }
  }

  // The headers KubeJS reads from the top comments.
  for (const issue of headers) {
    const { header } = issue;
    const base = { start: header.start, end: header.end };
    if (issue.kind === 'priority') out.push({ ...base, message: t('check.headerPriority', { value: header.value }) });
    else if (issue.kind === 'ignored') out.push({ ...base, message: t('check.headerIgnored', { name: header.name, value: header.value }) });
    else if (issue.kind === 'requires') out.push({ ...base, message: t('check.headerRequires', { mod: issue.mod }) });
    else out.push({ ...base, message: t('check.headerMisspelled', { name: header.name, suggestion: issue.suggestion }) });
  }

  // Code for another KubeJS.
  for (const issue of oldSyntaxIssues(text)) {
    if (issue.kind === 'onEvent') {
      const exists = issue.call && issue.replacement && k.events.has(issue.call);
      out.push({
        start: issue.start,
        end: issue.end,
        message: exists ? t('check.onEventFix', { event: issue.oldName, call: issue.call! }) : t('check.onEvent', { event: issue.oldName }),
        fix: exists ? { title: t('check.onEventQuickFix', { call: issue.call! }), expected: text.slice(issue.start, issue.end), start: issue.start, end: issue.end, text: issue.replacement! } : undefined,
      });
    } else if (issue.kind === 'nbt') {
      out.push({ start: issue.start, end: issue.end, message: t('check.nbt') });
    } else if (issue.kind === 'components') {
      out.push({ start: issue.start, end: issue.end, message: t('check.components') });
    } else if (!k.groups.has('LootEvents')) {
      out.push({ start: issue.start, end: issue.end, message: t('check.lootEvents') });
    }
  }

  // Java classes KubeJS' class filter refuses (asked from the game, once per name).
  if (scriptType) {
    const loads = [...text.matchAll(/\bJava\.loadClass\(\s*(['"])([\w.$]+)\1/g)];
    if (loads.length > 0) {
      const denied = await deniedClasses(scriptType, loads.map((m) => m[2]));
      for (const m of loads) {
        if (!denied.has(m[2])) continue;
        const start = m.index! + m[0].length - m[2].length - 1;
        out.push({ start, end: start + m[2].length, message: t('check.blockedClass', { name: m[2], scripts: `${scriptType}_scripts` }) });
      }
    }
  }

  // Recipe types nobody registers.
  for (const m of text.matchAll(/\.recipes\.([a-z0-9_]+)\.([a-z0-9_]+)\s*\(/g)) {
    const type = `${m[1]}:${m[2]}`;
    if (k.recipeTypes.has(type)) continue;
    const start = m.index! + '.recipes.'.length;
    out.push({ start, end: start + m[1].length + 1 + m[2].length, message: t('check.recipeType', { type }) });
  }

  // Ids and tags of loaded mods that the game does not have.
  for (const m of text.matchAll(/(['"])((?:(?!\1)[^\\\n])+)\1/g)) {
    const value = m[2];
    const parsed = value.replace(/^\d+x\s+/, '').match(ID);
    if (!parsed) continue;
    const [, hash, ns, path] = parsed;
    if (!k.mods.has(ns)) continue;
    // KubeJS' own namespace holds what scripts create, which exists only after a restart.
    if (ns === 'kubejs') continue;
    if (DEFINING.test(text.slice(Math.max(0, m.index! - 40), m.index!))) continue;
    const id = `${ns}:${path}`;
    // Some fields take a tag without the # (a tool tier's incorrectBlocksForDropsTag): known tags pass.
    if (hash ? k.tags.has(id) : k.ids.has(id) || k.tags.has(id)) continue;
    // Paths with a slash are mostly textures, models and data files, which the dump does not list.
    if (!hash && path.includes('/') && !k.ids.has(id)) continue;
    const near = hash ? null : closest(id, k.common);
    const start = m.index! + 1;
    out.push({
      start,
      end: start + value.length,
      message: hash ? t('check.unknownTag', { tag: id }) : near ? t('check.unknownIdNear', { id, near }) : t('check.unknownId', { id }),
    });
  }
  return out;
}
