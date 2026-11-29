// "When … then …" rules for people who do not write code: a trigger (an event), conditions on the
// player, and actions. Written as plain KubeJS code the block view can show; read back line by line
// (lines the form does not know stay as written).

import { parse, type AnyNode } from 'acorn';
import { quote } from './calls';

export interface Trigger {
  /** Event, e.g. BlockEvents.rightClicked. */
  event: string;
  /** What the target names: a block, item, mob, advancement; null = no target. */
  target: 'block' | 'item' | 'entity' | 'advancement' | 'command' | 'stage' | 'key' | null;
  /** How to reach the player from the event. */
  player: string;
  /** Whether `event.cancel()` stops what happened. */
  cancellable: boolean;
}

export const TRIGGERS: Record<string, Trigger> = {
  loggedIn: { event: 'PlayerEvents.loggedIn', target: null, player: 'event.player', cancellable: false },
  respawned: { event: 'PlayerEvents.respawned', target: null, player: 'event.player', cancellable: false },
  advancement: { event: 'PlayerEvents.advancement', target: 'advancement', player: 'event.player', cancellable: false },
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
  // Own commands: /name [text]. basicCommand is for operators only, basicPublicCommand for everyone.
  command: { event: 'ServerEvents.basicCommand', target: 'command', player: 'event.player', cancellable: false },
  publicCommand: { event: 'ServerEvents.basicPublicCommand', target: 'command', player: 'event.player', cancellable: false },
  stageAdded: { event: 'PlayerEvents.stageAdded', target: 'stage', player: 'event.player', cancellable: false },
  stageRemoved: { event: 'PlayerEvents.stageRemoved', target: 'stage', player: 'event.player', cancellable: false },
  // A key from the key bind form: its client script sends each press to the server under the key's name.
  keyPressed: { event: 'NetworkEvents.dataReceived', target: 'key', player: 'event.player', cancellable: false },
};
export type TriggerId = keyof typeof TRIGGERS;

export type Condition =
  | { kind: 'held'; value: string }
  | { kind: 'dimension'; value: string }
  | { kind: 'hasStage'; value: string }
  | { kind: 'lacksStage'; value: string }
  | { kind: 'chance'; value: number }
  | { kind: 'creative' }
  | { kind: 'survival' };
export const CONDITION_KINDS = ['held', 'dimension', 'hasStage', 'lacksStage', 'chance', 'creative', 'survival'] as const;

export type Action =
  | { kind: 'give'; item: string; count: number }
  | { kind: 'message'; text: string }
  | { kind: 'actionbar'; text: string }
  | { kind: 'title'; text: string }
  | { kind: 'sound'; id: string }
  | { kind: 'effect'; id: string; seconds: number; level: number }
  | { kind: 'teleport'; x: number; y: number; z: number }
  | { kind: 'summon'; id: string }
  | { kind: 'command'; command: string }
  | { kind: 'addStage'; stage: string }
  | { kind: 'removeStage'; stage: string }
  | { kind: 'cancel' };
export const ACTION_KINDS = ['give', 'message', 'actionbar', 'title', 'sound', 'effect', 'teleport', 'summon', 'command', 'addStage', 'removeStage', 'cancel'] as const;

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
  return { kind, value: '' };
}

export function newAction(kind: Action['kind']): Action {
  switch (kind) {
    case 'give':
      return { kind, item: '', count: 1 };
    case 'message':
    case 'actionbar':
    case 'title':
      return { kind, text: '' };
    case 'sound':
    case 'summon':
      return { kind, id: '' };
    case 'effect':
      return { kind, id: '', seconds: 10, level: 1 };
    case 'teleport':
      return { kind, x: 0, y: 64, z: 0 };
    case 'command':
      return { kind, command: '' };
    case 'addStage':
    case 'removeStage':
      return { kind, stage: '' };
    case 'cancel':
      return { kind };
  }
}

export const newRule = (trigger: TriggerId = 'blockRightClicked'): RuleCall => ({ trigger, target: '', conditions: [], actions: [newAction('message')], extra: [] });

/** The helper runs a command as the player, at their position, with the server's rights. */
const FILL = String.raw`const fill = text => text.replace(/\{input\}/g, event.input)`;
const RUN = `const run = command => player.server.runCommandSilent('execute as ' + player.username + ' at @s run ' + command)`;
const needsRun = (a: Action) => ['title', 'sound', 'effect', 'teleport', 'summon', 'command'].includes(a.kind);

function conditionLine(c: Condition): string | null {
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
  }
}

/** A quoted text; with {input} in it, filled with what was typed after the command. */
const text = (value: string) => (value.includes('{input}') ? `fill(${quote(value)})` : quote(value));

function actionLine(a: Action): string | null {
  switch (a.kind) {
    case 'give':
      return a.item.trim() ? `player.give(${quote(`${a.count > 1 ? `${a.count}x ` : ''}${a.item.trim()}`)})` : null;
    case 'message':
      return a.text ? `player.tell(${text(a.text)})` : null;
    case 'actionbar':
      return a.text ? `player.setStatusMessage(${text(a.text)})` : null;
    case 'title':
      return a.text ? `run(${text(`title @s title ${JSON.stringify(a.text)}`)})` : null;
    case 'sound':
      return a.id.trim() ? `run(${quote(`playsound ${a.id.trim()} master @s`)})` : null;
    case 'effect':
      return a.id.trim() ? `run(${quote(`effect give @s ${a.id.trim()} ${a.seconds} ${Math.max(0, a.level - 1)}`)})` : null;
    case 'teleport':
      return `run(${quote(`tp @s ${a.x} ${a.y} ${a.z}`)})`;
    case 'summon':
      return a.id.trim() ? `run(${quote(`summon ${a.id.trim()} ~ ~ ~`)})` : null;
    case 'command':
      return a.command.trim() ? `run(${text(a.command.trim().replace(/^\//, ''))})` : null;
    case 'addStage':
      return a.stage.trim() ? `player.stages.add(${quote(a.stage.trim())})` : null;
    case 'removeStage':
      return a.stage.trim() ? `player.stages.remove(${quote(a.stage.trim())})` : null;
    case 'cancel':
      return 'event.cancel()';
  }
}

