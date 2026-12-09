// "When … then …" rules for people who do not write code: a trigger (an event), conditions on the
// player, and actions. Written as plain KubeJS code the block view can show; read back line by line
// (lines the form does not know stay as written).

import { parse, type AnyNode } from 'acorn';
import { quote } from './calls';
import { canonicalEvent, eventName, hasEvent } from '../target/events';

export type TargetKind = 'block' | 'item' | 'entity' | 'advancement' | 'command' | 'stage' | 'seconds' | 'text' | 'dimension' | 'detector' | 'channel';

export interface Trigger {
  /** Event, e.g. BlockEvents.rightClicked. */
  event: string;
  /** What the target names: a block, item, mob, advancement; null = no target. */
  target: TargetKind | null;
  /** How to reach the player from the event. */
  player: string;
  /**
   * For events without a player (explosions, server start): how to reach the server. Such a rule
   * starts with `const server = …` and has only actions that need no player.
   */
  server?: string;
  /** Whether `event.cancel()` stops what happened. */
  cancellable: boolean;
  /** A filter the event always gets, e.g. only players for a death. */
  fixed?: string;
  /**
   * An own command registered in `ServerEvents.commandRegistry` with this permission level (0 =
   * everyone, 2 = operators): the rule runs when it is typed, the target is the command's name.
   */
  register?: number;
  /** The target stays the event's filter even with a prelude (the prelude only checks something). */
  filtered?: boolean;
  /**
   * Lines right after `const player = …` that turn the target into a check (every N seconds, chat
   * text, dimension change), and how to read them back. Such a target is never an event argument.
   */
  prelude?: {
    write: (target: string) => string[];
    /** The target and how many lines it used, or null if the lines are not this prelude. */
    read: (lines: string[]) => { target: string; used: number } | null;
  };
}

const DIMENSION_KEY = 'kjslab_dimension';
const STR = `'((?:[^'\\\\]|\\\\.)*)'`;
const unescape = (s: string) => s.replace(/\\(.)/g, '$1');

/** Seconds as typed → ticks (at least 1). */
const ticksOf = (seconds: string | number) => Math.max(1, Math.round(Number(String(seconds).replace(',', '.')) * 20) || 0);
const secondsOf = (ticks: number) => String(Math.round((ticks / 20) * 100) / 100);

/** The explosion's world as a check line, `if (String(event.level.dimension) !== '…') return`. */
function dimensionCheck(): NonNullable<Trigger['prelude']> {
  return {
    write: (target) => (target.trim() ? [`if (String(event.level.dimension) !== ${quote(target.trim())}) return`] : []),
    read: (lines) => {
      const m = lines[0]?.match(new RegExp(`^if \\(String\\(event\\.level\\.dimension\\) !== ${STR}\\) return$`));
      return m ? { target: unescape(m[1]), used: 1 } : { target: '', used: 0 };
    },
  };
}

/** Once a second (on the server's clock), then the world check: for the world tick. */
function levelSecond(): NonNullable<Trigger['prelude']> {
  const head = 'if (server.tickCount % 20 !== 0) return';
  return {
    write: (target) => [head, ...dimensionCheck().write(target)],
    read: (lines) => {
      if (lines[0] !== head) return null;
      const rest = dimensionCheck().read(lines.slice(1))!;
      return { target: rest.target, used: rest.used + 1 };
    },
  };
}

/** A chat text check on `event.message`, for the chat and the chat decoration. */
const chatCheck: NonNullable<Trigger['prelude']> = {
  write: (target) => (target.trim() ? [`if (!String(event.message).toLowerCase().includes(${quote(target.trim().toLowerCase())})) return`] : []),
  read: (lines) => {
    const m = lines[0]?.match(new RegExp(`^if \\(!String\\(event\\.message\\)\\.toLowerCase\\(\\)\\.includes\\(${STR}\\)\\) return$`));
    return m ? { target: unescape(m[1]), used: 1 } : { target: '', used: 0 };
  },
};

