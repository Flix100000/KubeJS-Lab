// Rules as blocks in plain words (layer 3 of the block view): "when … then …", conditions,
// actions, counters and waiting, the same parts as the rule form. They write exactly the code the
// form writes as long as nothing is nested, so the form reads block-made rules and the block view
// reads form-made rules. Nesting (if/else around actions, "and"/"or") is what blocks add.

import * as Blockly from 'blockly/core';
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { AnyNode } from 'acorn';
import { t } from '../i18n.svelte';
import { SEARCH_ICON, type ApiContext, type IdState } from './api';
import {
  actionLine,
  ACTION_KINDS,
  CONDITION_KINDS,
  conditionExpr,
  conditionLine,
  COUNTER_OPS,
  FILL,
  HUD_ALIGNS,
  needsRun,
  readAction,
  readCondition,
  readConditionExpr,
  RUN,
  RUN_SERVER,
  runHelper,
  ruleHead,
  ruleStart,
  TRIGGERS,
  triggerAvailable,
  type Action,
  type HudAlign,
  type Condition,
  type TriggerId,
} from '../forms/rules';

type State = Blockly.serialization.blocks.State;

export const RULE = 'kjs_rule';
export const ONLY_IF = 'kjs_rule_only_if';
export const WAIT = 'kjs_rule_wait';
const COND = 'kjs_rule_cond_';
const ACT = 'kjs_rule_act_';
export const RULE_COLOUR = '#b5643c';
const COND_COLOUR = '#3f8f6b';
const ACT_COLOUR = '#a5763a';
const FLOW_COLOUR = '#7a6aa8';

// ------------------------------------------------------------ fields of each part

type FieldSpec = {
  name: string;
  kind: 'text' | 'number' | 'choice';
  label?: () => string;
  options?: () => [string, string][];
  value: string | number;
  /** A text field that holds an id gets the picker's button. */
  pick?: IdState;
};

/** The app's picker, from the file open in the block view. */
let pickContext: () => ApiContext | null = () => null;

const idField = (name: string, value: string, pick: IdState): FieldSpec => ({ name, kind: 'text', value, pick });
const DIMENSION: IdState = { kind: 'other', registry: 'minecraft:dimension' };

/** What the target of a trigger is picked from, or null where it is plain text (a command, a key, seconds). */
function targetState(id: TriggerId): IdState | null {
  const kind = TRIGGERS[id]?.target ?? null;
  if (kind === 'block' || kind === 'item' || kind === 'entity' || kind === 'advancement') return { kind };
  return kind === 'dimension' ? DIMENSION : null;
}

/** A button that opens the picker and puts the choice into the block's field. */
function pickButton(block: () => Blockly.Block, field: string, state: () => IdState | null) {
  return new Blockly.FieldImage(SEARCH_ICON, 14, 14, t('blocks.id.pick'), () => {
    const ctx = pickContext();
    const b = block();
    const wanted = state();
    if (!ctx || !wanted || b.isInFlyout) return;
    void ctx.pick(wanted.kind, wanted.registry).then((pick) => {
      if (pick && !b.isDisposed()) b.setFieldValue(pick.prefix + pick.id, field);
    });
  });
}

const textField = (name: string, value = '', label?: () => string): FieldSpec => ({ name, kind: 'text', value, label });
const numberField = (name: string, value: number, label?: () => string): FieldSpec => ({ name, kind: 'number', value, label });
const alignField = (): FieldSpec => ({ name: 'ALIGN', kind: 'choice', value: 'top_left', options: () => HUD_ALIGNS.map((a) => [t(`rule.hud.align.${a}`), a]) });
const opField = (): FieldSpec => ({ name: 'OP', kind: 'choice', value: 'atLeast', options: () => COUNTER_OPS.map((op) => [t(`rule.op.${op}`), op]) });

