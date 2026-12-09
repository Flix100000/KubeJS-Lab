// Names and texts set by a client script, `ClientEvents.lang('en_us', event => { … })`: KubeJS 6
// renames items, blocks, mobs and biomes or sets any translation key for one language, without a
// lang file. Lines the form does not recognise are kept as written.

import { parse, type AnyNode } from 'acorn';
import { quote } from './calls';

export const LANG_EVENT = 'ClientEvents.lang';
export type LangKind = 'item' | 'block' | 'entity' | 'biome' | 'key';
export const LANG_KINDS: LangKind[] = ['item', 'block', 'entity', 'biome', 'key'];
const METHOD: Record<LangKind, string> = { item: 'renameItem', block: 'renameBlock', entity: 'renameEntity', biome: 'renameBiome', key: 'add' };

export interface LangEntry {
  kind: LangKind;
  /** The item, block, mob or biome id, or the translation key. */
  target: string;
  text: string;
}

export interface LangCall {
  /** Minecraft's language code, e.g. en_us or de_de. */
  lang: string;
  param: string;
  entries: LangEntry[];
  extra: string[];
}

export const newLangEntry = (kind: LangKind = 'item'): LangEntry => ({ kind, target: '', text: '' });
export const newLangCall = (lang = 'en_us'): LangCall => ({ lang, param: 'event', entries: [newLangEntry()], extra: [] });

export function writeLang(call: LangCall): { code: string; missing: boolean } {
  const e = call.param;
  const done = call.entries.filter((x) => x.target.trim() && x.text);
  const body = [...done.map((x) => `${e}.${METHOD[x.kind]}(${quote(x.target.trim())}, ${quote(x.text)})`), ...call.extra];
  const lang = call.lang.trim().toLowerCase();
  const code = [`${LANG_EVENT}(${quote(lang)}, ${e} => {`, ...body.map((l) => `  ${l}`), '})'].join('\n');
  return { code, missing: !/^[a-z]{2,3}_[a-z]{2,3}$/.test(lang) || done.length === 0 };
}

const STR = `'((?:[^'\\\\]|\\\\.)*)'`;
const unescape = (s: string) => s.replace(/\\n/g, '\n').replace(/\\(.)/g, '$1');

/** The lang event around `offset`: where it is and what it holds; null if the cursor is in none. */
export function langAt(source: string, offset: number): { start: number; end: number; call: LangCall } | null {
  let program;
  try {
    program = parse(source, { ecmaVersion: 'latest', sourceType: 'script', allowReturnOutsideFunction: true });
  } catch {
    return null;
  }
  for (const statement of program.body as AnyNode[]) {
    if (statement.type !== 'ExpressionStatement' || offset < statement.start || offset > statement.end) continue;
    const c = statement.expression;
    if (c.type !== 'CallExpression' || c.callee.type !== 'MemberExpression') continue;
    const name = `${(c.callee.object as AnyNode).type === 'Identifier' ? (c.callee.object as { name: string }).name : ''}.${(c.callee.property as { name?: string }).name}`;
    if (name !== LANG_EVENT) continue;
    const [lang, callback] = c.arguments as AnyNode[];
    if (lang?.type !== 'Literal' || typeof lang.value !== 'string' || !callback) return null;
    if ((callback.type !== 'ArrowFunctionExpression' && callback.type !== 'FunctionExpression') || callback.body.type !== 'BlockStatement') return null;
    const param = callback.params[0]?.type === 'Identifier' ? callback.params[0].name : 'event';
    const call: LangCall = { lang: lang.value, param, entries: [], extra: [] };
    for (const s of callback.body.body as AnyNode[]) {
      const text = source.slice(s.start, s.end).replace(/;$/, '').trim();
      const entry = readEntry(text, param);
      if (entry) call.entries.push(entry);
      else call.extra.push(text);
    }
    if (call.entries.length === 0) call.entries.push(newLangEntry());
    return { start: statement.start, end: statement.end, call };
  }
  return null;
}

function readEntry(text: string, param: string): LangEntry | null {
  const m = text.match(new RegExp(`^${param.replace(/\$/g, '\\$')}\\.(\\w+)\\(${STR}, ${STR}\\)$`));
  if (!m) return null;
  const kind = LANG_KINDS.find((k) => METHOD[k] === m[1]);
  return kind ? { kind, target: unescape(m[2]), text: unescape(m[3]) } : null;
}