export const TRIGGERS: Record<string, Trigger> = {
  loggedIn: { event: 'PlayerEvents.loggedIn', target: null, player: 'event.player', cancellable: false },
  loggedOut: { event: 'PlayerEvents.loggedOut', target: null, player: 'event.player', cancellable: false },
  respawned: { event: 'PlayerEvents.respawned', target: null, player: 'event.player', cancellable: false },
  died: { event: 'EntityEvents.death', target: null, fixed: 'minecraft:player', player: 'event.entity', cancellable: false },
  every: {
    event: 'PlayerEvents.tick',
    target: 'seconds',
    player: 'event.player',
    cancellable: false,
    // The server's tick count, so every player is checked at the same moment.
    prelude: {
      write: (target) => [`if (player.server.tickCount % ${ticksOf(target)} !== 0) return`],
      read: (lines) => {
        const m = lines[0]?.match(/^if \(player\.server\.tickCount % (\d+) !== 0\) return$/);
        return m ? { target: secondsOf(Number(m[1])), used: 1 } : null;
      },
    },
  },
  dimensionChanged: {
    event: 'PlayerEvents.tick',
    target: 'dimension',
    player: 'event.player',
    cancellable: false,
    // KubeJS 7 has no event for it: the player remembers the last dimension, each tick compares.
    prelude: {
      write: (target) => [
        'const dimension = String(player.level.dimension)',
        `const before = player.persistentData.getString('${DIMENSION_KEY}')`,
        'if (before === dimension) return',
        `player.persistentData.putString('${DIMENSION_KEY}', dimension)`,
        'if (!before) return',
        ...(target.trim() ? [`if (dimension !== ${quote(target.trim())}) return`] : []),
      ],
      read: (lines) => {
        const head = TRIGGERS.dimensionChanged.prelude!.write('');
        if (head.some((line, i) => lines[i] !== line)) return null;
        const m = lines[head.length]?.match(new RegExp(`^if \\(dimension !== ${STR}\\) return$`));
        return m ? { target: unescape(m[1]), used: head.length + 1 } : { target: '', used: head.length };
      },
    },
  },
  chat: { event: 'PlayerEvents.chat', target: 'text', player: 'event.player', cancellable: true, prelude: chatCheck },
  // Runs while the server builds the chat line; the message can still be changed in code.
  chatDecorated: { event: 'PlayerEvents.decorateChat', target: 'text', player: 'event.player', cancellable: false, prelude: chatCheck },
  advancement: { event: 'PlayerEvents.advancement', target: 'advancement', player: 'event.player', cancellable: false },
  inventoryChanged: { event: 'PlayerEvents.inventoryChanged', target: 'item', player: 'event.player', cancellable: false },
  blockRightClicked: { event: 'BlockEvents.rightClicked', target: 'block', player: 'event.player', cancellable: true },
  blockLeftClicked: { event: 'BlockEvents.leftClicked', target: 'block', player: 'event.player', cancellable: true },
  blockBroken: { event: 'BlockEvents.broken', target: 'block', player: 'event.player', cancellable: true },
  blockPlaced: { event: 'BlockEvents.placed', target: 'block', player: 'event.player', cancellable: true },
  itemRightClicked: { event: 'ItemEvents.rightClicked', target: 'item', player: 'event.player', cancellable: true },
  foodEaten: { event: 'ItemEvents.foodEaten', target: 'item', player: 'event.player', cancellable: true },
  crafted: { event: 'ItemEvents.crafted', target: 'item', player: 'event.player', cancellable: false },
  // canPickUp, not pickedUp: in KubeJS 7 the item of pickedUp is already empty, so its filter never matches.
  pickedUp: { event: 'ItemEvents.canPickUp', target: 'item', player: 'event.player', cancellable: true },
  mobKilled: { event: 'EntityEvents.death', target: 'entity', player: 'event.source.player', cancellable: true },
  mobHurt: { event: 'EntityEvents.beforeHurt', target: 'entity', player: 'event.source.player', cancellable: true },
  stageAdded: { event: 'PlayerEvents.stageAdded', target: 'stage', player: 'event.player', cancellable: false },
  stageRemoved: { event: 'PlayerEvents.stageRemoved', target: 'stage', player: 'event.player', cancellable: false },
  chestOpened: { event: 'PlayerEvents.chestOpened', target: null, player: 'event.player', cancellable: false },
  chestClosed: { event: 'PlayerEvents.chestClosed', target: null, player: 'event.player', cancellable: false },
  inventoryOpened: { event: 'PlayerEvents.inventoryOpened', target: null, player: 'event.player', cancellable: false },
  inventoryClosed: { event: 'PlayerEvents.inventoryClosed', target: null, player: 'event.player', cancellable: false },
  playerHurt: { event: 'EntityEvents.beforeHurt', target: null, fixed: 'minecraft:player', player: 'event.player', cancellable: true },
  itemOnMob: { event: 'ItemEvents.entityInteracted', target: 'item', player: 'event.player', cancellable: true },
  itemDropped: { event: 'ItemEvents.dropped', target: 'item', player: 'event.player', cancellable: true },
  itemBroke: { event: 'ItemEvents.destroyed', target: 'item', player: 'event.player', cancellable: false },
  smelted: { event: 'ItemEvents.smelted', target: 'item', player: 'event.player', cancellable: false },
  // Mobs trample farmland too: then `event.player` is null and the rule does not run.
  farmlandTrampled: { event: 'BlockEvents.farmlandTrampled', target: 'block', player: 'event.player', cancellable: true },
  // Any command a player types; the console has no player and is never stopped.
  commandUsed: { event: 'ServerEvents.command', target: 'command', player: 'event.parseResults.context.source.player', cancellable: true },
  // KubeJS 6 takes no dimension filter on explosions: the world is checked in the first line.
  explosionBefore: { event: 'LevelEvents.beforeExplosion', target: 'dimension', player: '', server: 'event.level.server', cancellable: true, prelude: dimensionCheck() },
  explosionAfter: { event: 'LevelEvents.afterExplosion', target: 'dimension', player: '', server: 'event.level.server', cancellable: false, prelude: dimensionCheck() },
  serverLoaded: { event: 'ServerEvents.loaded', target: null, player: '', server: 'event.server', cancellable: false },
  // Own commands: /name [text]. The rule is a function the command calls; {input} is the text.
  command: { event: 'ServerEvents.commandRegistry', target: 'command', player: 'ctx.source.player', cancellable: false, register: 2 },
  publicCommand: { event: 'ServerEvents.commandRegistry', target: 'command', player: 'ctx.source.player', cancellable: false, register: 0 },
  // `/kubejs custom_command <id>`, which anyone may type and command blocks can run.
  customCommand: {
    event: 'ServerEvents.customCommand',
    target: 'command',
    player: 'event.entity',
    cancellable: false,
    filtered: true,
    prelude: {
      write: () => ['if (!player.isPlayer()) return'],
      read: (lines) => (lines[0] === 'if (!player.isPlayer()) return' ? { target: '', used: 1 } : null),
    },
  },
  serverUnloaded: { event: 'ServerEvents.unloaded', target: null, player: '', server: 'event.server', cancellable: false },
  serverTick: {
    event: 'ServerEvents.tick',
    target: 'seconds',
    player: '',
    server: 'event.server',
    cancellable: false,
    prelude: {
      write: (target) => [`if (server.tickCount % ${ticksOf(target)} !== 0) return`],
      read: (lines) => {
        const m = lines[0]?.match(/^if \(server\.tickCount % (\d+) !== 0\) return$/);
        return m ? { target: secondsOf(Number(m[1])), used: 1 } : null;
      },
    },
  },
  levelTick: { event: 'LevelEvents.tick', target: 'dimension', player: '', server: 'event.level.server', cancellable: false, prelude: levelSecond() },
  levelLoaded: { event: 'LevelEvents.loaded', target: 'dimension', player: '', server: 'event.level.server', cancellable: false, prelude: dimensionCheck() },
  levelUnloaded: { event: 'LevelEvents.unloaded', target: 'dimension', player: '', server: 'event.level.server', cancellable: false, prelude: dimensionCheck() },
  // A block of the type "detector" made with this detector id gets redstone power, loses it or either.
  detectorPowered: { event: 'BlockEvents.detectorPowered', target: 'detector', player: '', server: 'event.level.server', cancellable: false },
  detectorUnpowered: { event: 'BlockEvents.detectorUnpowered', target: 'detector', player: '', server: 'event.level.server', cancellable: false },
  detectorChanged: { event: 'BlockEvents.detectorChanged', target: 'detector', player: '', server: 'event.level.server', cancellable: false },
  // The first click of a press, also into the air (the client tells the server).
  itemFirstRightClicked: { event: 'ItemEvents.firstRightClicked', target: 'item', player: 'event.player', cancellable: false },
  itemFirstLeftClicked: { event: 'ItemEvents.firstLeftClicked', target: 'item', player: 'event.player', cancellable: false },
  // After the item is in the inventory; "can pick up" (pickedUp above) can still stop it.
  pickedUpAfter: { event: 'ItemEvents.pickedUp', target: 'item', player: 'event.player', cancellable: false },
  // Data a client script sent with `Client.player.sendData(channel, data)`.
  dataReceived: { event: 'NetworkEvents.dataReceived', target: 'channel', player: 'event.player', cancellable: false },
};
export type TriggerId = keyof typeof TRIGGERS;

