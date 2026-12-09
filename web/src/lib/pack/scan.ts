// "My pack": everything this pack changes, read from its own files, as cards. A card knows where
// it came from (file and line), so a click opens the form for it.

import { DROPS_EVENTS, DROPS_KINDS, fullId, namesTable } from '../forms/drops';
import { parse, type AnyNode } from 'acorn';
import { scanStartup } from '../objects/scan';
import { ruleAt } from '../forms/rules';
import { biomeChangeKind } from '../data/biome';
import { canonicalFolder } from '../target/paths';

export type PackSection =
  | 'objects'
  | 'changes'
  | 'recipes'
  | 'rules'
  | 'drops'
  | 'tags'
  | 'client'
  | 'world'
  | 'progress'
  | 'looks'
  | 'other';
export const PACK_SECTIONS: PackSection[] = ['objects', 'changes', 'recipes', 'rules', 'drops', 'tags', 'world', 'progress', 'looks', 'client', 'other'];

export interface PackCard {
  section: PackSection;
  /** What it is, in a word or two: "item", "shaped recipe", "rule" … (an i18n key part). */
  kind: string;
  /** The id or name it is about, e.g. kubejs:ruby or a trigger; may be empty. */
  title: string;
  /** Extra words: the rule's trigger key, a recipe's type, a registry. */
  detail?: string;
  /** An item id for the picture. */
  icon?: string;
  path: string;
  line: number;
}

const OPTIONS = { ecmaVersion: 'latest', sourceType: 'script', allowReturnOutsideFunction: true } as const;
const ID = /^#?[a-z0-9_.-]+:[a-z0-9_./-]+$/;
const lineAt = (text: string, offset: number) => text.slice(0, offset).split('\n').length;

/** The first string in a node that looks like an id, e.g. a recipe's result. */
function firstId(node: unknown): string | null {
  let found: string | null = null;
  const visit = (n: unknown) => {
    if (found || !n || typeof n !== 'object') return;
    if (Array.isArray(n)) return n.forEach(visit);
    const a = n as AnyNode;
    if (a.type === 'Literal' && typeof a.value === 'string') {
      const v = a.value.replace(/^\d+x\s+/, '');
      if (ID.test(v)) found = v;
      return;
    }
    for (const [k, v] of Object.entries(a)) if (k !== 'callee') visit(v);
  };
  visit(node);
  return found;
}

/** `Group.name` of a call like `ServerEvents.recipes(...)`, or null. */
function eventName(node: AnyNode): string | null {
  if (node.type !== 'ExpressionStatement' || node.expression.type !== 'CallExpression') return null;
  const callee = node.expression.callee;
  if (callee.type !== 'MemberExpression' || callee.object.type !== 'Identifier' || callee.property.type !== 'Identifier') return null;
  return /Events$/.test(callee.object.name) ? `${callee.object.name}.${callee.property.name}` : null;
}

/** The statements inside an event's callback. */
function callbackBody(node: AnyNode): AnyNode[] {
  const call = (node as { expression: AnyNode & { arguments: AnyNode[] } }).expression;
  const fn = call.arguments[call.arguments.length - 1];
  return fn && (fn.type === 'ArrowFunctionExpression' || fn.type === 'FunctionExpression') && fn.body.type === 'BlockStatement' ? (fn.body.body as AnyNode[]) : [];
}

/** The innermost call of a chain like `event.shaped(...).id('x')`, with its method name. */
function rootCall(expr: AnyNode): { method: string; call: AnyNode } | null {
  let e: AnyNode = expr;
  while (e.type === 'CallExpression' && e.callee.type === 'MemberExpression' && e.callee.object.type === 'CallExpression') e = e.callee.object as AnyNode;
  if (e.type !== 'CallExpression' || e.callee.type !== 'MemberExpression' || e.callee.property.type !== 'Identifier') return null;
  return { method: e.callee.property.name, call: e };
}

