// Reads a script into blocks (JS → blocks). Each statement becomes the block that writes it, if
// there is one: events, calls the dump knows, variables, if/while, logic, math, text and lists.
// Everything else becomes a code block holding the original text.
//
// The safety net: every block made from a statement is turned back into code at once and parsed
// again; unless that gives the same syntax tree as the original statement, the statement stays a
// code block. So switching to blocks never changes what a script does, only, at most, its
// formatting. Comments in front of a statement become the block's note.

import * as Blockly from 'blockly/core';
import { javascriptGenerator } from 'blockly/javascript';
import { parse, type AnyNode, type Comment, type Expression, type Node, type Statement } from 'acorn';
import {
  objectCalls,
  returnClass,
  bindingCalls,
  CALL,
  eventCalls,
  eventState,
  EVENT,
  EVENT_VAR,
  GLOBAL,
  ID,
  pickKindOf,
  recipeCalls,
  type ApiContext,
  type CallState,
} from './api';
import { CODE, CODE_VALUE } from './names';
import { ruleBlock } from './rules';
import type { Binding, EventEntry } from '../wiki/data';

type State = Blockly.serialization.blocks.State;
type Workspace = { blocks: { languageVersion: number; blocks: State[] }; variables?: { name: string; id: string }[] };

const OPTIONS = { ecmaVersion: 'latest', sourceType: 'script', allowReturnOutsideFunction: true } as const;

/** The whole script as one code block per top-level statement: the fallback that changes nothing. */
export function plainCode(code: string): Workspace {
  let statements: Node[] = [];
  const comments: Comment[] = [];
  try {
    statements = parse(code, { ...OPTIONS, onComment: comments }).body;
  } catch {
    // Not valid JavaScript (yet): keep it whole rather than guess.
    return chain(code.trim() ? [codeBlock(code.replace(/\s+$/, ''), 0)] : []);
  }
  return chain(new Reader(code, comments, null).plain(statements, 0, code.length));
}

/** The script as blocks, as far as blocks can say it. */
export async function codeToBlocks(code: string, api: ApiContext | null): Promise<Workspace> {
  const comments: Comment[] = [];
  let program;
  try {
    program = parse(code, { ...OPTIONS, onComment: comments });
  } catch {
    return plainCode(code);
  }
  const reader = new Reader(code, comments, api);
  try {
    await reader.preload(program);
    return reader.read(program.body);
  } finally {
    reader.dispose();
  }
}

function codeBlock(text: string, gap: number): State {
  return { type: CODE, data: gap ? String(gap) : undefined, fields: { CODE: text } };
}

/** Links statement blocks into one stack, so the code keeps its order. */
function chain(blocks: State[], variables?: { name: string; id: string }[]): Workspace {
  const head = link(blocks);
  return { blocks: { languageVersion: 0, blocks: head ? [{ ...head, x: 20, y: 20 }] : [] }, ...(variables?.length ? { variables } : {}) };
}

function link(blocks: State[]): State | null {
  for (let i = blocks.length - 2; i >= 0; i--) blocks[i] = { ...blocks[i], next: { block: blocks[i + 1] } };
  return blocks[0] ?? null;
}

/** The syntax tree without positions and source text, to compare two of them. */
function shape(node: unknown): string {
  return JSON.stringify(node, (key, value) => (key === 'start' || key === 'end' || key === 'raw' || key === 'loc' || key === 'range' ? undefined : value));
}

const ARITHMETIC: Record<string, string> = { '+': 'ADD', '-': 'MINUS', '*': 'MULTIPLY', '/': 'DIVIDE', '**': 'POWER' };
const COMPARE: Record<string, string> = { '===': 'EQ', '!==': 'NEQ', '<': 'LT', '<=': 'LTE', '>': 'GT', '>=': 'GTE' };

/** The event callback a statement is in: its parameter and the event's class. */
type Scope = { param: string; eventClass?: string };

class Reader {
  private events = new Map<string, { group: string; event: EventEntry }>();
  private bindings = new Map<string, Binding>();
  private eventMethods = new Map<string, Map<string, CallState>>();
  private bindingMethods = new Map<string, Map<string, CallState>>();
  private recipes = new Map<string, CallState>();
  /** Methods of objects calls give back, by class, for chains like `a.b(...).c(...)`. */
  private objectMethods = new Map<string, Map<string, CallState>>();
  /** Blockly variables by name, from the `let a, b;` line Blockly writes at the top. */
  private vars = new Map<string, string>();
  /** The event callbacks around the statement being read, innermost last. */
  private scopes: Scope[] = [];
  private check: Blockly.Workspace | null = null;