/** Whether the game has the trigger's event (stage events need GameStages on Forge). */
export const triggerAvailable = (id: TriggerId): boolean => hasEvent(TRIGGERS[id].event);

/** Whether a trigger is about a block, so actions can change that block. */
export const isBlockTrigger = (id: TriggerId) => TRIGGERS[id].target === 'block';

export type CounterOp = 'atLeast' | 'exactly' | 'below';
export const COUNTER_OPS: CounterOp[] = ['atLeast', 'exactly', 'below'];

export type Condition =
  | { kind: 'held'; value: string }
  | { kind: 'dimension'; value: string }
  | { kind: 'hasStage'; value: string }
  | { kind: 'lacksStage'; value: string }
  | { kind: 'chance'; value: number }
  | { kind: 'creative' }
  | { kind: 'survival' }
  | { kind: 'counter'; name: string; op: CounterOp; value: number };
export const CONDITION_KINDS = ['held', 'dimension', 'hasStage', 'lacksStage', 'chance', 'creative', 'survival', 'counter'] as const;

export type BlockSpot = 'clicked' | 'feet' | 'below';

/** Where a screen overlay sits: KubeJS's alignX and alignY in one. */
export const HUD_ALIGNS = ['top_left', 'top_center', 'top_right', 'center_left', 'center', 'center_right', 'bottom_left', 'bottom_center', 'bottom_right'] as const;
export type HudAlign = (typeof HUD_ALIGNS)[number];
const alignParts = (align: HudAlign): [string, string] => (align === 'center' ? ['center', 'center'] : [align.split('_')[1], align.split('_')[0]]);
const alignOf = (x: unknown, y: unknown): HudAlign | null => {
  const id = x === 'center' && y === 'center' ? 'center' : `${y}_${x}`;
  return (HUD_ALIGNS as readonly string[]).includes(id) ? (id as HudAlign) : null;
};

export type Action =
  | { kind: 'give'; item: string; count: number }
  | { kind: 'takeItem'; item: string; count: number }
  | { kind: 'message'; text: string }
  | { kind: 'broadcast'; text: string }
  | { kind: 'actionbar'; text: string }
  | { kind: 'title'; text: string }
  | { kind: 'sound'; id: string }
  | { kind: 'particles'; id: string; count: number }
  | { kind: 'effect'; id: string; seconds: number; level: number }
  | { kind: 'damage'; amount: number }
  | { kind: 'heal'; amount: number }
  | { kind: 'xp'; amount: number; levels: boolean }
  | { kind: 'teleport'; x: number; y: number; z: number }
  | { kind: 'summon'; id: string }
  | { kind: 'setBlock'; id: string; where: BlockSpot }
  | { kind: 'command'; command: string }
  | { kind: 'addStage'; stage: string }
  | { kind: 'removeStage'; stage: string }
  | { kind: 'counterAdd'; name: string; amount: number }
  | { kind: 'counterSet'; name: string; value: number }
  | { kind: 'checkCounter'; name: string; op: CounterOp; value: number }
  | { kind: 'hudText'; id: string; text: string; x: number; y: number; align: HudAlign; color: string; scale: number }
  | { kind: 'hudItem'; id: string; item: string; x: number; y: number; align: HudAlign }
  | { kind: 'hudRect'; id: string; x: number; y: number; w: number; h: number; align: HudAlign; color: string }
  | { kind: 'hudRemove'; id: string }
  | { kind: 'wait'; seconds: number }
  | { kind: 'cancel' };
export const ACTION_KINDS = [
  'give',
  'takeItem',
  'message',
  'broadcast',
  'actionbar',
  'title',
  'sound',
  'particles',
  'effect',
  'damage',
  'heal',
  'xp',
  'teleport',
  'summon',
  'setBlock',
  'command',
  'addStage',
  'removeStage',
  'counterAdd',
  'counterSet',
  'checkCounter',
  'hudText',
  'hudItem',
  'hudRect',
  'hudRemove',
  'wait',
  'cancel',
] as const;

export interface RuleCall {
  trigger: TriggerId;
  target: string;
  conditions: Condition[];
  actions: Action[];
  extra: string[];
}

export function newCondition(kind: Condition['kind']): Condition {
  if (kind === 'chance') return { kind, value: 0.5 };
  if (kind === 'creative' || kind === 'survival') return { kind };
  if (kind === 'counter') return { kind, name: '', op: 'atLeast', value: 10 };
  return { kind, value: '' };
}

