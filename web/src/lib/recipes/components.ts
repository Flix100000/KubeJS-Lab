// Item components in the syntax KubeJS reads after an item id, the same as /give:
// `minecraft:diamond_sword[enchantments={levels:{"minecraft:sharpness":3}},unbreakable={}]`.
// The form edits the common components; every other one is kept as written.

/** A parsed SNBT value. Numbers keep their suffix so `1b` stays a byte. */
export type Snbt = string | number | boolean | { n: number; suffix: string } | Snbt[] | { [key: string]: Snbt };

class Reader {
  i = 0;
  constructor(readonly s: string) {}
  peek() {
    return this.s[this.i];
  }
  skip() {
    while (this.i < this.s.length && /\s/.test(this.s[this.i])) this.i++;
  }
  expect(c: string) {
    this.skip();
    if (this.s[this.i] !== c) throw new Error(`expected ${c} at ${this.i}`);
    this.i++;
  }
  done() {
    this.skip();
    return this.i >= this.s.length;
  }
}

function readQuoted(r: Reader): string {
  const q = r.s[r.i++];
  let out = '';
  while (r.i < r.s.length && r.s[r.i] !== q) {
    if (r.s[r.i] === '\\') r.i++;
    out += r.s[r.i++];
  }
  if (r.s[r.i] !== q) throw new Error('unclosed string');
  r.i++;
  return out;
}

/** Unquoted words: values may hold ids with ':', compound keys may not (the ':' ends them). */
const WORD = /[A-Za-z0-9_\-.+:]/;
const KEY = /[A-Za-z0-9_\-.+]/;

function readWord(r: Reader, chars = WORD): string {
  const start = r.i;
  while (r.i < r.s.length && chars.test(r.s[r.i])) r.i++;
  if (start === r.i) throw new Error(`unexpected ${r.s[r.i]} at ${r.i}`);
  return r.s.slice(start, r.i);
}

function readValue(r: Reader): Snbt {
  r.skip();
  const c = r.peek();
  if (c === '{') {
    r.i++;
    const out: { [key: string]: Snbt } = {};
    r.skip();
    if (r.peek() === '}') {
      r.i++;
      return out;
    }
    for (;;) {
      r.skip();
      const key = r.peek() === '"' || r.peek() === "'" ? readQuoted(r) : readWord(r, KEY);
      r.expect(':');
      out[key] = readValue(r);
      r.skip();
      if (r.peek() === ',') {
        r.i++;
        continue;
      }
      r.expect('}');
      return out;
    }
  }
  if (c === '[') {
    r.i++;
    r.skip();
    // Typed arrays ([I;1,2]) are read as plain lists of numbers.
    if (/[BIL]/.test(r.peek()) && r.s[r.i + 1] === ';') r.i += 2;
    const out: Snbt[] = [];
    r.skip();
    if (r.peek() === ']') {
      r.i++;
      return out;
    }
    for (;;) {
      out.push(readValue(r));
      r.skip();
      if (r.peek() === ',') {
        r.i++;
        continue;
      }
      r.expect(']');
      return out;
    }
  }
  if (c === '"' || c === "'") return readQuoted(r);
  const word = readWord(r);
  if (word === 'true') return true;
  if (word === 'false') return false;
  const num = word.match(/^(-?\d*\.?\d+(?:e-?\d+)?)([bslfdBSLFD]?)$/);
  if (num) return num[2] ? { n: Number(num[1]), suffix: num[2].toLowerCase() } : Number(num[1]);
  return word;
}

/** One SNBT value, or throws. */
export function parseSnbt(text: string): Snbt {
  const r = new Reader(text);
  const value = readValue(r);
  if (!r.done()) throw new Error('trailing text');
  return value;
}