const CONDITION_FIELDS: Record<Condition['kind'], FieldSpec[]> = {
  held: [idField('VALUE', 'minecraft:stick', { kind: 'item' })],
  dimension: [idField('VALUE', 'minecraft:the_nether', DIMENSION)],
  hasStage: [textField('VALUE', 'chapter_2')],
  lacksStage: [textField('VALUE', 'chapter_2')],
  chance: [numberField('VALUE', 0.5)],
  creative: [],
  survival: [],
  counter: [textField('NAME', 'counter'), opField(), numberField('VALUE', 10)],
};

const ACTION_FIELDS: Record<Exclude<Action['kind'], 'wait' | 'checkCounter'>, FieldSpec[]> = {
  give: [idField('ITEM', 'minecraft:diamond', { kind: 'item' }), numberField('COUNT', 1, () => t('rule.count'))],
  takeItem: [idField('ITEM', 'minecraft:dirt', { kind: 'item' }), numberField('COUNT', 1, () => t('rule.count'))],
  message: [textField('TEXT', 'Hello!')],
  broadcast: [textField('TEXT', 'Hello everyone!')],
  actionbar: [textField('TEXT', 'Hello!')],
  title: [textField('TEXT', 'Hello!')],
  sound: [idField('ID', 'minecraft:entity.player.levelup', { kind: 'other', registry: 'minecraft:sound_event' })],
  particles: [idField('ID', 'minecraft:happy_villager', { kind: 'other', registry: 'minecraft:particle_type' }), numberField('COUNT', 10, () => t('rule.count'))],
  effect: [idField('ID', 'minecraft:speed', { kind: 'other', registry: 'minecraft:mob_effect' }), numberField('SECONDS', 10, () => t('rule.seconds')), numberField('LEVEL', 1, () => t('rule.level'))],
  damage: [numberField('AMOUNT', 4, () => t('rule.hearts'))],
  heal: [numberField('AMOUNT', 4, () => t('rule.hearts'))],
  xp: [numberField('AMOUNT', 1), { name: 'LEVELS', kind: 'choice', value: 'TRUE', options: () => [[t('rule.xpLevels'), 'TRUE'], [t('rule.xpPoints'), 'FALSE']] }],
  teleport: [numberField('X', 0, () => 'x'), numberField('Y', 64, () => 'y'), numberField('Z', 0, () => 'z')],
  summon: [idField('ID', 'minecraft:pig', { kind: 'entity' })],
  setBlock: [
    idField('ID', 'minecraft:gold_block', { kind: 'block' }),
    { name: 'WHERE', kind: 'choice', value: 'feet', options: () => (['clicked', 'feet', 'below'] as const).map((w) => [t(`rule.where.${w}`), w]) },
  ],
  command: [textField('COMMAND', 'say Hello')],
  addStage: [textField('STAGE', 'chapter_2')],
  removeStage: [textField('STAGE', 'chapter_2')],
  counterAdd: [textField('NAME', 'counter'), numberField('AMOUNT', 1, () => '+')],
  counterSet: [textField('NAME', 'counter'), numberField('VALUE', 0, () => '=')],
  hudText: [textField('ID', 'hud_text'), textField('TEXT', 'Hello!'), numberField('X', 4, () => 'x'), numberField('Y', 4, () => 'y'), alignField(), textField('COLOR', '#ffffff'), numberField('SCALE', 1, () => t('rule.hud.scale'))],
  hudItem: [textField('ID', 'hud_item'), idField('ITEM', 'minecraft:diamond', { kind: 'item' }), numberField('X', 4, () => 'x'), numberField('Y', 4, () => 'y'), alignField()],
  hudRect: [textField('ID', 'hud_box'), numberField('X', 4, () => 'x'), numberField('Y', 4, () => 'y'), numberField('W', 60, () => t('rule.hud.w')), numberField('H', 10, () => t('rule.hud.h')), alignField(), textField('COLOR', '#80000000')],
  hudRemove: [textField('ID', '')],
  cancel: [],
};
const PLAIN_ACTIONS = ACTION_KINDS.filter((k): k is keyof typeof ACTION_FIELDS => k !== 'wait' && k !== 'checkCounter');