export function newAction(kind: Action['kind']): Action {
  switch (kind) {
    case 'give':
    case 'takeItem':
      return { kind, item: '', count: 1 };
    case 'message':
    case 'broadcast':
    case 'actionbar':
    case 'title':
      return { kind, text: '' };
    case 'sound':
    case 'summon':
      return { kind, id: '' };
    case 'particles':
      return { kind, id: 'minecraft:happy_villager', count: 10 };
    case 'effect':
      return { kind, id: '', seconds: 10, level: 1 };
    case 'damage':
    case 'heal':
      return { kind, amount: 4 };
    case 'xp':
      return { kind, amount: 1, levels: true };
    case 'teleport':
      return { kind, x: 0, y: 64, z: 0 };
    case 'setBlock':
      return { kind, id: '', where: 'clicked' };
    case 'command':
      return { kind, command: '' };
    case 'addStage':
    case 'removeStage':
      return { kind, stage: '' };
    case 'counterAdd':
      return { kind, name: '', amount: 1 };
    case 'counterSet':
      return { kind, name: '', value: 0 };
    case 'checkCounter':
      return { kind, name: '', op: 'exactly', value: 10 };
    case 'hudText':
      return { kind, id: 'hud_text', text: '', x: 4, y: 4, align: 'top_left', color: '#ffffff', scale: 1 };
    case 'hudItem':
      return { kind, id: 'hud_item', item: '', x: 4, y: 4, align: 'top_left' };
    case 'hudRect':
      return { kind, id: 'hud_box', x: 4, y: 4, w: 60, h: 10, align: 'top_left', color: '#80000000' };
    case 'hudRemove':
      return { kind, id: '' };
    case 'wait':
      return { kind, seconds: 3 };
    case 'cancel':
      return { kind };
  }
}

/** A name painted objects go by: plain letters, so the same name replaces or removes it. */
const hudId = (id: string) => id.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');

/** The painter object an overlay action draws, in the order the form writes its keys. */
function hudObject(a: Extract<Action, { kind: 'hudText' | 'hudItem' | 'hudRect' }>): Record<string, unknown> {
  const [alignX, alignY] = alignParts(a.align);
  const at = { x: num(a.x), y: num(a.y) };
  switch (a.kind) {
    case 'hudText':
      return { type: 'text', text: a.text, ...at, alignX, alignY, color: a.color.trim() || '#ffffff', scale: num(a.scale) || 1, shadow: true, draw: 'ingame' };
    case 'hudItem':
      return { type: 'item', item: a.item.trim(), ...at, alignX, alignY, draw: 'ingame' };
    case 'hudRect':
      return { type: 'rectangle', ...at, w: num(a.w), h: num(a.h), alignX, alignY, color: a.color.trim() || '#80000000', draw: 'ingame' };
  }
}

/** A `player.paint({...})` line back as an overlay action, if it is one the form writes. */
function readHud(json: string): Action | null {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const keys = Object.keys(data);
  if (keys.length !== 1) return null;
  const id = keys[0];
  const o = (data as Record<string, Record<string, unknown>>)[id];
  if (!o || typeof o !== 'object') return null;
  if (Object.keys(o).length === 1 && o.remove === true) return { kind: 'hudRemove', id: id === '*' ? '' : id };
  const align = alignOf(o.alignX, o.alignY);
  if (!align || typeof o.x !== 'number' || typeof o.y !== 'number') return null;
  let action: Extract<Action, { kind: 'hudText' | 'hudItem' | 'hudRect' }> | null = null;
  if (o.type === 'text' && typeof o.text === 'string' && typeof o.color === 'string' && typeof o.scale === 'number')
    action = { kind: 'hudText', id, text: o.text, x: o.x, y: o.y, align, color: o.color, scale: o.scale };
  else if (o.type === 'item' && typeof o.item === 'string') action = { kind: 'hudItem', id, item: o.item, x: o.x, y: o.y, align };
  else if (o.type === 'rectangle' && typeof o.w === 'number' && typeof o.h === 'number' && typeof o.color === 'string')
    action = { kind: 'hudRect', id, x: o.x, y: o.y, w: o.w, h: o.h, align, color: o.color };
  // Only what the form writes, key for key: anything else stays as written.
  return action && JSON.stringify(hudObject(action)) === JSON.stringify(o) ? action : null;
}

export function newRule(trigger: TriggerId = 'blockRightClicked'): RuleCall {
  return { trigger, target: TRIGGERS[trigger].target === 'seconds' ? '10' : '', conditions: [], actions: [newAction(TRIGGERS[trigger].server ? 'broadcast' : 'message')], extra: [] };
}

/** What a rule without a player can do and check. */
export const SERVER_ACTIONS: Action['kind'][] = ['broadcast', 'command', 'wait', 'cancel'];
export const SERVER_CONDITIONS: Condition['kind'][] = ['chance'];
export const isServerTrigger = (id: TriggerId) => !!TRIGGERS[id].server;

/** The helper runs a command as the player, at their position, with the server's rights. */
export const FILL = String.raw`const fill = text => text.replace(/\{input\}/g, event.input)`;
/** The same in an own command, where the typed text comes in as `input`. */
export const FILL_INPUT = String.raw`const fill = text => text.replace(/\{input\}/g, input)`;
export const RUN = `const run = command => player.server.runCommandSilent('execute as ' + player.username + ' at @s run ' + command)`;
/** The same helper in a rule without a player: the command runs as the server. */
export const RUN_SERVER = `const run = command => server.runCommandSilent(command)`;
export const RUN_KINDS = ['title', 'sound', 'particles', 'effect', 'damage', 'xp', 'teleport', 'summon', 'command', 'takeItem', 'broadcast'];
/** The run helper a trigger needs. */
export const runHelper = (trigger: Trigger) => (trigger.server ? RUN_SERVER : RUN);
/** Who schedules a wait: the player's server, or the server itself. */
const waitOwner = (trigger: Trigger) => (trigger.server ? 'server' : 'player.server');
export const needsRun = (a: Action) => RUN_KINDS.includes(a.kind) || a.kind === 'setBlock';
/** The start of a setblock command at the block of the event. */
const CLICKED = `'setblock ' + event.block.x + ' ' + event.block.y + ' ' + event.block.z`;

const counter = (name: string) => `player.persistentData.getInt(${quote(name.trim())})`;
/** The check as an early return: `if (counter < 10) return` keeps going only at 10 or more. */
function counterCheck(name: string, op: CounterOp, value: number): string | null {
  if (!name.trim()) return null;
  const stop = op === 'atLeast' ? '<' : op === 'exactly' ? '!==' : '>=';
  return `if (${counter(name)} ${stop} ${Math.round(value)}) return`;
}

