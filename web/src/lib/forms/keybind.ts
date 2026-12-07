// Own key binds without code. A key needs two scripts:
//
//   startup_scripts: KeyBindEvents.registry(event => { event.register('open_map').defaultKey('KEY_M') })
//   client_scripts:  KeyBindEvents.pressed('open_map', event => { event.player.sendData('open_map', {}) })
//
// The second sends the key press to the server, where the rule builder's trigger "a key is pressed"
// (NetworkEvents.dataReceived with the key's name) does the rest: give items, run commands …
// KubeJS names the key in the controls screen itself (key.kubejs.<name>, title case).

import { quote } from './calls';

export const KEYBIND_EVENT = 'KeyBindEvents.registry';
export const STARTUP_KEYS = 'startup_scripts/keybinds.js';
export const CLIENT_KEYS = 'client_scripts/keybinds.js';

/** Keys as KubeJS names them: GLFW's names without `GLFW_`. */
export const KEYS: string[] = [
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((c) => `KEY_${c}`),
  ...'0123456789'.split('').map((c) => `KEY_${c}`),
  ...Array.from({ length: 12 }, (_, i) => `KEY_F${i + 1}`),
  'KEY_TAB',
  'KEY_CAPS_LOCK',
  'KEY_LEFT_ALT',
  'KEY_GRAVE_ACCENT',
  'KEY_KP_0',
  'KEY_KP_1',
  'KEY_KP_2',
  'KEY_KP_3',
  'MOUSE_BUTTON_4',
  'MOUSE_BUTTON_5',
];

/** What Minecraft (and KubeJS, KubeJS Lab) already does with a key on its own, by default. */
const TAKEN: Record<string, string> = {
  KEY_W: 'move',
  KEY_A: 'move',
  KEY_S: 'move',
  KEY_D: 'move',
  KEY_E: 'inventory',
  KEY_Q: 'drop',
  KEY_F: 'swap',
  KEY_T: 'chat',
  KEY_TAB: 'players',
  KEY_L: 'advancements',
  KEY_P: 'social',
  KEY_C: 'toolbar',
  KEY_X: 'toolbar',
  ...Object.fromEntries('123456789'.split('').map((c) => [`KEY_${c}`, 'hotbar'])),
  KEY_F1: 'hud',
  KEY_F2: 'screenshot',
  KEY_F3: 'debug',
  KEY_F5: 'perspective',
  KEY_F11: 'fullscreen',
  KEY_I: 'kjslab',
  KEY_K: 'kubedex',
};

/** The default use of a key without a modifier, or null when the game leaves it free. */
export const takenBy = (k: Pick<KeyBind, 'key' | 'modifier'>): string | null => (k.modifier ? null : (TAKEN[k.key] ?? null));

export const MODIFIERS = ['', 'shift', 'control', 'alt'] as const;
export const CONTEXTS = ['', 'inGame', 'gui'] as const;

export interface KeyBind {
  /** The key's name: lower case, digits, _ (also the network channel). */
  id: string;
  /** A name from KEYS, or '' for unbound. */
  key: string;
  modifier: (typeof MODIFIERS)[number];
  context: (typeof CONTEXTS)[number];
  /** Writes the client part that tells the server about each press. */
  sendToServer: boolean;
}

export const newKeyBind = (): KeyBind => ({ id: '', key: 'KEY_G', modifier: '', context: 'inGame', sendToServer: true });

/** A readable key name: `KEY_G` → G, `MOUSE_BUTTON_4` → mouse 4. */
export const keyLabel = (key: string, mouse: string) => (key.startsWith('MOUSE_BUTTON_') ? `${mouse} ${key.slice(13)}` : key.replace(/^KEY_/, '').replace(/^KP_/, 'Num ').replace(/_/g, ' '));

export const validKeyId = (id: string) => /^[a-z0-9_]+$/.test(id);

export function registerCode(k: KeyBind, receiver = 'event'): string {
  let code = `${receiver}.register(${quote(k.id)})`;
  if (k.key) {
    code += `.defaultKey(${quote(k.key)})`;
    if (k.key.startsWith('MOUSE_')) code += '.mouseInputType()';
  }
  if (k.modifier) code += `.modifier(${quote(k.modifier)})`;
  if (k.context) code += `.${k.context}()`;
  return code;
}