function addFields(input: Blockly.Input, fields: FieldSpec[], block: Blockly.Block) {
  for (const f of fields) {
    if (f.label) input.appendField(f.label());
    if (f.kind === 'text') {
      input.appendField(new Blockly.FieldTextInput(String(f.value), undefined, { spellcheck: false }), f.name);
      if (f.pick) input.appendField(pickButton(() => block, f.name, () => f.pick!));
    } else if (f.kind === 'number') input.appendField(new Blockly.FieldNumber(Number(f.value)), f.name);
    else input.appendField(new Blockly.FieldDropdown(f.options!), f.name);
  }
}

// ------------------------------------------------------------ blocks → parts

const text = (b: Blockly.Block, name: string) => String(b.getFieldValue(name) ?? '');
const num = (b: Blockly.Block, name: string) => Number(b.getFieldValue(name) ?? 0);

function conditionOf(b: Blockly.Block): Condition | null {
  if (!b.type.startsWith(COND)) return null;
  const kind = b.type.slice(COND.length) as Condition['kind'];
  switch (kind) {
    case 'creative':
    case 'survival':
      return { kind };
    case 'chance':
      return { kind, value: num(b, 'VALUE') };
    case 'counter':
      return { kind, name: text(b, 'NAME'), op: text(b, 'OP') as 'atLeast', value: num(b, 'VALUE') };
    default:
      return { kind, value: text(b, 'VALUE') };
  }
}

function actionOf(b: Blockly.Block): Action | null {
  if (!b.type.startsWith(ACT)) return null;
  const kind = b.type.slice(ACT.length) as keyof typeof ACTION_FIELDS;
  switch (kind) {
    case 'give':
    case 'takeItem':
      return { kind, item: text(b, 'ITEM'), count: num(b, 'COUNT') };
    case 'message':
    case 'broadcast':
    case 'actionbar':
    case 'title':
      return { kind, text: text(b, 'TEXT') };
    case 'sound':
    case 'summon':
      return { kind, id: text(b, 'ID') };
    case 'particles':
      return { kind, id: text(b, 'ID'), count: num(b, 'COUNT') };
    case 'effect':
      return { kind, id: text(b, 'ID'), seconds: num(b, 'SECONDS'), level: num(b, 'LEVEL') };
    case 'damage':
    case 'heal':
      return { kind, amount: num(b, 'AMOUNT') };
    case 'xp':
      return { kind, amount: num(b, 'AMOUNT'), levels: text(b, 'LEVELS') === 'TRUE' };
    case 'teleport':
      return { kind, x: num(b, 'X'), y: num(b, 'Y'), z: num(b, 'Z') };
    case 'setBlock':
      return { kind, id: text(b, 'ID'), where: text(b, 'WHERE') as 'feet' };
    case 'command':
      return { kind, command: text(b, 'COMMAND') };
    case 'addStage':
    case 'removeStage':
      return { kind, stage: text(b, 'STAGE') };
    case 'counterAdd':
      return { kind, name: text(b, 'NAME'), amount: num(b, 'AMOUNT') };
    case 'counterSet':
      return { kind, name: text(b, 'NAME'), value: num(b, 'VALUE') };
    case 'hudText':
      return { kind, id: text(b, 'ID'), text: text(b, 'TEXT'), x: num(b, 'X'), y: num(b, 'Y'), align: text(b, 'ALIGN') as HudAlign, color: text(b, 'COLOR'), scale: num(b, 'SCALE') };
    case 'hudItem':
      return { kind, id: text(b, 'ID'), item: text(b, 'ITEM'), x: num(b, 'X'), y: num(b, 'Y'), align: text(b, 'ALIGN') as HudAlign };
    case 'hudRect':
      return { kind, id: text(b, 'ID'), x: num(b, 'X'), y: num(b, 'Y'), w: num(b, 'W'), h: num(b, 'H'), align: text(b, 'ALIGN') as HudAlign, color: text(b, 'COLOR') };
    case 'hudRemove':
      return { kind, id: text(b, 'ID') };
    case 'cancel':
      return { kind };
  }
}