function scanServer(path: string, text: string): PackCard[] {
  let program;
  try {
    program = parse(text, OPTIONS);
  } catch {
    return [{ section: 'other', kind: 'broken', title: path, path, line: 1 }];
  }
  const out: PackCard[] = [];
  for (const node of program.body as AnyNode[]) {
    const name = eventName(node);
    const line = lineAt(text, node.start);
    if (!name) continue;
    const rule = ruleAt(text, node.start + 1);
    if (rule) {
      out.push({ section: 'rules', kind: 'rule', title: rule.call.target, detail: rule.call.trigger, path, line });
      continue;
    }
    if (name === 'ServerEvents.recipes') {
      for (const s of callbackBody(node)) {
        if (s.type !== 'ExpressionStatement') continue;
        const root = rootCall(s.expression as AnyNode);
        if (!root) continue;
        const id = firstId((root.call as { arguments: unknown }).arguments);
        const kind = root.method === 'remove' ? 'recipeRemoved' : root.method === 'replaceInput' || root.method === 'replaceOutput' ? 'recipeReplaced' : 'recipe';
        out.push({ section: 'recipes', kind, title: id ?? '', detail: root.method, icon: id && !id.startsWith('#') ? id : undefined, path, line: lineAt(text, s.start) });
      }
      continue;
    }
    if (name === 'ServerEvents.tags') {
      const registry = firstId([(node as { expression: { arguments: unknown[] } }).expression.arguments[0]]) ?? '';
      const target = (node as { expression: { arguments: AnyNode[] } }).expression.arguments[0];
      const reg = target?.type === 'Literal' ? String(target.value) : registry;
      for (const s of callbackBody(node)) {
        if (s.type !== 'ExpressionStatement') continue;
        const root = rootCall(s.expression as AnyNode);
        const tag = root ? firstId((root.call as { arguments: unknown }).arguments) : null;
        if (root && tag) out.push({ section: 'tags', kind: 'tag', title: tag.startsWith('#') ? tag : `#${tag}`, detail: `${root.method} · ${reg}`, path, line: lineAt(text, s.start) });
      }
      continue;
    }
    const target = firstId([(node as { expression: { arguments: AnyNode[] } }).expression.arguments[0]]) ?? '';
    if (/^ServerEvents\.(block|entity|chest|fishing|gift|generic)LootTables$/.test(name)) {
      // The target is the first id inside: `event.modifyBlock('minecraft:stone', …)`.
      const block = name === 'ServerEvents.blockLootTables';
      const kind = block ? 'blockDrops' : name === 'ServerEvents.entityLootTables' ? 'entityDrops' : 'lootScript';
      const lootKind = DROPS_KINDS.find((k) => DROPS_EVENTS[k] === name)!;
      for (const s of callbackBody(node)) {
        if (s.type !== 'ExpressionStatement') continue;
        const root = rootCall(s.expression as AnyNode);
        const id = root ? firstId((root.call as { arguments: unknown }).arguments) ?? '' : '';
        out.push({ section: 'drops', kind, title: id && namesTable(lootKind) ? fullId(lootKind, id) : id, icon: block && id ? id : undefined, path, line: lineAt(text, s.start) });
      }
    } else if (name === 'EntityEvents.checkSpawn' || name === 'EntityEvents.spawned') {
      out.push({ section: 'drops', kind: name === 'EntityEvents.checkSpawn' ? 'spawnBlock' : 'spawnEquip', title: target, path, line });
    } else if (name === 'ServerEvents.compostableRecipes') {
      out.push({ section: 'recipes', kind: 'compost', title: '', path, line });
    } else {
      out.push({ section: 'other', kind: 'event', title: name, path, line });
    }
  }
  return out;
}