export function conditionLine(c: Condition): string | null {
  switch (c.kind) {
    case 'held':
      return c.value.trim() ? `if (!Ingredient.of(${quote(c.value.trim())}).test(player.mainHandItem)) return` : null;
    case 'dimension':
      return c.value.trim() ? `if (String(player.level.dimension) !== ${quote(c.value.trim())}) return` : null;
    case 'hasStage':
      return c.value.trim() ? `if (!player.stages.has(${quote(c.value.trim())})) return` : null;
    case 'lacksStage':
      return c.value.trim() ? `if (player.stages.has(${quote(c.value.trim())})) return` : null;
    case 'chance':
      return `if (Math.random() >= ${Math.max(0, Math.min(1, c.value))}) return`;
    case 'creative':
      return 'if (!player.isCreative()) return';
    case 'survival':
      return 'if (player.isCreative() || player.isSpectator()) return';
    case 'counter':
      return counterCheck(c.name, c.op, c.value);
  }
}

/** A quoted text; with {input} in it, filled with what was typed after the command. */
const text = (value: string) => (value.includes('{input}') ? `fill(${quote(value)})` : quote(value));
const num = (n: number) => (Number.isFinite(n) ? n : 0);

export function actionLine(a: Action, trigger: Trigger): string | null {
  if (trigger.server && !SERVER_ACTIONS.includes(a.kind)) return null;
  switch (a.kind) {
    case 'broadcast':
      return a.text ? `run(${quote(`tellraw @a ${JSON.stringify({ text: a.text })}`)})` : null;
    case 'give':
      return a.item.trim() ? `player.give(${quote(`${a.count > 1 ? `${a.count}x ` : ''}${a.item.trim()}`)})` : null;
    case 'takeItem':
      return a.item.trim() ? `run(${quote(`clear @s ${a.item.trim()} ${Math.max(1, Math.round(num(a.count)))}`)})` : null;
    case 'message':
      return a.text ? `player.tell(${text(a.text)})` : null;
    case 'actionbar':
      return a.text ? `player.setStatusMessage(${text(a.text)})` : null;
    case 'title':
      return a.text ? `run(${text(`title @s title ${JSON.stringify(a.text)}`)})` : null;
    case 'sound':
      return a.id.trim() ? `run(${quote(`playsound ${a.id.trim()} master @s`)})` : null;
    case 'particles':
      return a.id.trim() ? `run(${quote(`particle ${a.id.trim()} ~ ~1 ~ 0.5 0.5 0.5 0.05 ${Math.max(1, Math.round(num(a.count)))}`)})` : null;
    case 'effect':
      return a.id.trim() ? `run(${quote(`effect give @s ${a.id.trim()} ${a.seconds} ${Math.max(0, a.level - 1)}`)})` : null;
    case 'damage':
      return num(a.amount) > 0 ? `run(${quote(`damage @s ${num(a.amount)}`)})` : null;
    case 'heal':
      return num(a.amount) > 0 ? `player.heal(${num(a.amount)})` : null;
    case 'xp':
      return num(a.amount) !== 0 ? `run(${quote(`xp add @s ${Math.round(num(a.amount))} ${a.levels ? 'levels' : 'points'}`)})` : null;
    case 'teleport':
      return `run(${quote(`tp @s ${a.x} ${a.y} ${a.z}`)})`;
    case 'summon':
      return a.id.trim() ? `run(${quote(`summon ${a.id.trim()} ~ ~ ~`)})` : null;
    case 'setBlock':
      if (!a.id.trim()) return null;
      // A command at the block's position: it takes any block with states, e.g. oak_log[axis=x].
      if (a.where === 'clicked') return trigger.target === 'block' ? `run(${CLICKED} + ${quote(` ${a.id.trim()}`)})` : null;
      return `run(${quote(`setblock ~ ~${a.where === 'below' ? '-1' : ''} ~ ${a.id.trim()}`)})`;
    case 'command':
      return a.command.trim() ? `run(${text(a.command.trim().replace(/^\//, ''))})` : null;
    case 'addStage':
      return a.stage.trim() ? `player.stages.add(${quote(a.stage.trim())})` : null;
    case 'removeStage':
      return a.stage.trim() ? `player.stages.remove(${quote(a.stage.trim())})` : null;
    case 'counterAdd':
      return a.name.trim() ? `player.persistentData.putInt(${quote(a.name.trim())}, ${counter(a.name)} + ${Math.round(num(a.amount))})` : null;
    case 'counterSet':
      return a.name.trim() ? `player.persistentData.putInt(${quote(a.name.trim())}, ${Math.round(num(a.value))})` : null;
    case 'checkCounter':
      return counterCheck(a.name, a.op, a.value);
    case 'hudText':
      return a.text && hudId(a.id) ? `player.paint(${JSON.stringify({ [hudId(a.id)]: hudObject(a) })})` : null;
    case 'hudItem':
      return a.item.trim() && hudId(a.id) ? `player.paint(${JSON.stringify({ [hudId(a.id)]: hudObject(a) })})` : null;
    case 'hudRect':
      return hudId(a.id) && num(a.w) > 0 && num(a.h) > 0 ? `player.paint(${JSON.stringify({ [hudId(a.id)]: hudObject(a) })})` : null;
    case 'hudRemove':
      // No name: everything painted on this player's screen.
      return `player.paint(${JSON.stringify({ [hudId(a.id) || '*']: { remove: true } })})`;
    case 'wait':
    case 'cancel':
      return trigger.cancellable && a.kind === 'cancel' ? 'event.cancel()' : null;
  }
}

/**
 * The actions as lines. A wait puts everything after it into `scheduleInTicks`, indented, so
 * "wait 3 seconds, then …" reads in the order it happens.
 */
function actionLines(actions: Action[], trigger: Trigger): { lines: string[]; count: number } {
  const lines: string[] = [];
  let count = 0;
  for (let i = 0; i < actions.length; i++) {
    const a = actions[i];
    if (a.kind === 'wait') {
      const rest = actionLines(actions.slice(i + 1), trigger);
      if (rest.lines.length) {
        lines.push(`${waitOwner(trigger)}.scheduleInTicks(${ticksOf(a.seconds)}, () => {`, ...rest.lines.map((l) => `  ${l}`), '})');
        count += rest.count;
      }
      break;
    }
    const line = actionLine(a, trigger);
    if (line !== null) {
      lines.push(line);
      // A counter check alone does nothing; it only counts with something after it.
      if (a.kind !== 'checkCounter') count++;
    }
  }
  return { lines, count };
}