/** The trigger of the rule around a block; actions need it (cancel, the clicked block). */
function triggerOf(b: Blockly.Block): TriggerId | null {
  for (let p: Blockly.Block | null = b; p; p = p.getSurroundParent()) if (p.type === RULE) return p.getFieldValue('TRIGGER') as TriggerId;
  return null;
}

// ------------------------------------------------------------ definitions

let defined = false;

export function defineRuleBlocks(context: () => ApiContext | null) {
  if (defined) return;
  defined = true;
  pickContext = context;
  const gen = javascriptGenerator;

  Blockly.Blocks[RULE] = {
    init(this: Blockly.Block) {
      // Own commands are a registration, not an event with a callback: the form writes them.
      const triggers = () => (Object.keys(TRIGGERS) as TriggerId[]).filter((id) => triggerAvailable(id) && TRIGGERS[id].register === undefined).map((id): [string, string] => [t(`rule.trigger.${id}` as 'rule.trigger.loggedIn'), id]);
      const targetField = new Blockly.FieldTextInput('', undefined, { spellcheck: false });
      const targetPick = pickButton(() => this, 'TARGET', () => targetState(this.getFieldValue('TRIGGER') as TriggerId));
      const unit = new Blockly.FieldLabel('');
      // The target sits on the trigger's line; only triggers that take one show it.
      const shape = (id: TriggerId) => {
        const kind = TRIGGERS[id]?.target ?? null;
        targetField.setVisible(kind !== null);
        targetPick.setVisible(targetState(id) !== null);
        unit.setValue(kind === 'seconds' ? t('rule.seconds') : '');
        unit.setVisible(kind === 'seconds');
        if (this.rendered) (this as Blockly.BlockSvg).queueRender();
      };
      const dropdown = new Blockly.FieldDropdown(triggers, (value: string) => {
        shape(value as TriggerId);
        return value;
      });
      this.appendDummyInput('HEAD').appendField(t('rule.when')).appendField(dropdown, 'TRIGGER').appendField(targetField, 'TARGET').appendField(targetPick).appendField(unit, 'UNIT');
      this.appendStatementInput('DO').appendField(t('rule.then'));
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setColour(RULE_COLOUR);
      this.setTooltip(() => t('blocks.rule.tooltip'));
      shape(this.getFieldValue('TRIGGER') as TriggerId);
    },
  };
  gen.forBlock[RULE] = (block, generator) => {
    const id = block.getFieldValue('TRIGGER') as TriggerId;
    const target = TRIGGERS[id].target ? text(block, 'TARGET') : '';
    const stack: Blockly.Block[] = [];
    for (let b = block.getInputTargetBlock('DO'); b; b = b.getNextBlock()) stack.push(b);
    const parts = stack.map((b) => {
      const code = generator.blockToCode(b, true);
      return typeof code === 'string' ? code : code[0];
    });
    const all = parts.join('');
    // The helpers go where the form puts them: after the leading checks, before the actions.
    const leading = stack.findIndex((b) => b.type !== ONLY_IF);
    const cut = leading < 0 ? stack.length : leading;
    const helpers: string[] = [];
    // Only what is inside this rule: the rule's own descendants include the rules below it.
    const inside = block.getInputTargetBlock('DO')?.getDescendants(false) ?? [];
    const actions = inside.map(actionOf).filter((a): a is Action => !!a);
    // The same test as the form: only actions that write a line count.
    if (actions.some((a) => needsRun(a) && actionLine(a, TRIGGERS[id]) !== null)) helpers.push(runHelper(TRIGGERS[id]));
    if (all.includes('fill(')) helpers.push(FILL);
    const lines = [...ruleStart(id, target).map((l) => `${l}\n`), ...parts.slice(0, cut), ...helpers.map((l) => `${l}\n`), ...parts.slice(cut)].join('');
    return `${ruleHead(id, target)}\n${generator.prefixLines(lines, generator.INDENT)}})\n`;
  };

  Blockly.Blocks[ONLY_IF] = {
    init(this: Blockly.Block) {
      this.appendValueInput('COND').setCheck('Boolean').appendField(t('blocks.rule.onlyIf'));
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setColour(FLOW_COLOUR);
      this.setTooltip(() => t('blocks.rule.onlyIfTooltip'));
    },
  };
  gen.forBlock[ONLY_IF] = (block, generator) => {
    const target = block.getInputTargetBlock('COND');
    const c = target ? conditionOf(target) : null;
    if (c) return `${conditionLine(c) ?? `if (!(${conditionExpr(c)})) return`}\n`;
    const expr = generator.valueToCode(block, 'COND', Order.LOGICAL_NOT) || 'true';
    return `if (!${expr}) return\n`;
  };

  Blockly.Blocks[WAIT] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField(t('rule.action.wait')).appendField(new Blockly.FieldNumber(3, 0.05), 'SECONDS').appendField(t('rule.seconds'));
      this.appendStatementInput('DO').appendField(t('blocks.rule.then'));
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setColour(FLOW_COLOUR);
      this.setTooltip(() => t('blocks.rule.waitTooltip'));
    },
  };
  gen.forBlock[WAIT] = (block, generator) => {
    const ticks = Math.max(1, Math.round(num(block, 'SECONDS') * 20) || 1);
    const id = triggerOf(block);
    const owner = id && TRIGGERS[id].server ? 'server' : 'player.server';
    return `${owner}.scheduleInTicks(${ticks}, () => {\n${generator.statementToCode(block, 'DO')}})\n`;
  };

  for (const kind of CONDITION_KINDS) {
    Blockly.Blocks[COND + kind] = {
      init(this: Blockly.Block) {
        const input = this.appendDummyInput().appendField(t(`rule.condition.${kind}`));
        addFields(input, CONDITION_FIELDS[kind], this);
        this.setOutput(true, 'Boolean');
        this.setColour(COND_COLOUR);
      },
    };
    gen.forBlock[COND + kind] = (block) => {
      const expr = conditionExpr(conditionOf(block)!);
      return [expr, expr.startsWith('!') ? Order.LOGICAL_NOT : /\s(===|>=|<)\s/.test(expr) ? Order.RELATIONAL : Order.FUNCTION_CALL];
    };
  }

  for (const kind of PLAIN_ACTIONS) {
    Blockly.Blocks[ACT + kind] = {
      init(this: Blockly.Block) {
        const input = this.appendDummyInput().appendField(t(`rule.action.${kind}`));
        addFields(input, ACTION_FIELDS[kind], this);
        this.setPreviousStatement(true);
        this.setNextStatement(true);
        this.setColour(ACT_COLOUR);
      },
    };
    gen.forBlock[ACT + kind] = (block) => {
      const id = triggerOf(block);
      const line = id ? actionLine(actionOf(block)!, TRIGGERS[id]) : null;
      return line ? `${line}\n` : '';
    };
  }
}

