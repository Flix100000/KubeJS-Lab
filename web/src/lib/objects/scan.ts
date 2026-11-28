// What this pack created or changed: read from the scripts and asset files themselves, so the list
// always matches the files (no extra bookkeeping file).

export interface FoundObject {
  /** Full id, e.g. kubejs:ruby or minecraft:stick. */
  id: string;
  /** created: event.create in a registry event; changed: event.modify; renamed / looks: assets. */
  kind: 'created' | 'changed' | 'renamed' | 'looks';
  /** item, block, fluid … for created ones. */
  registry: string;
  path: string;
  line: number;
  /** The English name a script gives a created object (`.displayName('Ruby')`). */
  displayName?: string;
}

const lineAt = (text: string, offset: number) => text.slice(0, offset).split('\n').length;

/** `event.create('id'[, 'type'])` inside `StartupEvents.registry('item', ...)`. */
export function scanStartup(path: string, text: string): FoundObject[] {
  const out: FoundObject[] = [];
  const events = [...text.matchAll(/StartupEvents\.registry\(\s*['"]([^'"]+)['"]/g)];
  for (let i = 0; i < events.length; i++) {
    const start = events[i].index!;
    const end = i + 1 < events.length ? events[i + 1].index! : text.length;
    const registry = events[i][1];
    const body = text.slice(start, end);
    const creates = [...body.matchAll(/\.create\(\s*['"]([^'"]+)['"]/g)];
    creates.forEach((m, j) => {
      const raw = m[1];
      // The chain of this create, up to the next one: where its display name would be.
      const chain = body.slice(m.index!, j + 1 < creates.length ? creates[j + 1].index! : body.length);
      const displayName = chain.match(/\.displayName\(\s*['"]([^'"]+)['"]/)?.[1];
      out.push({ id: raw.includes(':') ? raw : `kubejs:${raw}`, kind: 'created', registry, path, line: lineAt(text, start + m.index!), displayName });
    });
  }
  for (const event of text.matchAll(/(Item|Block)Events\.modification\(/g)) {
    const registry = event[1].toLowerCase();
    const rest = text.slice(event.index!);
    const next = rest.slice(1).search(/(Item|Block)Events\.modification\(|StartupEvents\./);
    const body = next < 0 ? rest : rest.slice(0, next + 1);
    for (const m of body.matchAll(/\.modify\(\s*(\[[^\]]*\]|['"][^'"]+['"])/g)) {
      const ids = [...m[1].matchAll(/['"]([^'"]+)['"]/g)].map((x) => x[1]);
      for (const id of ids) out.push({ id, kind: 'changed', registry, path, line: lineAt(text, event.index! + m.index!) });
    }
  }
  return out;
}

/** Names in `assets/<ns>/lang/<lang>.json` for items and blocks. */
export function scanLang(path: string, text: string): FoundObject[] {
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(text);
  } catch {
    return [];
  }
  const out: FoundObject[] = [];
  for (const key of Object.keys(json)) {
    const m = key.match(/^(item|block)\.([a-z0-9_.-]+)\.([a-z0-9_./-]+)$/);
    if (m) out.push({ id: `${m[2]}:${m[3]}`, kind: 'renamed', registry: m[1], path, line: 1 });
  }
  return out;
}

/** `assets/<ns>/models/item/<path>.json`: an item model the pack replaces. */
export function scanModel(path: string): FoundObject | null {
  const m = path.match(/^assets\/([^/]+)\/models\/item\/(.+)\.json$/);
  return m ? { id: `${m[1]}:${m[2]}`, kind: 'looks', registry: 'item', path, line: 1 } : null;
}

export const langPath = (ns: string, lang: 'en_us' | 'de_de') => `assets/${ns}/lang/${lang}.json`;
export const modelPath = (id: string) => {
  const [ns, p] = id.split(':');
  return `assets/${ns}/models/item/${p}.json`;
};

/** The lang file with one name set (or removed when empty), keys kept in their order. */
export function withName(text: string, key: string, name: string): string {
  let json: Record<string, unknown> = {};
  try {
    json = text.trim() ? JSON.parse(text) : {};
  } catch {
    throw new Error('lang file is not valid JSON');
  }
  if (name.trim()) json[key] = name.trim();
  else delete json[key];
  return `${JSON.stringify(json, null, 2)}\n`;
}

/** An item model that shows another item's look. */
export function lookAlikeModel(other: string): string {
  const [ns, p] = other.includes(':') ? other.split(':') : ['minecraft', other];
  return `${JSON.stringify({ parent: `${ns}:item/${p}` }, null, 2)}\n`;
}