/** The event line a rule starts with, e.g. `BlockEvents.broken('minecraft:stone', event => {`. */
export function ruleHead(id: TriggerId, target: string): string {
  const trigger = TRIGGERS[id];
  // The event as the target game names it (`EntityEvents.hurt` on KubeJS 6).
  const event = eventName(trigger.event) ?? trigger.event;
  const filter = trigger.fixed ?? (trigger.target && (!trigger.prelude || trigger.filtered) && target.trim() ? target.trim() : '');
  return filter ? `${event}(${quote(filter)}, event => {` : `${event}(event => {`;
}

/** The lines every rule starts with: the player, and the checks that turn a target into code. */
export const ruleStart = (id: TriggerId, target: string): string[] => [
  ...(TRIGGERS[id].server ? [`const server = ${TRIGGERS[id].server}`] : [`const player = ${TRIGGERS[id].player}`, 'if (!player) return']),
  ...(TRIGGERS[id].prelude?.write(target) ?? []),
];

/**
 * A condition as a true/false expression (the block view's conditions), the opposite of the
 * early return the form writes.
 */
export function conditionExpr(c: Condition): string {
  const v = 'value' in c && typeof c.value === 'string' ? quote(c.value.trim()) : '';
  switch (c.kind) {
    case 'held':
      return `Ingredient.of(${v}).test(player.mainHandItem)`;
    case 'dimension':
      return `String(player.level.dimension) === ${v}`;
    case 'hasStage':
      return `player.stages.has(${v})`;
    case 'lacksStage':
      return `!player.stages.has(${v})`;
    case 'chance':
      return `Math.random() < ${Math.max(0, Math.min(1, c.value))}`;
    case 'creative':
      return 'player.isCreative()';
    case 'survival':
      return '!(player.isCreative() || player.isSpectator())';
    case 'counter':
      return `${counter(c.name || '_')} ${c.op === 'atLeast' ? '>=' : c.op === 'exactly' ? '===' : '<'} ${Math.round(c.value)}`;
  }
}

/** The condition an expression stands for, if it is one `conditionExpr` writes. */
export function readConditionExpr(text: string): Condition | null {
  let m: RegExpMatchArray | null;
  const t = text.trim();
  if ((m = t.match(new RegExp(`^Ingredient\\.of\\(${STR}\\)\\.test\\(player\\.mainHandItem\\)$`)))) return { kind: 'held', value: unescape(m[1]) };
  if ((m = t.match(new RegExp(`^String\\(player\\.level\\.dimension\\) === ${STR}$`)))) return { kind: 'dimension', value: unescape(m[1]) };
  if ((m = t.match(new RegExp(`^player\\.stages\\.has\\(${STR}\\)$`)))) return { kind: 'hasStage', value: unescape(m[1]) };
  if ((m = t.match(new RegExp(`^!player\\.stages\\.has\\(${STR}\\)$`)))) return { kind: 'lacksStage', value: unescape(m[1]) };
  if ((m = t.match(/^Math\.random\(\) < ([\d.]+)$/))) return { kind: 'chance', value: Number(m[1]) };
  if (t === 'player.isCreative()') return { kind: 'creative' };
  if (t === '!(player.isCreative() || player.isSpectator())') return { kind: 'survival' };
  if ((m = t.match(new RegExp(`^player\\.persistentData\\.getInt\\(${STR}\\) (>=|===|<) (-?\\d+)$`)))) {
    const op: CounterOp = m[2] === '>=' ? 'atLeast' : m[2] === '===' ? 'exactly' : 'below';
    return { kind: 'counter', name: unescape(m[1]), op, value: Number(m[3]) };
  }
  return null;
}

export function writeRule(rule: RuleCall): { code: string; missing: boolean } {
  const trigger = TRIGGERS[rule.trigger];
  const actions = actionLines(rule.actions, trigger);
  const lines = [
    ...ruleStart(rule.trigger, rule.target),
    // Without a player only checks that need none (chance) make sense.
    ...rule.conditions
      .filter((c) => !trigger.server || SERVER_CONDITIONS.includes(c.kind))
      .map(conditionLine)
      .filter((l): l is string => l !== null),
  ];
  if (rule.actions.some((a) => needsRun(a) && actionLine(a, trigger) !== null)) lines.push(runHelper(trigger));
  if (actions.lines.some((l) => l.includes('fill('))) lines.push(trigger.register !== undefined ? FILL_INPUT : FILL);
  lines.push(...actions.lines, ...rule.extra);
  const head = ruleHead(rule.trigger, rule.target);
  if (trigger.register !== undefined) return { code: registered(rule.target, trigger.register, lines), missing: actions.count === 0 || !rule.target.trim() };
  // A command filter needs its name; a timer needs a time.
  const unnamed =
    ((trigger.target === 'command' || trigger.target === 'detector' || trigger.target === 'channel') && !rule.target.trim()) ||
    (trigger.target === 'seconds' && !(Number(rule.target.replace(',', '.')) > 0));
  return { code: `${head}\n${lines.map((l) => `  ${l}`).join('\n')}\n})`, missing: actions.count === 0 || unnamed };
}

/** The own command around the rule's lines: once without text, once with the rest of the line. */
const REGISTER_HEAD = ['const { commands: Commands, arguments: Arguments } = event', 'const rule = (ctx, input) => {'];
const registerTail = (name: string, level: number) => [
  `event.register(Commands.literal(${quote(name.trim())})`,
  `  .requires(source => source.hasPermission(${level}))`,
  "  .executes(ctx => { rule(ctx, ''); return 1 })",
  "  .then(Commands.argument('input', Arguments.GREEDY_STRING.create(event)).executes(ctx => { rule(ctx, Arguments.GREEDY_STRING.getResult(ctx, 'input')); return 1 })))",
];
function registered(name: string, level: number, lines: string[]): string {
  return [
    'ServerEvents.commandRegistry(event => {',
    `  ${REGISTER_HEAD[0]}`,
    `  ${REGISTER_HEAD[1]}`,
    ...lines.map((l) => `    ${l}`),
    '  }',
    ...registerTail(name, level).map((l) => `  ${l}`),
    '})',
  ].join('\n');
}