// ------------------------------------------------------------ toolbox

const blk = (type: string, fields?: Record<string, unknown>) => ({ kind: 'block', type, ...(fields ? { fields } : {}) });

/** The plain-word categories: when, only if, then, order. */
export function ruleCategories(): object[] {
  return [
    {
      kind: 'category',
      name: t('blocks.cat.rules'),
      colour: RULE_COLOUR,
      contents: [
        { kind: 'label', text: t('blocks.rule.hint') },
        ...(Object.keys(TRIGGERS) as TriggerId[]).filter(triggerAvailable).map((id) => blk(RULE, { TRIGGER: id, ...(TRIGGERS[id].target === 'seconds' ? { TARGET: '10' } : {}) })),
      ],
    },
    {
      kind: 'category',
      name: t('blocks.cat.ruleConditions'),
      colour: COND_COLOUR,
      contents: [
        blk(ONLY_IF),
        { kind: 'block', type: 'controls_if' },
        { kind: 'block', type: 'controls_if', extraState: { hasElse: true } },
        { kind: 'block', type: 'logic_operation' },
        { kind: 'block', type: 'logic_negate' },
        ...CONDITION_KINDS.map((k) => blk(COND + k)),
      ],
    },
    {
      kind: 'category',
      name: t('blocks.cat.ruleActions'),
      colour: ACT_COLOUR,
      contents: [...PLAIN_ACTIONS.map((k) => blk(ACT + k)), blk(WAIT), { kind: 'block', type: 'controls_repeat_ext', inputs: { TIMES: { shadow: { type: 'math_number', fields: { NUM: 3 } } } } }],
    },
  ];
}