// Text with double quotes (JSON texts) goes in single quotes, like the game writes it.
const quoteString = (s: string) =>
  s.includes('"') && !s.includes("'") ? `'${s.replace(/\\/g, '\\\\')}'` : `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
const plainKey = (k: string) => (/^[A-Za-z0-9_\-.+]+$/.test(k) ? k : quoteString(k));

export function writeSnbt(value: Snbt): string {
  if (typeof value === 'string') return quoteString(value);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return `[${value.map(writeSnbt).join(',')}]`;
  if ('suffix' in value && typeof value.n === 'number' && Object.keys(value).length === 2) return `${value.n}${value.suffix}`;
  return `{${Object.entries(value).map(([k, v]) => `${plainKey(k)}:${writeSnbt(v)}`).join(',')}}`;
}

// ------------------------------------------------------------ the component list

export interface RawComponent {
  /** As written, e.g. `enchantments` or `minecraft:enchantments`; `!` in front removes it. */
  key: string;
  /** The value's text, empty for a removal. */
  raw: string;
}

/** Splits `[a=1,b={x:2}]` into its entries, keeping each value's text. */
export function splitPatch(patch: string): RawComponent[] {
  const s = patch.trim();
  if (!s) return [];
  if (!s.startsWith('[') || !s.endsWith(']')) throw new Error('not a component list');
  const r = new Reader(s.slice(1, -1));
  const out: RawComponent[] = [];
  while (!r.done()) {
    r.skip();
    let key = '';
    if (r.peek() === '!') {
      r.i++;
      key = `!${readWord(r)}`;
    } else {
      key = readWord(r);
      r.expect('=');
      r.skip();
      const start = r.i;
      readValue(r);
      out.push({ key, raw: r.s.slice(start, r.i).trim() });
    }
    if (key.startsWith('!')) out.push({ key, raw: '' });
    r.skip();
    if (r.peek() === ',') r.i++;
  }
  return out;
}

export function joinPatch(list: RawComponent[]): string {
  if (list.length === 0) return '';
  return `[${list.map((c) => (c.key.startsWith('!') ? c.key : `${c.key}=${c.raw}`)).join(',')}]`;
}

// ------------------------------------------------------------ texts

/** A text component the form can edit: text with colour, italic and bold. */
export interface StyledText {
  text: string;
  color: string;
  /** null = the game's default (custom names are italic by default). */
  italic: boolean | null;
  bold: boolean;
}

export const plainText = (text = ''): StyledText => ({ text, color: '', italic: null, bold: false });

/** A component's JSON (as 1.21.1 stores names and lore) as styled text, or null if it is more. */
export function readJsonText(json: string): StyledText | null {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return null;
  }
  if (typeof value === 'string') return plainText(value);
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (typeof v.text !== 'string' || !Object.keys(v).every((k) => ['text', 'color', 'italic', 'bold'].includes(k))) return null;
  return {
    text: v.text,
    color: typeof v.color === 'string' ? v.color : '',
    italic: typeof v.italic === 'boolean' ? v.italic : null,
    bold: v.bold === true,
  };
}

export function writeJsonText(text: StyledText): string {
  const out: Record<string, unknown> = { text: text.text };
  if (text.color) out.color = text.color;
  if (text.italic !== null) out.italic = text.italic;
  if (text.bold) out.bold = true;
  return JSON.stringify(out);
}

// ------------------------------------------------------------ the editable model

export interface StackEnchantment {
  id: string;
  level: number;
}

export interface StackAttribute {
  attribute: string;
  amount: number;
  operation: 'add_value' | 'add_multiplied_base' | 'add_multiplied_total';
  slot: string;
  /** The modifier's own id; made up from the attribute when empty. */
  id: string;
}

export interface StackComponents {
  enchantments: StackEnchantment[];
  customName: StyledText | null;
  itemName: StyledText | null;
  lore: StyledText[];
  unbreakable: boolean;
  glint: boolean | null;
  customModelData: number | '';
  damage: number | '';
  rarity: string;
  attributes: StackAttribute[];
  /** Everything else, kept as written. */
  other: RawComponent[];
}

export const RARITIES = ['common', 'uncommon', 'rare', 'epic'];
export const OPERATIONS: StackAttribute['operation'][] = ['add_value', 'add_multiplied_base', 'add_multiplied_total'];
export const SLOTS = ['any', 'mainhand', 'offhand', 'hand', 'head', 'chest', 'legs', 'feet', 'armor', 'body'];

const bare = (key: string) => key.replace(/^minecraft:/, '');
// `n?: undefined` keeps an SNBT number ({n, suffix}) out of what the guard narrows to.
const isObject = (v: Snbt | undefined): v is { [key: string]: Snbt } & { n?: undefined } => !!v && typeof v === 'object' && !Array.isArray(v) && !('suffix' in v && 'n' in v);
const num = (v: Snbt | undefined): number | null => (typeof v === 'number' ? v : isObject(v) ? null : v && typeof v === 'object' && 'n' in v ? (v as { n: number }).n : null);

/** Reads a component list into the model; whatever the form cannot show stays in `other`. */
export function readComponents(patch: string): StackComponents {
  const out: StackComponents = {
    enchantments: [],
    customName: null,
    itemName: null,
    lore: [],
    unbreakable: false,
    glint: null,
    customModelData: '',
    damage: '',
    rarity: '',
    attributes: [],
    other: [],
  };
  for (const c of splitPatch(patch)) {
    if (!readKnown(c, out)) out.other.push(c);
  }
  return out;
}

function readKnown(c: RawComponent, out: StackComponents): boolean {
  if (c.key.startsWith('!')) return false;
  let value: Snbt;
  try {
    value = parseSnbt(c.raw);
  } catch {
    return false;
  }
  switch (bare(c.key)) {
    case 'enchantments': {
      if (!isObject(value) || Object.keys(value).some((k) => k !== 'levels') || !isObject(value.levels)) return false;
      const list = Object.entries(value.levels).map(([id, level]) => ({ id, level: num(level) ?? 1 }));
      out.enchantments = list;
      return true;
    }
    case 'custom_name':
    case 'item_name': {
      const text = typeof value === 'string' ? readJsonText(value) : null;
      if (!text) return false;
      if (bare(c.key) === 'custom_name') out.customName = text;
      else out.itemName = text;
      return true;
    }
    case 'lore': {
      if (!Array.isArray(value)) return false;
      const lines = value.map((line) => (typeof line === 'string' ? readJsonText(line) : null));
      if (lines.some((l) => l === null)) return false;
      out.lore = lines as StyledText[];
      return true;
    }
    case 'unbreakable':
      if (!isObject(value) || Object.keys(value).length > 0) return false;
      out.unbreakable = true;
      return true;
    case 'enchantment_glint_override':
      if (typeof value !== 'boolean') return false;
      out.glint = value;
      return true;
    case 'custom_model_data':
    case 'damage': {
      const n = num(value);
      if (n === null) return false;
      if (bare(c.key) === 'damage') out.damage = n;
      else out.customModelData = n;
      return true;
    }
    case 'rarity':
      if (typeof value !== 'string' || !RARITIES.includes(value)) return false;
      out.rarity = value;
      return true;
    case 'attribute_modifiers': {
      if (!isObject(value) || Object.keys(value).some((k) => k !== 'modifiers') || !Array.isArray(value.modifiers)) return false;
      const list: StackAttribute[] = [];
      for (const m of value.modifiers) {
        if (!isObject(m) || typeof m.type !== 'string' || num(m.amount) === null || typeof m.operation !== 'string') return false;
        if (Object.keys(m).some((k) => !['type', 'amount', 'operation', 'slot', 'id'].includes(k))) return false;
        list.push({
          attribute: m.type,
          amount: num(m.amount)!,
          operation: m.operation as StackAttribute['operation'],
          slot: typeof m.slot === 'string' ? m.slot : 'any',
          id: typeof m.id === 'string' ? m.id : '',
        });
      }
      out.attributes = list;
      return true;
    }
  }
  return false;
}

/** The model back as a component list; the known ones first, in a fixed order, then the rest. */
export function writeComponents(c: StackComponents, modId = 'kubejs'): string {
  const list: RawComponent[] = [];
  const enchants = c.enchantments.filter((e) => e.id.trim());
  if (enchants.length) list.push({ key: 'enchantments', raw: writeSnbt({ levels: Object.fromEntries(enchants.map((e) => [e.id.trim(), e.level])) }) });
  if (c.customName && c.customName.text) list.push({ key: 'custom_name', raw: writeSnbt(writeJsonText(c.customName)) });
  if (c.itemName && c.itemName.text) list.push({ key: 'item_name', raw: writeSnbt(writeJsonText(c.itemName)) });
  const lore = c.lore.filter((l) => l.text);
  if (lore.length) list.push({ key: 'lore', raw: writeSnbt(lore.map(writeJsonText)) });
  if (c.unbreakable) list.push({ key: 'unbreakable', raw: '{}' });
  if (c.glint !== null) list.push({ key: 'enchantment_glint_override', raw: String(c.glint) });
  if (c.customModelData !== '') list.push({ key: 'custom_model_data', raw: String(c.customModelData) });
  if (c.damage !== '') list.push({ key: 'damage', raw: String(c.damage) });
  if (c.rarity) list.push({ key: 'rarity', raw: writeSnbt(c.rarity) });
  const attributes = c.attributes.filter((a) => a.attribute.trim());
  if (attributes.length) {
    list.push({
      key: 'attribute_modifiers',
      raw: writeSnbt({
        modifiers: attributes.map((a, i) => ({
          type: a.attribute.trim(),
          id: a.id.trim() || `${modId}:${a.attribute.replace(/^.*[:.]/, '')}_${i}`,
          amount: a.amount,
          operation: a.operation,
          slot: a.slot,
        })),
      }),
    });
  }
  return joinPatch([...list, ...c.other]);
}

/** Splits `minecraft:stick[...]` into the id and its component list. */
export function splitStack(text: string): { id: string; components: string } {
  // `[...]` holds data components (1.21), `{...}` NBT (1.20).
  const at = text.search(/[[{]/);
  return at < 0 ? { id: text.trim(), components: '' } : { id: text.slice(0, at).trim(), components: text.slice(at).trim() };
}