export function writeRule(rule: RuleCall): { code: string; missing: boolean } {
  const trigger = TRIGGERS[rule.trigger];
  const actions = rule.actions.filter((a) => a.kind !== 'cancel' || trigger.cancellable).map(actionLine).filter((l): l is string => l !== null);
  const lines = [`const player = ${trigger.player}`, 'if (!player) return', ...rule.conditions.map(conditionLine).filter((l): l is string => l !== null)];
  if (rule.actions.some(needsRun)) lines.push(RUN);
  if (actions.some((l) => l.includes('fill('))) lines.push(FILL);
  lines.push(...actions, ...rule.extra);
  const head = trigger.target && rule.target.trim() ? `${trigger.event}(${quote(rule.target.trim())}, event => {` : `${trigger.event}(event => {`;
  // An own command or key needs its name.
  const unnamed = (trigger.target === 'command' || trigger.target === 'key') && !rule.target.trim();
  return { code: `${head}\n${lines.map((l) => `  ${l}`).join('\n')}\n})`, missing: actions.length === 0 || unnamed };
}

// ------------------------------------------------------------ reading

const STR = `'((?:[^'\\\\]|\\\\.)*)'`;
const unescape = (s: string) => s.replace(/\\(.)/g, '$1');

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
    const trigger = (Object.keys(TRIGGERS) as TriggerId[]).find((id) => TRIGGERS[id].event === name);
    if (!trigger) continue;
    const args = c.arguments as AnyNode[];
    const callback = args[args.length - 1];
    if (!callback || (callback.type !== 'ArrowFunctionExpression' && callback.type !== 'FunctionExpression') || callback.body.type !== 'BlockStatement') return null;
    if (callback.params[0]?.type !== 'Identifier' || callback.params[0].name !== 'event') return null;
    const body = (callback.body.body as AnyNode[]).map((s) => source.slice(s.start, s.end).replace(/;$/, '').trim());
    // Only rules this form wrote: they start by naming the player.
    if (body[0] !== `const player = ${TRIGGERS[trigger].player}`) return null;
    const target = args.length === 2 && args[0].type === 'Literal' && typeof args[0].value === 'string' ? args[0].value : '';
    const call: RuleCall = { trigger, target, conditions: [], actions: [], extra: [] };
    for (const line of body.slice(1)) {
      if (line === 'if (!player) return' || line === RUN || line === FILL) continue;
      const cond = readCondition(line);
      if (cond) {
        call.conditions.push(cond);
        continue;
      }
      const action = readAction(line);
      if (action) call.actions.push(action);
      else call.extra.push(line);
    }
    return { start: statement.start, end: statement.end, call };
  }
  return null;
}

function readCondition(line: string): Condition | null {
  let m: RegExpMatchArray | null;
  if ((m = line.match(new RegExp(`^if \\(!Ingredient\\.of\\(${STR}\\)\\.test\\(player\\.mainHandItem\\)\\) return$`)))) return { kind: 'held', value: unescape(m[1]) };
  if ((m = line.match(new RegExp(`^if \\(String\\(player\\.level\\.dimension\\) !== ${STR}\\) return$`)))) return { kind: 'dimension', value: unescape(m[1]) };
  if ((m = line.match(new RegExp(`^if \\(!player\\.stages\\.has\\(${STR}\\)\\) return$`)))) return { kind: 'hasStage', value: unescape(m[1]) };
  if ((m = line.match(new RegExp(`^if \\(player\\.stages\\.has\\(${STR}\\)\\) return$`)))) return { kind: 'lacksStage', value: unescape(m[1]) };
  if ((m = line.match(/^if \(Math\.random\(\) >= ([\d.]+)\) return$/))) return { kind: 'chance', value: Number(m[1]) };
  if (line === 'if (!player.isCreative()) return') return { kind: 'creative' };
  if (line === 'if (player.isCreative() || player.isSpectator()) return') return { kind: 'survival' };
  return null;
}

function readAction(raw: string): Action | null {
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
  if (line === 'event.cancel()') return { kind: 'cancel' };
  if ((m = line.match(new RegExp(`^run\\(${STR}\\)$`)))) {
    const cmd = unescape(m[1]);
    let c: RegExpMatchArray | null;
    if ((c = cmd.match(/^title @s title (".*")$/))) {
      try {
        return { kind: 'title', text: JSON.parse(c[1]) };
      } catch {
        return { kind: 'command', command: cmd };
      }
    }
    if ((c = cmd.match(/^playsound (\S+) master @s$/))) return { kind: 'sound', id: c[1] };
    if ((c = cmd.match(/^effect give @s (\S+) (\d+) (\d+)$/))) return { kind: 'effect', id: c[1], seconds: Number(c[2]), level: Number(c[3]) + 1 };
    if ((c = cmd.match(/^tp @s (-?[\d.]+) (-?[\d.]+) (-?[\d.]+)$/))) return { kind: 'teleport', x: Number(c[1]), y: Number(c[2]), z: Number(c[3]) };
    if ((c = cmd.match(/^summon (\S+) ~ ~ ~$/))) return { kind: 'summon', id: c[1] };
    return { kind: 'command', command: cmd };
  }
  return null;
}