// ------------------------------------------------------------ code → blocks

const OPTIONS_LINE = (source: string, node: AnyNode) => source.slice(node.start, node.end).replace(/;$/, '').trim();

function conditionBlock(c: Condition): State {
  const fields: Record<string, unknown> = {};
  if (c.kind === 'counter') Object.assign(fields, { NAME: c.name, OP: c.op, VALUE: c.value });
  else if ('value' in c) fields.VALUE = c.value;
  return { type: COND + c.kind, fields };
}

function actionBlock(a: Action): State | null {
  switch (a.kind) {
    case 'give':
    case 'takeItem':
      return { type: ACT + a.kind, fields: { ITEM: a.item, COUNT: a.count } };
    case 'message':
    case 'broadcast':
    case 'actionbar':
    case 'title':
      return { type: ACT + a.kind, fields: { TEXT: a.text } };
    case 'sound':
    case 'summon':
      return { type: ACT + a.kind, fields: { ID: a.id } };
    case 'particles':
      return { type: ACT + a.kind, fields: { ID: a.id, COUNT: a.count } };
    case 'effect':
      return { type: ACT + a.kind, fields: { ID: a.id, SECONDS: a.seconds, LEVEL: a.level } };
    case 'damage':
    case 'heal':
      return { type: ACT + a.kind, fields: { AMOUNT: a.amount } };
    case 'xp':
      return { type: ACT + a.kind, fields: { AMOUNT: a.amount, LEVELS: a.levels ? 'TRUE' : 'FALSE' } };
    case 'teleport':
      return { type: ACT + a.kind, fields: { X: a.x, Y: a.y, Z: a.z } };
    case 'setBlock':
      return { type: ACT + a.kind, fields: { ID: a.id, WHERE: a.where } };
    case 'command':
      return { type: ACT + a.kind, fields: { COMMAND: a.command } };
    case 'hudText':
      return { type: ACT + a.kind, fields: { ID: a.id, TEXT: a.text, X: a.x, Y: a.y, ALIGN: a.align, COLOR: a.color, SCALE: a.scale } };
    case 'hudItem':
      return { type: ACT + a.kind, fields: { ID: a.id, ITEM: a.item, X: a.x, Y: a.y, ALIGN: a.align } };
    case 'hudRect':
      return { type: ACT + a.kind, fields: { ID: a.id, X: a.x, Y: a.y, W: a.w, H: a.h, ALIGN: a.align, COLOR: a.color } };
    case 'hudRemove':
      return { type: ACT + a.kind, fields: { ID: a.id } };
    case 'addStage':
    case 'removeStage':
      return { type: ACT + a.kind, fields: { STAGE: a.stage } };
    case 'counterAdd':
      return { type: ACT + a.kind, fields: { NAME: a.name, AMOUNT: a.amount } };
    case 'counterSet':
      return { type: ACT + a.kind, fields: { NAME: a.name, VALUE: a.value } };
    case 'cancel':
      return { type: ACT + a.kind };
    case 'checkCounter':
      return { type: ONLY_IF, inputs: { COND: { block: conditionBlock({ kind: 'counter', name: a.name, op: a.op, value: a.value }) } } };
    case 'wait':
      return null;
  }
}