/** An own command the form wrote: name, level and the rule function's statements; null otherwise. */
function readRegistered(source: string, callback: AnyNode): { name: string; level: number; nodes: AnyNode[] } | null {
  if (callback.type !== 'ArrowFunctionExpression' && callback.type !== 'FunctionExpression') return null;
  if (callback.body.type !== 'BlockStatement') return null;
  const s = callback.body.body as AnyNode[];
  if (s.length !== 3 || lineOf(source, s[0]) !== REGISTER_HEAD[0]) return null;
  const decl = s[1];
  if (decl.type !== 'VariableDeclaration' || decl.declarations.length !== 1) return null;
  const fn = decl.declarations[0].init as AnyNode | null;
  if (!fn || fn.type !== 'ArrowFunctionExpression' || fn.body.type !== 'BlockStatement') return null;
  const tail = lineOf(source, s[2]).replace(/\s+/g, ' ');
  const m = tail.match(new RegExp(`^event\\.register\\(Commands\\.literal\\(${STR}\\)`));
  const level = tail.match(/\.requires\(source => source\.hasPermission\((\d)\)\)/);
  if (!m || !level) return null;
  const name = unescape(m[1]);
  if (tail !== registerTail(name, Number(level[1])).join('\n').replace(/\s+/g, ' ')) return null;
  return { name, level: Number(level[1]), nodes: fn.body.body as AnyNode[] };
}

// ------------------------------------------------------------ reading

/** The rule event around `offset`; null if the cursor is in none or it holds no `const player`. */
export function ruleAt(source: string, offset: number): { start: number; end: number; call: RuleCall } | null {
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
    const args = c.arguments as AnyNode[];
    const callback = args[args.length - 1];
    if (!callback || (callback.type !== 'ArrowFunctionExpression' && callback.type !== 'FunctionExpression') || callback.body.type !== 'BlockStatement') return null;
    if (callback.params[0]?.type !== 'Identifier' || callback.params[0].name !== 'event') return null;
    const nodes = callback.body.body as AnyNode[];
    const body = nodes.map((s) => lineOf(source, s));
    const filter = args.length === 2 && args[0].type === 'Literal' && typeof args[0].value === 'string' ? args[0].value : '';
    if (name === 'ServerEvents.commandRegistry') {
      const own = readRegistered(source, callback);
      if (!own) return null;
      const trigger: TriggerId = own.level >= 2 ? 'command' : 'publicCommand';
      const lines = own.nodes.map((s) => lineOf(source, s));
      if (lines[0] !== `const player = ${TRIGGERS[trigger].player}`) return null;
      const call: RuleCall = { trigger, target: own.name, conditions: [], actions: [], extra: [] };
      readStatements(source, own.nodes.slice(1), call, false);
      return { start: statement.start, end: statement.end, call };
    }
    // Several triggers share an event (deaths, ticks): the player line, the fixed filter and the
    // prelude tell them apart. Triggers with a prelude are tried first, as they are the stricter.
    const candidates = (Object.keys(TRIGGERS) as TriggerId[])
      .filter((id) => TRIGGERS[id].event === canonicalEvent(name))
      .sort((a, b) => Number(!TRIGGERS[a].prelude) - Number(!TRIGGERS[b].prelude));
    for (const trigger of candidates) {
      const tr = TRIGGERS[trigger];
      // Only rules this form wrote: they start by naming the player.
      if (body[0] !== (tr.server ? `const server = ${tr.server}` : `const player = ${tr.player}`)) continue;
      if (tr.fixed !== undefined && filter !== tr.fixed) continue;
      if (tr.fixed === undefined && filter && (!tr.target || (tr.prelude && !tr.filtered))) continue;
      let from = 1;
      if (body[from] === 'if (!player) return') from++;
      let target = tr.fixed !== undefined ? '' : filter;
      if (tr.prelude) {
        const read = tr.prelude.read(body.slice(from));
        if (!read) continue;
        if (!tr.filtered) target = read.target;
        from += read.used;
      }
      const call: RuleCall = { trigger, target, conditions: [], actions: [], extra: [] };
      readStatements(source, nodes.slice(from), call, false);
      return { start: statement.start, end: statement.end, call };
    }
    return null;
  }
  return null;
}

const lineOf = (source: string, node: AnyNode) => source.slice(node.start, node.end).replace(/;$/, '').trim();

/** The body of `player.server.scheduleInTicks(N, () => { … })`, with N, or null. */
function waitOf(node: AnyNode): { ticks: number; body: AnyNode[] } | null {
  if (node.type !== 'ExpressionStatement' || node.expression.type !== 'CallExpression') return null;
  const call = node.expression;
  const callee = call.callee;
  if (callee.type !== 'MemberExpression' || (callee.property as { name?: string }).name !== 'scheduleInTicks') return null;
  const [ticks, fn] = call.arguments as AnyNode[];
  if (ticks?.type !== 'Literal' || typeof ticks.value !== 'number') return null;
  if (!fn || (fn.type !== 'ArrowFunctionExpression' && fn.type !== 'FunctionExpression') || fn.body.type !== 'BlockStatement') return null;
  return { ticks: ticks.value, body: fn.body.body as AnyNode[] };
}

function readStatements(source: string, nodes: AnyNode[], call: RuleCall, inActions: boolean) {
  for (const node of nodes) {
    const wait = waitOf(node);
    if (wait) {
      call.actions.push({ kind: 'wait', seconds: Number(secondsOf(wait.ticks)) });
      readStatements(source, wait.body, call, true);
      continue;
    }
    const line = lineOf(source, node);
    if (line === 'if (!player) return' || line === RUN || line === RUN_SERVER || line === FILL || line === FILL_INPUT) continue;
    const cond = readCondition(line);
    if (cond) {
      // A counter check after an action is a step in the actions: "go on only if …".
      if (cond.kind === 'counter' && (inActions || call.actions.length)) call.actions.push({ kind: 'checkCounter', name: cond.name, op: cond.op, value: cond.value });
      else call.conditions.push(cond);
      continue;
    }
    const action = readAction(line);
    if (action) {
      call.actions.push(action);
      inActions = true;
    } else call.extra.push(line);
  }
}