const pressedCode = (id: string) => `KeyBindEvents.pressed(${quote(id)}, event => {\n  event.player.sendData(${quote(id)}, {})\n})\n`;

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Reads a `register('x')…` line into the form; null if it holds none. */
export function readKeyBind(line: string): KeyBind | null {
  const m = line.match(/\.register\(\s*['"]([a-z0-9_]+)['"]\s*\)/);
  if (!m) return null;
  const key = line.match(/\.defaultKey\(\s*['"]([A-Z0-9_]+)['"]\s*\)/)?.[1] ?? '';
  const modifier = (line.match(/\.modifier\(\s*['"](shift|control|alt)['"]\s*\)/)?.[1] ?? '') as KeyBind['modifier'];
  const context = (line.match(/\.(inGame|gui)\(\)/)?.[1] ?? '') as KeyBind['context'];
  return { id: m[1], key, modifier, context, sendToServer: true };
}

/**
 * The startup file with the key registered: an existing `register('x')…` line is replaced, else
 * the registration goes into the file's registry event, or a new event at the end.
 */
export function withRegistration(text: string, k: KeyBind): string {
  const line = new RegExp(`^([ \\t]*)(\\w+)\\.register\\(\\s*['"]${escape(k.id)}['"]\\s*\\)[^\\n]*$`, 'm');
  const found = text.match(line);
  if (found) return text.replace(line, `${found[1]}${registerCode(k, found[2])}`);
  const event = text.match(/^([ \t]*)KeyBindEvents\.registry\(\s*(\w+)\s*=>\s*\{\n/m);
  if (event) {
    const at = event.index! + event[0].length;
    return `${text.slice(0, at)}${event[1]}  ${registerCode(k, event[2])}\n${text.slice(at)}`;
  }
  const lead = text.trim() ? `${text.replace(/\n*$/, '')}\n\n` : '';
  // KeyBindEvents only exists in the game client: a dedicated server must skip it, not fail.
  return `${lead}// Keys only exist in the game client; a dedicated server skips this.\nif (Platform.isClientEnvironment()) {\n  ${KEYBIND_EVENT}(event => {\n    ${registerCode(k)}\n  })\n}\n`;
}

/** The client file with a press listener for the key, unless it already has one. */
export function withPressedListener(text: string, id: string): string {
  if (new RegExp(`KeyBindEvents\\.pressed\\(\\s*['"]${escape(id)}['"]`).test(text)) return text;
  const lead = text.trim() ? `${text.replace(/\n*$/, '')}\n\n` : '';
  return `${lead}${pressedCode(id)}`;
}

// ------------------------------------------------------------ F3 lines

export const DEBUG_EVENTS = { left: 'ClientEvents.leftDebugInfo', right: 'ClientEvents.rightDebugInfo' } as const;

export interface DebugLines {
  side: 'left' | 'right';
  lines: string[];
}

/** Reads `ClientEvents.leftDebugInfo(event => { event.lines.add('…') … })`; null if it is something else. */
export function readDebugLines(statement: string): DebugLines | null {
  const head = statement.match(/^ClientEvents\.(left|right)DebugInfo\(\s*(\w+)\s*=>\s*\{([\s\S]*)\}\s*\)\s*;?$/);
  if (!head) return null;
  const [, side, param, body] = head;
  const lines: string[] = [];
  for (const raw of body.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const m = raw.match(new RegExp(`^${param}\\.lines\\.add\\(\\s*'((?:[^'\\\\]|\\\\.)*)'\\s*\\);?$`));
    if (!m) return null;
    lines.push(m[1].replace(/\\(.)/g, '$1'));
  }
  return { side: side as DebugLines['side'], lines };
}

export function writeDebugLines(d: DebugLines): string {
  const lines = d.lines.filter((l) => l.trim());
  return `${DEBUG_EVENTS[d.side]}(event => {\n${lines.map((l) => `  event.lines.add(${quote(l)})`).join('\n')}\n})`;
}