/** A true/false expression as condition blocks, with and/or/not around them; null if it is none. */
function conditionValue(source: string, node: AnyNode): State | null {
  const c = readConditionExpr(OPTIONS_LINE(source, node));
  if (c) return conditionBlock(c);
  if (node.type === 'LogicalExpression' && (node.operator === '&&' || node.operator === '||')) {
    const a = conditionValue(source, node.left as AnyNode);
    const b = conditionValue(source, node.right as AnyNode);
    return a && b ? { type: 'logic_operation', fields: { OP: node.operator === '&&' ? 'AND' : 'OR' }, inputs: { A: { block: a }, B: { block: b } } } : null;
  }
  if (node.type === 'UnaryExpression' && node.operator === '!') {
    const inner = conditionValue(source, node.argument as AnyNode);
    return inner ? { type: 'logic_negate', inputs: { BOOL: { block: inner } } } : null;
  }
  return null;
}

const link = (blocks: State[]): State | null => {
  for (let i = blocks.length - 2; i >= 0; i--) blocks[i] = { ...blocks[i], next: { block: blocks[i + 1] } };
  return blocks[0] ?? null;
};

/** The statements of a rule body as blocks; unknown ones become code blocks. */
function bodyBlocks(source: string, nodes: AnyNode[], codeBlock: (text: string) => State): State[] {
  const out: State[] = [];
  for (const node of nodes) {
    const line = OPTIONS_LINE(source, node);
    if (line === RUN || line === RUN_SERVER || line === FILL || line === 'if (!player) return') continue;
    const wait = waitOf(node);
    if (wait) {
      const inner = link(bodyBlocks(source, wait.body, codeBlock));
      out.push({ type: WAIT, fields: { SECONDS: Math.round((wait.ticks / 20) * 100) / 100 }, ...(inner ? { inputs: { DO: { block: inner } } } : {}) });
      continue;
    }
    const cond = readCondition(line);
    if (cond) {
      out.push({ type: ONLY_IF, inputs: { COND: { block: conditionBlock(cond) } } });
      continue;
    }
    const action = readAction(line);
    const mapped = action ? actionBlock(action) : null;
    if (mapped) {
      out.push(mapped);
      continue;
    }
    // `if (!(…)) return` around and/or/not, and if/else with conditions inside.
    if (node.type === 'IfStatement' && !node.alternate && node.consequent.type === 'ReturnStatement' && !node.consequent.argument && node.test.type === 'UnaryExpression' && node.test.operator === '!') {
      const value = conditionValue(source, node.test.argument as AnyNode);
      if (value) {
        out.push({ type: ONLY_IF, inputs: { COND: { block: value } } });
        continue;
      }
    }
    if (node.type === 'IfStatement') {
      const mappedIf = ifBlock(source, node, codeBlock);
      if (mappedIf) {
        out.push(mappedIf);
        continue;
      }
    }
    out.push(codeBlock(line));
  }
  return out;
}