function scanStartupFile(path: string, text: string): PackCard[] {
  const out: PackCard[] = scanStartup(path, text).map((o) => ({
    section: o.kind === 'created' ? ('objects' as const) : ('changes' as const),
    // `reg:item` for a new item: the label says "new" and the registry.
    kind: o.kind === 'created' ? `reg:${o.registry.replace(/^minecraft:/, '')}` : 'modify',
    title: o.id,
    detail: o.displayName,
    icon: o.registry.replace(/^minecraft:/, '') === 'item' || o.registry.replace(/^minecraft:/, '') === 'block' || o.kind === 'changed' ? o.id : undefined,
    path,
    line: o.line,
  }));
  for (const m of text.matchAll(/StartupEvents\.modifyCreativeTab\(\s*['"]([^'"]+)['"]/g)) out.push({ section: 'changes', kind: 'creative', title: m[1], path, line: lineAt(text, m.index!) });
  for (const m of text.matchAll(/ItemEvents\.toolTierRegistry\(/g)) out.push({ section: 'objects', kind: 'tier', title: '', path, line: lineAt(text, m.index!) });
  return out;
}

function scanClient(path: string, text: string): PackCard[] {
  const out: PackCard[] = [];
  for (const m of text.matchAll(/(ItemEvents\.tooltip|JEIEvents\.[a-zA-Z]+|REIEvents\.[a-zA-Z]+|ClientEvents\.[a-zA-Z]+)\(/g)) {
    const kind = m[1].startsWith('ItemEvents') ? 'tooltip' : m[1].startsWith('JEI') || m[1].startsWith('REI') ? 'viewer' : 'event';
    out.push({ section: 'client', kind, title: kind === 'event' ? m[1] : '', path, line: lineAt(text, m.index!) });
  }
  return out;
}

/** A data file: what it is by its folder (and a biome modifier by its type). */
function scanData(path: string, text: string): PackCard[] {
  const m = path.match(/^data\/([^/]+)\/(.+)\/([^/]+)\.json$/);
  if (!m) return [];
  const [, ns, rawFolder, name] = m;
  // 1.20 spells most folders in the plural (`loot_tables`, `advancements`).
  const folder = canonicalFolder(rawFolder);
  const id = `${ns}:${name}`;
  const card = (section: PackSection, kind: string, icon?: string): PackCard[] => [{ section, kind, title: id, icon, path, line: 1 }];
  if (folder === 'loot_table' || folder.startsWith('loot_table/')) return [{ section: 'drops', kind: 'loot', title: `${ns}:${folder.replace(/^loot_table\/?/, '')}${folder === 'loot_table' ? '' : '/'}${name}`, path, line: 1 }];
  if (folder === 'advancement') return card('progress', 'advancement');
  if (folder === 'damage_type') return card('progress', 'damage');
  if (folder === 'trim_material') return card('progress', 'trim', 'minecraft:coast_armor_trim_smithing_template');
  if (folder === 'worldgen/placed_feature') return card('world', 'ore');
  if (folder === 'forge/biome_modifier') {
    let json: Record<string, unknown> | null = null;
    try {
      json = JSON.parse(text);
    } catch {
      // A broken file still shows, as a biome change.
    }
    return biomeChangeKind(json) ? card('world', 'biome') : [];
  }
  if (folder === 'worldgen/configured_feature') return [];
  if (folder.startsWith('tags/')) return [{ section: 'tags', kind: 'tagFile', title: `#${ns}:${name}`, detail: folder.slice(5), path, line: 1 }];
  return card('other', 'data');
}

/** Pictures and sounds under assets/. */
function scanAsset(path: string): PackCard[] {
  const m = path.match(/^assets\/([^/]+)\/(textures|sounds)\/(.+)\.(png|ogg)$/);
  if (!m) return [];
  const [, ns, kind, rest] = m;
  return [{ section: 'looks', kind: kind === 'textures' ? 'texture' : 'soundFile', title: `${ns}:${rest}`, path, line: 1 }];
}

/** Cards for every file; `read` gives a file's text. */
export async function scanPack(paths: string[], read: (path: string) => Promise<string>): Promise<PackCard[]> {
  const cards: PackCard[] = [];
  await Promise.all(
    paths.map(async (path) => {
      try {
        if (/^assets\/.+\.(png|ogg)$/.test(path)) return void cards.push(...scanAsset(path));
        if (/^startup_scripts\/.+\.js$/.test(path)) return void cards.push(...scanStartupFile(path, await read(path)));
        if (/^server_scripts\/.+\.js$/.test(path)) return void cards.push(...scanServer(path, await read(path)));
        if (/^client_scripts\/.+\.js$/.test(path)) return void cards.push(...scanClient(path, await read(path)));
        if (/^data\/.+\.json$/.test(path)) return void cards.push(...scanData(path, await read(path)));
      } catch {
        // An unreadable file shows nothing.
      }
    }),
  );
  return cards.sort((a, b) => a.path.localeCompare(b.path) || a.line - b.line);
}
