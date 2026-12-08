// Item NBT as Minecraft 1.20 stores an item's data, the counterpart of the 1.21 component list
// in components.ts: `{display:{Name:'{"text":"Ruby"}'},Enchantments:[{id:"minecraft:sharpness",lvl:3s}]}`.
// The same form model is read from and written to it; tags the form does not know stay as written.
import { parseSnbt, readJsonText, writeJsonText, writeSnbt, type RawComponent, type Snbt, type StackAttribute, type StackComponents } from './components';

// `n?: undefined` keeps an SNBT number ({n, suffix}) out of what the guard narrows to.
const isObject = (v: Snbt | undefined): v is { [key: string]: Snbt } & { n?: undefined } =>
  !!v && typeof v === 'object' && !Array.isArray(v) && !('suffix' in v && 'n' in v && Object.keys(v).length === 2);
const num = (v: Snbt | undefined): number | null =>
  typeof v === 'number' ? v : v && typeof v === 'object' && !Array.isArray(v) && 'n' in v && typeof v.n === 'number' ? v.n : null;

/** Attribute operations, by their number in 1.20 NBT. */
const OPERATION_BY_NUMBER: StackAttribute['operation'][] = ['add_value', 'add_multiplied_base', 'add_multiplied_total'];

/** The slots an attribute modifier can name in 1.20; without one it counts in every slot. */
export const NBT_SLOTS = ['any', 'mainhand', 'offhand', 'head', 'chest', 'legs', 'feet'];

function emptyModel(): StackComponents {
  return { enchantments: [], customName: null, itemName: null, lore: [], unbreakable: false, glint: null, customModelData: '', damage: '', rarity: '', attributes: [], other: [] };
}

/** Reads an item's NBT (`{…}`, or nothing) into the form model; throws when it is no NBT compound. */
export function readNbt(text: string): StackComponents {
  const out = emptyModel();
  const s = text.trim();
  if (!s) return out;
  const root = parseSnbt(s);
  if (!isObject(root)) throw new Error('not an NBT compound');
  for (const [key, value] of Object.entries(root)) {
    if (!readKnown(key, value, out)) out.other.push({ key, raw: writeSnbt(value) });
  }
  return out;
}

function readKnown(key: string, value: Snbt, out: StackComponents): boolean {
  switch (key) {
    case 'Enchantments': {
      if (!Array.isArray(value)) return false;
      const list = [];
      for (const e of value) {
        if (!isObject(e) || typeof e.id !== 'string' || num(e.lvl) === null || Object.keys(e).some((k) => k !== 'id' && k !== 'lvl')) return false;
        list.push({ id: e.id, level: num(e.lvl)! });
      }
      out.enchantments = list;
      return true;
    }
    case 'display': {
      if (!isObject(value)) return false;
      const rest: { [key: string]: Snbt } = {};
      for (const [k, v] of Object.entries(value)) {
        if (k === 'Name' && typeof v === 'string' && readJsonText(v)) out.customName = readJsonText(v);
        else if (k === 'Lore' && Array.isArray(v) && v.every((l) => typeof l === 'string' && readJsonText(l))) out.lore = v.map((l) => readJsonText(l as string)!);
        else rest[k] = v;
      }
      // Other display tags (a leather colour) stay as they are and are merged back on writing.
      if (Object.keys(rest).length) out.other.push({ key: 'display', raw: writeSnbt(rest) });
      return true;
    }
    case 'Unbreakable': {
      const n = num(value);
      if (n === null) return false;
      out.unbreakable = n !== 0;
      return true;
    }
    case 'CustomModelData':
    case 'Damage': {
      const n = num(value);
      if (n === null) return false;
      if (key === 'Damage') out.damage = n;
      else out.customModelData = n;
      return true;
    }
    case 'AttributeModifiers': {
      if (!Array.isArray(value)) return false;
      const list: StackAttribute[] = [];
      for (const m of value) {
        if (!isObject(m) || typeof m.AttributeName !== 'string' || num(m.Amount) === null) return false;
        if (Object.keys(m).some((k) => !['AttributeName', 'Name', 'Amount', 'Operation', 'UUID', 'Slot'].includes(k))) return false;
        list.push({
          attribute: m.AttributeName,
          amount: num(m.Amount)!,
          operation: OPERATION_BY_NUMBER[num(m.Operation) ?? 0] ?? 'add_value',
          slot: typeof m.Slot === 'string' ? m.Slot : 'any',
          id: typeof m.Name === 'string' ? m.Name : '',
        });
      }
      out.attributes = list;
      return true;
    }
  }
  return false;
}

/** A stable UUID for a modifier, as the four ints 1.20 stores: the same name gives the same UUID. */
function uuidOf(name: string): string {
  const ints: number[] = [];
  for (let k = 0; k < 4; k++) {
    let h = 0x811c9dc5 ^ (k * 0x9e3779b9);
    for (const ch of `${name}#${k}`) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193);
    ints.push(h | 0);
  }
  return `[I;${ints.join(',')}]`;
}

/** The model back as NBT: known tags first in a fixed order, then the rest; '' when it is empty. */
export function writeNbt(c: StackComponents, modId = 'kubejs'): string {
  const parts: string[] = [];
  const rest = new Map(c.other.map((o: RawComponent) => [o.key, o.raw]));

  const display: string[] = [];
  const keptDisplay = rest.get('display');
  if (keptDisplay) {
    try {
      const kept = parseSnbt(keptDisplay);
      if (isObject(kept)) for (const [k, v] of Object.entries(kept)) if (k !== 'Name' && k !== 'Lore') display.push(`${k}:${writeSnbt(v)}`);
    } catch {
      // Unreadable display tags are dropped rather than breaking the item.
    }
    rest.delete('display');
  }
  if (c.customName?.text) display.unshift(`Name:${writeSnbt(writeJsonText(c.customName))}`);
  const lore = c.lore.filter((l) => l.text);
  if (lore.length) display.splice(c.customName?.text ? 1 : 0, 0, `Lore:${writeSnbt(lore.map(writeJsonText))}`);
  if (display.length) parts.push(`display:{${display.join(',')}}`);

  const enchants = c.enchantments.filter((e) => e.id.trim());
  if (enchants.length) parts.push(`Enchantments:[${enchants.map((e) => `{id:${writeSnbt(e.id.trim())},lvl:${e.level}s}`).join(',')}]`);
  if (c.unbreakable) parts.push('Unbreakable:1b');
  if (c.customModelData !== '') parts.push(`CustomModelData:${c.customModelData}`);
  if (c.damage !== '') parts.push(`Damage:${c.damage}`);
  const attributes = c.attributes.filter((a) => a.attribute.trim());
  if (attributes.length) {
    const list = attributes.map((a, i) => {
      const name = a.id.trim() || `${modId}:${a.attribute.replace(/^.*[:.]/, '')}_${i}`;
      const slot = a.slot && a.slot !== 'any' ? `,Slot:${writeSnbt(a.slot)}` : '';
      return `{AttributeName:${writeSnbt(a.attribute.trim())},Name:${writeSnbt(name)},Amount:${a.amount}d,Operation:${Math.max(0, OPERATION_BY_NUMBER.indexOf(a.operation))},UUID:${uuidOf(name)}${slot}}`;
    });
    parts.push(`AttributeModifiers:[${list.join(',')}]`);
  }
  for (const [key, raw] of rest) parts.push(`${/^[A-Za-z0-9_\-.+]+$/.test(key) ? key : JSON.stringify(key)}:${raw}`);
  return parts.length ? `{${parts.join(',')}}` : '';
}