function ifBlock(source: string, node: AnyNode, codeBlock: (text: string) => State): State | null {
  const inputs: Record<string, { block: State }> = {};
  let count = 0;
  let current: AnyNode | null | undefined = node;
  while (current && current.type === 'IfStatement') {
    if (current.consequent.type !== 'BlockStatement') return null;
    const value = conditionValue(source, current.test as AnyNode);
    if (!value) return null;
    inputs[`IF${count}`] = { block: value };
    const body = link(bodyBlocks(source, current.consequent.body as AnyNode[], codeBlock));
    if (body) inputs[`DO${count}`] = { block: body };
    count++;
    current = current.alternate as AnyNode | null;
  }
  if (current) {
    if (current.type !== 'BlockStatement') return null;
    const body = link(bodyBlocks(source, current.body as AnyNode[], codeBlock));
    if (body) inputs.ELSE = { block: body };
  }
  const extraState: Record<string, unknown> = {};
  if (count > 1) extraState.elseIfCount = count - 1;
  if (current) extraState.hasElse = true;
  return { type: 'controls_if', ...(count > 1 || current ? { extraState } : {}), inputs };
}

function waitOf(node: AnyNode): { ticks: number; body: AnyNode[] } | null {
  if (node.type !== 'ExpressionStatement' || node.expression.type !== 'CallExpression') return null;
  const call = node.expression;
  const callee = call.callee;
  if (callee.type !== 'MemberExpression' || (callee.property as { name?: string }).name !== 'scheduleInTicks') return null;
  const [ticks, fn] = call.arguments as AnyNode[];
  if (ticks?.type !== 'Literal' || typeof ticks.value !== 'number') return null;
  if (!fn || fn.type !== 'ArrowFunctionExpression' || fn.params.length || fn.body.type !== 'BlockStatement') return null;
  return { ticks: ticks.value, body: fn.body.body as AnyNode[] };
}

/**
 * A rule written like the form writes it (`const player = …` first) as a rule block; null for any
 * other statement. The caller compares the code the block writes with the original.
 */
export function ruleBlock(source: string, statement: AnyNode, codeBlock: (text: string) => State): State | null {
  if (statement.type !== 'ExpressionStatement' || statement.expression.type !== 'CallExpression') return null;
  const c = statement.expression;
  if (c.callee.type !== 'MemberExpression' || c.callee.object.type !== 'Identifier') return null;
  const name = `${c.callee.object.name}.${(c.callee.property as { name?: string }).name}`;
  const args = c.arguments as AnyNode[];
  const callback = args[args.length - 1];
  if (!callback || callback.type !== 'ArrowFunctionExpression' || callback.body.type !== 'BlockStatement') return null;
  if (callback.params.length !== 1 || callback.params[0].type !== 'Identifier' || callback.params[0].name !== 'event') return null;
  const nodes = callback.body.body as AnyNode[];
  const lines = nodes.map((n) => OPTIONS_LINE(source, n));
  const filter = args.length === 2 && args[0].type === 'Literal' && typeof args[0].value === 'string' ? args[0].value : '';
  const candidates = (Object.keys(TRIGGERS) as TriggerId[])
    .filter((id) => TRIGGERS[id].event === name)
    .sort((a, b) => Number(!TRIGGERS[a].prelude) - Number(!TRIGGERS[b].prelude));
  for (const id of candidates) {
    const tr = TRIGGERS[id];
    const start = tr.server ? [`const server = ${tr.server}`] : [`const player = ${tr.player}`, 'if (!player) return'];
    if (start.some((line, i) => lines[i] !== line)) continue;
    if (tr.fixed !== undefined && filter !== tr.fixed) continue;
    if (tr.fixed === undefined && filter && (!tr.target || tr.prelude)) continue;
    let from = start.length;
    let target = tr.fixed !== undefined ? '' : filter;
    if (tr.prelude) {
      const read = tr.prelude.read(lines.slice(from));
      if (!read) continue;
      target = read.target;
      from += read.used;
    }
    const body = link(bodyBlocks(source, nodes.slice(from), codeBlock));
    return { type: RULE, fields: { TRIGGER: id, TARGET: target }, ...(body ? { inputs: { DO: { block: body } } } : {}) };
  }
  return null;
}