export function readCondition(line: string): Condition | null {
  let m: RegExpMatchArray | null;
  if ((m = line.match(new RegExp(`^if \\(!Ingredient\\.of\\(${STR}\\)\\.test\\(player\\.mainHandItem\\)\\) return$`)))) return { kind: 'held', value: unescape(m[1]) };
  if ((m = line.match(new RegExp(`^if \\(String\\(player\\.level\\.dimension\\) !== ${STR}\\) return$`)))) return { kind: 'dimension', value: unescape(m[1]) };
  if ((m = line.match(new RegExp(`^if \\(!player\\.stages\\.has\\(${STR}\\)\\) return$`)))) return { kind: 'hasStage', value: unescape(m[1]) };
  if ((m = line.match(new RegExp(`^if \\(player\\.stages\\.has\\(${STR}\\)\\) return$`)))) return { kind: 'lacksStage', value: unescape(m[1]) };
  if ((m = line.match(/^if \(Math\.random\(\) >= ([\d.]+)\) return$/))) return { kind: 'chance', value: Number(m[1]) };
  if (line === 'if (!player.isCreative()) return') return { kind: 'creative' };
  if (line === 'if (player.isCreative() || player.isSpectator()) return') return { kind: 'survival' };
  if ((m = line.match(new RegExp(`^if \\(player\\.persistentData\\.getInt\\(${STR}\\) (<|!==|>=) (-?\\d+)\\) return$`)))) {
    const op: CounterOp = m[2] === '<' ? 'atLeast' : m[2] === '!==' ? 'exactly' : 'below';
    return { kind: 'counter', name: unescape(m[1]), op, value: Number(m[3]) };
  }
  return null;
}

export function readAction(raw: string): Action | null {
  // fill('…') only marks texts with {input}; the text itself is what the form shows.
  const line = raw.replace(/fill\(('(?:[^'\\]|\\.)*')\)/g, '$1');
  let m: RegExpMatchArray | null;
  if ((m = line.match(new RegExp(`^player\\.give\\(${STR}\\)$`)))) {
    const text = unescape(m[1]);
    const n = text.match(/^(\d+)x\s+(.+)$/);
    return { kind: 'give', item: n ? n[2] : text, count: n ? Number(n[1]) : 1 };
  }
  if ((m = line.match(new RegExp(`^player\\.tell\\(${STR}\\)$`)))) return { kind: 'message', text: unescape(m[1]) };
  if ((m = line.match(new RegExp(`^player\\.setStatusMessage\\(${STR}\\)$`)))) return { kind: 'actionbar', text: unescape(m[1]) };
  if ((m = line.match(new RegExp(`^player\\.stages\\.(add|remove)\\(${STR}\\)$`)))) return { kind: m[1] === 'add' ? 'addStage' : 'removeStage', stage: unescape(m[2]) };
  if ((m = line.match(/^player\.heal\((-?[\d.]+)\)$/))) return { kind: 'heal', amount: Number(m[1]) };
  const clicked = `run(${CLICKED} + '`;
  if (line.startsWith(clicked) && line.endsWith(`')`)) return { kind: 'setBlock', id: unescape(line.slice(clicked.length, -2)).trim(), where: 'clicked' };
  if ((m = line.match(new RegExp(`^player\\.persistentData\\.putInt\\(${STR}, player\\.persistentData\\.getInt\\(${STR}\\) \\+ (-?\\d+)\\)$`))) && m[1] === m[2])
    return { kind: 'counterAdd', name: unescape(m[1]), amount: Number(m[3]) };
  if ((m = line.match(new RegExp(`^player\\.persistentData\\.putInt\\(${STR}, (-?\\d+)\\)$`)))) return { kind: 'counterSet', name: unescape(m[1]), value: Number(m[2]) };
  if (line === 'event.cancel()') return { kind: 'cancel' };
  if ((m = raw.match(/^player\.paint\((\{.*\})\)$/))) return readHud(m[1]);
  if ((m = line.match(new RegExp(`^run\\(${STR}\\)$`)))) {
    const cmd = unescape(m[1]);
    let c: RegExpMatchArray | null;
    if ((c = cmd.match(/^tellraw @a (\{.*\})$/))) {
      try {
        const json = JSON.parse(c[1]);
        if (Object.keys(json).length === 1 && typeof json.text === 'string') return { kind: 'broadcast', text: json.text };
      } catch {
        // Not plain text: stays a command.
      }
      return { kind: 'command', command: cmd };
    }
    if ((c = cmd.match(/^title @s title (".*")$/))) {
      try {
        return { kind: 'title', text: JSON.parse(c[1]) };
      } catch {
        return { kind: 'command', command: cmd };
      }
    }
    if ((c = cmd.match(/^playsound (\S+) master @s$/))) return { kind: 'sound', id: c[1] };
    if ((c = cmd.match(/^particle (\S+) ~ ~1 ~ 0\.5 0\.5 0\.5 0\.05 (\d+)$/))) return { kind: 'particles', id: c[1], count: Number(c[2]) };
    if ((c = cmd.match(/^effect give @s (\S+) (\d+) (\d+)$/))) return { kind: 'effect', id: c[1], seconds: Number(c[2]), level: Number(c[3]) + 1 };
    if ((c = cmd.match(/^damage @s ([\d.]+)$/))) return { kind: 'damage', amount: Number(c[1]) };
    if ((c = cmd.match(/^xp add @s (-?\d+) (levels|points)$/))) return { kind: 'xp', amount: Number(c[1]), levels: c[2] === 'levels' };
    if ((c = cmd.match(/^clear @s (\S+) (\d+)$/))) return { kind: 'takeItem', item: c[1], count: Number(c[2]) };
    if ((c = cmd.match(/^tp @s (-?[\d.]+) (-?[\d.]+) (-?[\d.]+)$/))) return { kind: 'teleport', x: Number(c[1]), y: Number(c[2]), z: Number(c[3]) };
    if ((c = cmd.match(/^summon (\S+) ~ ~ ~$/))) return { kind: 'summon', id: c[1] };
    if ((c = cmd.match(/^setblock ~ ~(-1)? ~ (\S+)$/))) return { kind: 'setBlock', id: c[2], where: c[1] ? 'below' : 'feet' };
    return { kind: 'command', command: cmd };
  }
  return null;
}