  constructor(
    private code: string,
    private comments: Comment[],
    api: ApiContext | null,
  ) {
    for (const group of api?.groups ?? []) for (const event of group.events) this.events.set(`${group.name}.${event.name}`, { group: group.name, event });
    for (const binding of api?.bindings ?? []) this.bindings.set(binding.name, binding);
  }

  dispose() {
    this.check?.dispose();
  }

  /** Loads the methods of every event, global and recipe type the script uses. */
  async preload(program: Node) {
    const eventClasses = new Set<string>();
    const bindings = new Set<string>();
    let recipes = false;
    const visit = (node: unknown) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) return node.forEach(visit);
      const n = node as AnyNode;
      if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression') {
        const name = this.memberName(n.callee);
        const event = name ? this.events.get(name) : undefined;
        if (event?.event.eventClass) eventClasses.add(event.event.eventClass);
      }
      if (n.type === 'Identifier' && this.bindings.has(n.name)) bindings.add(n.name);
      if (n.type === 'MemberExpression' && n.property.type === 'Identifier' && n.property.name === 'recipes') recipes = true;
      for (const value of Object.values(n)) if (value && typeof value === 'object') visit(value);
    };
    visit(program);
    await Promise.all([
      ...[...eventClasses].map(async (c) => this.eventMethods.set(c, await eventCalls(c).catch(() => new Map()))),
      ...[...bindings].map(async (b) => this.bindingMethods.set(b, await bindingCalls(this.bindings.get(b)!).catch(() => new Map()))),
      recipes ? recipeCalls().then((r) => (this.recipes = r)).catch(() => undefined) : undefined,
    ]);
    // Chains: what each call gives back, a few links deep, so its methods are known too.
    for (let round = 0; round < 4; round++) {
      const wanted = new Set<string>();
      this.walkCalls(program, null, (call, scope) => {
        if (call.callee.type !== 'MemberExpression' || call.callee.object.type !== 'CallExpression') return;
        const inner = call.callee.object as AnyNode & { type: 'CallExpression' };
        const state = this.stateOf(inner, scope);
        const cls = state ? returnClass(state, inner.arguments.length) : null;
        if (cls && !this.objectMethods.has(cls)) wanted.add(cls);
      });
      if (wanted.size === 0) break;
      await Promise.all([...wanted].map(async (c) => this.objectMethods.set(c, await objectCalls(c).catch(() => new Map()))));
    }
  }

  /** Every call in the tree, with the event callback it is in (as `call()` will see it). */
  private walkCalls(node: unknown, scope: Scope | null, visit: (call: AnyNode & { type: 'CallExpression' }, scope: Scope | null) => void) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach((n) => this.walkCalls(n, scope, visit));
    const n = node as AnyNode;
    if (n.type === 'CallExpression') {
      visit(n, scope);
      // An event's callback opens the scope its body is read in.
      const name = n.callee.type === 'MemberExpression' ? this.memberName(n.callee) : null;
      const event = name ? this.events.get(name) : undefined;
      const callback = n.arguments[n.arguments.length - 1] as AnyNode | undefined;
      if (event && callback?.type === 'ArrowFunctionExpression' && callback.params.length === 1 && callback.params[0].type === 'Identifier') {
        this.walkCalls(n.callee, scope, visit);
        n.arguments.slice(0, -1).forEach((a) => this.walkCalls(a, scope, visit));
        this.walkCalls(callback.body, { param: callback.params[0].name, eventClass: event.event.eventClass }, visit);
        return;
      }
    }
    for (const value of Object.values(n)) if (value && typeof value === 'object') this.walkCalls(value, scope, visit);
  }

  read(body: Node[]): Workspace {
    let statements = body;
    // Blockly declares its variables in one line at the top: `let a, b;`.
    const first = body[0] as AnyNode | undefined;
    let from = 0;
    if (
      first?.type === 'VariableDeclaration' &&
      first.kind === 'let' &&
      first.declarations.every((d) => d.id.type === 'Identifier' && !d.init) &&
      !this.commentsIn(0, first.start).length
    ) {
      first.declarations.forEach((d, i) => this.vars.set((d.id as { name: string }).name, `var${i}`));
      statements = body.slice(1);
      from = first.end;
    }
    const variables = [...this.vars].map(([name, id]) => ({ name, id }));
    this.check = new Blockly.Workspace();
    for (const { name, id } of variables) this.check.getVariableMap().createVariable(name, '', id);
    return chain(this.list(statements, from, this.code.length, true), variables);
  }

  // ------------------------------------------------------------ statements

  /** Blocks for a list of statements between `from` and `to` (a file, or the inside of braces). */
  private list(statements: Node[], from: number, to: number, first = false): State[] {
    const out: State[] = [];
    statements.forEach((node, i) => {
      const end = node.end + this.sameLine(node.end);
      const before = this.commentsIn(from, node.start);
      const textStart = before[0]?.start ?? node.start;
      const gap = i === 0 && first ? 0 : i === 0 ? 0 : this.blankLines(from, textStart);
      let state = this.mapped(node as Statement, end);
      if (state) {
        const notes = [...before, ...this.commentsIn(node.end, end)].map((c) => c.value.replace(/^ /, '').replace(/\s+$/, ''));
        if (notes.length) state = { ...state, icons: { comment: { text: notes.join('\n'), pinned: false, height: 80, width: 240 } } };
      }
      if (!state) state = codeBlock(this.text(textStart, end), 0);
      if (gap) state = { ...state, data: String(gap) };
      out.push(state);
      from = end;
    });
    // Comments after the last statement stay, as a code block of their own.
    const rest = this.commentsIn(from, to);
    if (rest.length) out.push(codeBlock(this.text(rest[0].start, rest[rest.length - 1].end), out.length ? this.blankLines(from, rest[0].start) : 0));
    return out;
  }

  /** The old way: one code block per statement, the last one taking what follows it. */
  plain(statements: Node[], from: number, to: number): State[] {
    return statements.map((node, i) => {
      const end = i === statements.length - 1 ? to : node.end + this.sameLine(node.end);
      const slice = this.code.slice(from, end);
      const leading = slice.match(/^\s*/)![0];
      const state = codeBlock(slice.slice(leading.length).replace(/\s+$/, ''), i === 0 ? 0 : Math.max(0, leading.split('\n').length - 2));
      from = end;
      return state;
    });
  }

  /** A block for this statement that writes the same code, or null. */
  private mapped(node: Statement, end: number): State | null {
    let state: State | null;
    try {
      state = this.statement(node);
    } catch {
      state = null;
    }
    if (!state) return null;
    // Comments inside a statement that is not a block with a body would get lost.
    if (!this.hasBody(state) && this.commentsIn(node.start, end).some((c) => c.start < node.end)) return null;
    return this.sameCode(state, node) ? state : null;
  }

  private hasBody(state: State): boolean {
    return state.type === EVENT || state.type === 'controls_if' || state.type === 'controls_whileUntil';
  }

  private statement(node: Statement): State | null {
    switch (node.type) {
      case 'ExpressionStatement': {
        const e = node.expression;
        if (e.type === 'CallExpression') {
          // A rule as the form writes it becomes plain-word blocks, if they write the same code.
          if (!this.commentsIn(node.start, node.end).length) {
            const rule = ruleBlock(this.code, node as AnyNode, (text) => codeBlock(text, 0));
            if (rule && this.sameCode(rule, node)) return rule;
          }
          return this.event(e) ?? this.call(e, false);
        }
        if (e.type === 'AssignmentExpression' && e.left.type === 'Identifier' && this.vars.has(e.left.name)) {
          const VAR = { id: this.vars.get(e.left.name)! };
          if (e.operator === '=') return { type: 'variables_set', fields: { VAR }, inputs: { VALUE: { block: this.value(e.right) } } };
          if (e.operator === '+=') {
            const numeric = e.right.type === 'Literal' && typeof e.right.value === 'number';
            return numeric
              ? { type: 'math_change', fields: { VAR }, inputs: { DELTA: { block: this.value(e.right) } } }
              : { type: 'text_append', fields: { VAR }, inputs: { TEXT: { block: this.value(e.right) } } };
          }
        }
        return null;
      }
      case 'IfStatement': {
        const inputs: Record<string, { block: State }> = {};
        let count = 0;
        let current: Statement | null | undefined = node;
        while (current && current.type === 'IfStatement') {
          if (current.consequent.type !== 'BlockStatement') return null;
          inputs[`IF${count}`] = { block: this.value(current.test) };
          const body = this.body(current.consequent);
          if (body) inputs[`DO${count}`] = { block: body };
          count++;
          current = current.alternate;
        }
        if (current) {
          if (current.type !== 'BlockStatement') return null;
          const body = this.body(current);
          if (body) inputs.ELSE = { block: body };
        }
        const extraState: Record<string, unknown> = {};
        if (count > 1) extraState.elseIfCount = count - 1;
        if (current) extraState.hasElse = true;
        return { type: 'controls_if', ...(count > 1 || current ? { extraState } : {}), inputs };
      }
      case 'WhileStatement': {
        if (node.body.type !== 'BlockStatement') return null;
        const body = this.body(node.body);
        return { type: 'controls_whileUntil', fields: { MODE: 'WHILE' }, inputs: { BOOL: { block: this.value(node.test) }, ...(body ? { DO: { block: body } } : {}) } };
      }
      case 'BreakStatement':
      case 'ContinueStatement':
        if (node.label) return null;
        return { type: 'controls_flow_statements', fields: { FLOW: node.type === 'BreakStatement' ? 'BREAK' : 'CONTINUE' } };
      default:
        return null;
    }
  }

  /** The statements inside braces as a stack, or null if there are none. */
  private body(block: { body: Statement[]; start: number; end: number }): State | null {
    return link(this.list(block.body, block.start + 1, block.end - 1));
  }

  /** `ServerEvents.recipes(event => { ... })`, with an optional target in front of the callback. */
  private event(call: AnyNode & { type: 'CallExpression' }): State | null {
    if (call.callee.type !== 'MemberExpression') return null;
    const name = this.memberName(call.callee);
    const known = name ? this.events.get(name) : undefined;
    if (!known) return null;
    const args = call.arguments;
    const callback = args[args.length - 1];
    if (args.length < 1 || args.length > 2 || callback.type !== 'ArrowFunctionExpression' || callback.async) return null;
    if (callback.params.length !== 1 || callback.params[0].type !== 'Identifier' || callback.body.type !== 'BlockStatement') return null;
    const param = callback.params[0].name;
    const state = eventState(known.group, known.event, param);
    const inputs: Record<string, { block: State }> = {};
    if (args.length === 2) {
      if (!state.target || args[0].type === 'SpreadElement') return null;
      const target = args[0];
      inputs.TARGET = {
        block:
          target.type === 'Literal' && typeof target.value === 'string'
            ? state.target === 'text'
              ? { type: 'text', fields: { TEXT: target.value } }
              : { type: ID, extraState: { kind: state.target }, fields: { ID: target.value } }
            : this.value(target),
      };
    }
    this.scopes.push({ param, eventClass: known.event.eventClass });
    try {
      const body = this.body(callback.body);
      if (body) inputs.DO = { block: body };
    } finally {
      this.scopes.pop();
    }
    return { type: EVENT, extraState: state, inputs };
  }

  /** A call the dump knows: a method of the event, a recipe type, or a global's method. */
  /** What a call is, by where it goes: the event, a global, a recipe type, or what a call gave back. */
  private stateOf(call: AnyNode & { type: 'CallExpression' }, scope: Scope | null | undefined): CallState | undefined {
    const callee = call.callee;
    if (callee.type !== 'MemberExpression' || callee.computed || callee.property.type !== 'Identifier' || call.optional) return undefined;
    const method = callee.property.name;
    const object = callee.object;
    if (object.type === 'Identifier' && scope && object.name === scope.param && scope.eventClass) return this.eventMethods.get(scope.eventClass)?.get(method);
    if (object.type === 'Identifier' && this.bindings.has(object.name) && !this.vars.has(object.name)) return this.bindingMethods.get(object.name)?.get(method);
    if (object.type === 'CallExpression') {
      const inner = this.stateOf(object, scope);
      const cls = inner ? returnClass(inner, object.arguments.length) : null;
      return cls ? this.objectMethods.get(cls)?.get(method) : undefined;
    }
    if (scope && object.type === 'MemberExpression' && !object.computed && object.property.type === 'Identifier') {
      // event.recipes.<mod>.<type>(...)
      const recipes = object.object;
      if (
        recipes.type === 'MemberExpression' &&
        !recipes.computed &&
        recipes.property.type === 'Identifier' &&
        recipes.property.name === 'recipes' &&
        recipes.object.type === 'Identifier' &&
        recipes.object.name === scope.param
      ) {
        return this.recipes.get(`${object.property.name}.${method}`);
      }
    }
    return undefined;
  }

  private call(call: AnyNode & { type: 'CallExpression' }, asValue: boolean): State | null {
    const callee = call.callee;
    if (callee.type !== 'MemberExpression' || callee.computed || callee.property.type !== 'Identifier' || call.optional) return null;
    const scope = this.scopes[this.scopes.length - 1];
    let state = this.stateOf(call, scope);
    const object = callee.object;
    let receiver: State | null | undefined;
    if (object.type === 'Identifier' && scope && object.name === scope.param) receiver = this.eventVar(scope.param);
    else if (object.type === 'Identifier' && this.bindings.has(object.name) && !this.vars.has(object.name)) receiver = { type: GLOBAL, extraState: { name: object.name } };
    // A chain: the call before it is the value this one goes to.
    else if (object.type === 'CallExpression') receiver = this.call(object, true);
    else if (scope && object.type === 'MemberExpression') receiver = this.eventVar(scope.param);
    if (!state || !receiver) return null;
    // A call that gives something back may stand alone or be used as a value (in a chain).
    if (state.value !== asValue) {
      if (asValue && state.overloads.every((o) => o.returns === 'void')) return null;
      state = { ...state, value: asValue };
    }
    if (call.arguments.some((a) => a.type === 'SpreadElement')) return null;
    const overload = state.overloads.findIndex((o) => o.params.length === call.arguments.length);
    if (overload < 0) return null;
    const params = state.overloads[overload].params;
    // A chain's receiver is a real block (it has blocks inside); the event or a global stays a shadow.
    const inputs: Record<string, { block?: State; shadow?: State }> = { OBJ: object.type === 'CallExpression' ? { block: receiver } : { shadow: receiver } };
    call.arguments.forEach((arg, i) => (inputs[`P${i}`] = { block: this.value(arg as Expression, params[i].type) }));
    return {
      type: CALL,
      extraState: state,
      ...(state.overloads.length > 1 ? { fields: { OVERLOAD: String(overload) } } : {}),
      inputs,
    };
  }

  private eventVar(name: string): State {
    return name === 'event' ? { type: EVENT_VAR } : { type: EVENT_VAR, extraState: { name } };
  }

  // ------------------------------------------------------------ values

  /** A value block; anything unknown becomes a code value with the original text. */
  private value(node: Expression, javaType?: string): State {
    return this.knownValue(node, javaType) ?? { type: CODE_VALUE, fields: { CODE: this.text(node.start, node.end) } };
  }

  private knownValue(node: Expression, javaType?: string): State | null {
    switch (node.type) {
      case 'Literal': {
        const v = node.value;
        if (typeof v === 'string') {
          const idState = javaType ? pickKindOf(javaType) : null;
          return idState ? { type: ID, extraState: idState, fields: { ID: v } } : { type: 'text', fields: { TEXT: v } };
        }
        if (typeof v === 'number') return { type: 'math_number', fields: { NUM: v } };
        if (typeof v === 'boolean') return { type: 'logic_boolean', fields: { BOOL: v ? 'TRUE' : 'FALSE' } };
        if (v === null && !node.regex) return { type: 'logic_null' };
        return null;
      }
      case 'Identifier': {
        const scope = this.scopes[this.scopes.length - 1];
        if (this.vars.has(node.name)) return { type: 'variables_get', fields: { VAR: { id: this.vars.get(node.name)! } } };
        if (scope && node.name === scope.param) return this.eventVar(node.name);
        if (this.bindings.has(node.name)) return { type: GLOBAL, extraState: { name: node.name } };
        return null;
      }
      case 'BinaryExpression': {
        if (node.left.type === 'PrivateIdentifier') return null;
        if (ARITHMETIC[node.operator]) {
          return { type: 'math_arithmetic', fields: { OP: ARITHMETIC[node.operator] }, inputs: { A: { block: this.value(node.left) }, B: { block: this.value(node.right) } } };
        }
        if (COMPARE[node.operator]) {
          return { type: 'logic_compare', fields: { OP: COMPARE[node.operator] }, inputs: { A: { block: this.value(node.left) }, B: { block: this.value(node.right) } } };
        }
        if (node.operator === '%') {
          return { type: 'math_modulo', inputs: { DIVIDEND: { block: this.value(node.left) }, DIVISOR: { block: this.value(node.right) } } };
        }
        return null;
      }
      case 'LogicalExpression':
        if (node.operator === '??') return null;
        return {
          type: 'logic_operation',
          fields: { OP: node.operator === '&&' ? 'AND' : 'OR' },
          inputs: { A: { block: this.value(node.left) }, B: { block: this.value(node.right) } },
        };
      case 'UnaryExpression':
        if (node.operator === '!') return { type: 'logic_negate', inputs: { BOOL: { block: this.value(node.argument) } } };
        if (node.operator === '-' && node.argument.type === 'Literal' && typeof node.argument.value === 'number') {
          return { type: 'math_number', fields: { NUM: -node.argument.value } };
        }
        return null;
      case 'ConditionalExpression':
        return {
          type: 'logic_ternary',
          inputs: { IF: { block: this.value(node.test) }, THEN: { block: this.value(node.consequent) }, ELSE: { block: this.value(node.alternate) } },
        };
      case 'ArrayExpression': {
        if (node.elements.some((e) => !e || e.type === 'SpreadElement')) return null;
        const inputs: Record<string, { block: State }> = {};
        node.elements.forEach((e, i) => (inputs[`ADD${i}`] = { block: this.value(e as Expression) }));
        return { type: 'lists_create_with', extraState: { itemCount: node.elements.length }, inputs };
      }
      case 'CallExpression':
        return this.call(node, true);
      case 'MemberExpression': {
        // event.player for getPlayer()
        const scope = this.scopes[this.scopes.length - 1];
        if (!scope?.eventClass || node.computed || node.property.type !== 'Identifier') return null;
        if (node.object.type !== 'Identifier' || node.object.name !== scope.param) return null;
        const property = node.property.name;
        const state = [...(this.eventMethods.get(scope.eventClass)?.values() ?? [])].find((s) => s.property === property && s.value);
        if (!state || state.overloads[0].params.length !== 0) return null;
        return { type: CALL, extraState: state, ...(state.overloads.length > 1 ? { fields: { OVERLOAD: '0' } } : {}), inputs: { OBJ: { shadow: this.eventVar(scope.param) } } };
      }
      default:
        return null;
    }
  }

  // ------------------------------------------------------------ checks and text

  /** Whether the block writes code with the same syntax tree as the statement. */
  private sameCode(state: State, node: Node): boolean {
    const ws = this.check!;
    let block: Blockly.Block | null = null;
    try {
      block = Blockly.serialization.blocks.append(state, ws, { recordUndo: false });
      javascriptGenerator.init(ws);
      const generated = javascriptGenerator.blockToCode(block);
      const text = Array.isArray(generated) ? generated[0] : generated;
      const again = parse(text, OPTIONS).body;
      return again.length === 1 && shape(again[0]) === shape(node);
    } catch {
      return false;
    } finally {
      block?.dispose(false);
    }
  }

  private memberName(member: AnyNode & { type: 'MemberExpression' }): string | null {
    if (member.computed || member.object.type !== 'Identifier' || member.property.type !== 'Identifier') return null;
    return `${member.object.name}.${member.property.name}`;
  }

  private commentsIn(from: number, to: number): Comment[] {
    return this.comments.filter((c) => c.start >= from && c.end <= to);
  }

  /** Length of what follows a statement on its line: spaces and a line comment. */
  private sameLine(end: number): number {
    return this.code.slice(end).match(/^[ \t]*(?:\/\/[^\n]*)?/)![0].length;
  }

  /** Blank lines between two positions, as a block's gap. */
  private blankLines(from: number, to: number): number {
    const between = this.code.slice(from, to);
    const lines = between.split('\n').length - 1;
    return Math.max(0, lines - 1);
  }

  /**
   * Source text for a code block. Lines after the first lose the indentation of the line the
   * text starts on, because the block is indented again where it is written back.
   */
  private text(start: number, end: number): string {
    const lineStart = this.code.lastIndexOf('\n', start - 1) + 1;
    const indent = this.code.slice(lineStart, start).match(/^[ \t]*/)![0].length;
    const lines = this.code.slice(start, end).replace(/\s+$/, '').split('\n');
    return lines.map((line, i) => (i === 0 ? line : line.replace(new RegExp(`^[ \\t]{0,${indent}}`), ''))).join('\n');
  }
}
