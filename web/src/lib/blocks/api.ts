// Blocks generated from the dump (layer 2): the events of the running game, the methods of their
// event objects and of the global bindings, and id blocks that open the picker.
//
// Every block carries what it needs to draw itself in its extra state (signatures, names), so a
// saved layout still works when the dump is not loaded yet.

import * as Blockly from 'blockly/core';
import { javascriptGenerator, Order } from 'blockly/javascript';
import { itemIcon } from '../api';
import { kindOfType } from '../context';
import { t } from '../i18n.svelte';
import type { Pick, PickKind } from '../Picker.svelte';
import { targetKind } from '../wiki/examples';
import {
  loadClass,
  loadClassIndex,
  loadEvents,
  loadRecipes,
  shortName,
  shortType,
  type Binding,
  type EventGroup,
  type MethodEntry,
  type RecipeKey,
  type ScriptType,
} from '../wiki/data';

export const EVENT = 'kjs_event';
export const EVENT_VAR = 'kjs_event_var';
export const CALL = 'kjs_call';
export const GLOBAL = 'kjs_global';
export const ID = 'kjs_id';

const EVENT_COLOUR = '#a0662c';
const CALL_COLOUR = '#3d6fa3';
const GLOBAL_COLOUR = '#5c4f9e';
const ID_COLOUR = '#4e8a3a';

/** What the block editor needs from the app and the dump for one file. */
export interface ApiContext {
  scriptType: ScriptType;
  groups: EventGroup[];
  bindings: Binding[];
  /** Opens the app's picker; resolves with the choice, or null if it was closed. */
  pick: (kind: PickKind) => Promise<Pick | null>;
}

/** Loads the parts of the dump the toolbox is built from. */
export async function loadApi(scriptType: ScriptType, pick: ApiContext['pick']): Promise<ApiContext> {
  const [groups, index] = await Promise.all([loadEvents(), loadClassIndex()]);
  return {
    scriptType,
    pick,
    groups: groups
      .map((group) => ({ ...group, events: group.events.filter((event) => event.scriptTypes.includes(scriptType)) }))
      .filter((group) => group.events.length > 0),
    bindings: index.bindings.filter((binding) => binding.scriptTypes.includes(scriptType) && binding.kind !== 'value' && binding.type),
  };
}

// ---------------------------------------------------------------- Java types

const NUMBER = /^(int|long|float|double|short|byte|java\.lang\.(Integer|Long|Float|Double|Short|Byte|Number))$/;
const BOOLEAN = /^(boolean|java\.lang\.Boolean)$/;
const STRING = /^java\.lang\.(String|CharSequence)$/;

/** Which Blockly values fit a Java type; null = anything (Rhino converts a lot by itself). */
function checkFor(type: string): string[] | null {
  if (NUMBER.test(type)) return ['Number'];
  if (BOOLEAN.test(type)) return ['Boolean'];
  if (STRING.test(type)) return ['String'];
  return null;
}

/** The picker tab for a Java type that KubeJS builds from an id string, if any. */
function pickKindOf(type: string): PickKind | null {
  const kind = kindOfType(type);
  if (!kind) return null;
  return kind === 'ingredient' ? 'item' : (kind as PickKind);
}

/** A block to put into an empty socket of this type, so the block is usable right away. */
function shadowFor(type: string): Blockly.serialization.blocks.State | null {
  const kind = pickKindOf(type);
  if (kind) return { type: ID, extraState: { kind }, fields: { ID: '' } };
  if (NUMBER.test(type)) return { type: 'math_number', fields: { NUM: 0 } };
  if (BOOLEAN.test(type)) return { type: 'logic_boolean', fields: { BOOL: 'TRUE' } };
  if (STRING.test(type)) return { type: 'text', fields: { TEXT: '' } };
  return null;
}

// ---------------------------------------------------------------- methods

interface Overload {
  params: { name?: string; type: string }[];
  returns: string;
  varargs: boolean;
}

interface CallState {
  /** Short owner class, for the tooltip. */
  owner: string;
  name: string;
  /** Bean name, e.g. `player` for getPlayer(): read as `event.player`. */
  property?: string;
  overloads: Overload[];
  /** Used as a value (has an output) rather than as a statement. */
  value: boolean;
  /** What the call goes to when nothing is plugged in, e.g. `event` or `console`. */
  receiver: string;
}

const OBJECT_METHODS = new Set(['equals', 'hashCode', 'toString', 'getClass', 'wait', 'notify', 'notifyAll']);

/** Methods of a class and everything it extends, grouped by name; instance or static ones. */
async function methodsOf(className: string, statics: boolean): Promise<{ owner: string; methods: Map<string, MethodEntry[]> }> {
  const methods = new Map<string, MethodEntry[]>();
  const seen = new Set<string>();
  const queue = [className];
  while (queue.length > 0) {
    const name = queue.shift()!.replace(/<.*$/, '');
    if (seen.has(name) || name === 'java.lang.Object') continue;
    seen.add(name);
    const entry = await loadClass(name).catch(() => undefined);
    if (!entry) continue;
    for (const method of entry.methods) {
      if (method.isStatic !== statics || OBJECT_METHODS.has(method.name)) continue;
      const list = methods.get(method.name) ?? [];
      const signature = method.params.map((p) => p.type).join(',');
      if (!list.some((m) => m.params.map((p) => p.type).join(',') === signature)) list.push(method);
      methods.set(method.name, list);
    }
    // Static methods belong to the class itself; instance ones are inherited.
    if (!statics) {
      if (entry.superclass) queue.push(entry.superclass);
      queue.push(...entry.interfaces);
    }
  }
  return { owner: shortName(className), methods: new Map([...methods.entries()].sort(([a], [b]) => a.localeCompare(b))) };
}

/** Getters read as values; everything else is something the script does. */
function isValue(name: string, overloads: MethodEntry[], statics: boolean): boolean {
  if (overloads.every((m) => m.returns === 'void')) return false;
  if (statics) return true;
  return /^(get|is|has|can)[A-Z]/.test(name) || overloads.every((m) => m.params.length === 0);
}

function callBlocks(owner: string, methods: Map<string, MethodEntry[]>, receiver: Blockly.serialization.blocks.State, receiverText: string, statics: boolean) {
  return [...methods.entries()].map(([name, overloads]) => {
    const state: CallState = {
      owner,
      name,
      property: overloads.find((m) => m.params.length === 0 && m.property)?.property,
      overloads: overloads
        .slice()
        .sort((a, b) => a.params.length - b.params.length)
        .map((m) => ({ params: m.params, returns: m.returns, varargs: m.varargs })),
      value: isValue(name, overloads, statics),
      receiver: receiverText,
    };
    return { kind: 'block', type: CALL, extraState: state, inputs: { OBJ: { shadow: receiver } } };
  });
}

// ---------------------------------------------------------------- recipes

/** A Java-like type for a recipe component, so its socket gets the right picker or check. */
function componentType(key: RecipeKey): string {
  const c = key.component;
  if (c.includes('fluid')) return 'net.neoforged.neoforge.fluids.FluidStack';
  if (c.includes('ingredient')) return 'net.minecraft.world.item.crafting.Ingredient';
  if (c.includes('item_stack') || c === 'item' || c.endsWith(':item')) return 'net.minecraft.world.item.ItemStack';
  if (c.includes('block')) return 'net.minecraft.world.level.block.Block';
  if (/^(ticks|int|long)/.test(c)) return 'int';
  if (/^(float|double)/.test(c)) return 'double';
  if (c.startsWith('boolean')) return 'boolean';
  if (c.startsWith('string') && !c.endsWith('[]')) return 'java.lang.String';
  return key.type ?? c;
}

/** Every recipe type the game knows, as `event.recipes.<mod>.<type>(...)`, one overload per constructor. */
async function recipeBlocks(): Promise<object[]> {
  const namespaces = await loadRecipes();
  const out: object[] = [];
  for (const namespace of namespaces) {
    const types = namespace.types.filter((type) => !type.hidden && type.constructors.length > 0);
    if (types.length === 0) continue;
    out.push({ kind: 'label', text: t('blocks.recipes', { mod: namespace.name }) });
    for (const type of types) {
      const path = type.id.split(':')[1];
      const keys = new Map(type.keys.map((key) => [key.names[0], key]));
      const state: CallState = {
        owner: type.id,
        name: `recipes.${namespace.name}.${path}`,
        overloads: type.constructors.map((names) => ({
          params: names.map((name) => ({ name, type: keys.has(name) ? componentType(keys.get(name)!) : 'java.lang.Object' })),
          returns: 'void',
          varargs: false,
        })),
        value: false,
        receiver: 'event',
      };
      out.push({ kind: 'block', type: CALL, extraState: state, inputs: { OBJ: { shadow: { type: EVENT_VAR } } } });
    }
  }
  return out;
}

// ---------------------------------------------------------------- block types

type StatefulBlock<S> = Blockly.Block & { kjs?: S };

/** Replaces the inputs from `from` on, keeping what was plugged in where it still fits. */
function rebuildParams(block: Blockly.Block, overload: Overload) {
  const old: (Blockly.Block | null)[] = [];
  for (let i = 0; block.getInput(`P${i}`); i++) {
    const target = block.getInput(`P${i}`)!.connection?.targetBlock() ?? null;
    if (target && !target.isShadow()) {
      target.unplug();
      old.push(target);
    } else old.push(null);
    block.removeInput(`P${i}`);
  }
  overload.params.forEach((param, i) => {
    const label = param.name && !/^arg\d+$/.test(param.name) ? param.name : shortType(param.type);
    const input = block.appendValueInput(`P${i}`).setCheck(checkFor(param.type)).appendField(overload.varargs && i === overload.params.length - 1 ? `${label}…` : label);
    const shadow = shadowFor(param.type);
    if (shadow) input.connection?.setShadowState(shadow);
    const kept = old[i];
    if (kept && input.connection && kept.outputConnection) {
      try {
        input.connection.connect(kept.outputConnection);
      } catch {
        // Does not fit the new type: it stays on the canvas, unplugged.
      }
    }
  });
  // Inline keeps the receiver on the left, where the code reads it.
  block.setInputsInline(true);
}

function signature(state: CallState, overload: Overload): string {
  const params = overload.params.map((p) => `${p.name && !/^arg\d+$/.test(p.name) ? `${p.name}: ` : ''}${shortType(p.type)}`);
  return `${state.owner}.${state.name}(${params.join(', ')}) → ${shortType(overload.returns)}`;
}

function defineCall() {
  Blockly.Blocks[CALL] = {
    init(this: StatefulBlock<CallState>) {
      this.setColour(CALL_COLOUR);
      this.setTooltip(() => {
        const state = this.kjs;
        if (!state) return '';
        return signature(state, state.overloads[Number(this.getFieldValue('OVERLOAD') ?? 0)] ?? state.overloads[0]);
      });
    },
    saveExtraState(this: StatefulBlock<CallState>) {
      return this.kjs ?? null;
    },
    loadExtraState(this: StatefulBlock<CallState>, state: CallState) {
      this.kjs = state;
      if (state.value) this.setOutput(true, checkFor(state.overloads[0]?.returns ?? ''));
      else {
        this.setPreviousStatement(true);
        this.setNextStatement(true);
      }
      this.appendValueInput('OBJ');
      const head = this.appendDummyInput('HEAD').appendField(`.${state.name}`);
      if (state.overloads.length > 1) {
        const options = state.overloads.map((o, i): [string, string] => [
          `(${o.params.map((p) => shortType(p.type)).join(', ')})`,
          String(i),
        ]);
        const block = this;
        head.appendField(
          new Blockly.FieldDropdown(options, function (this: Blockly.FieldDropdown, value: string) {
            const overload = block.kjs?.overloads[Number(value)];
            if (overload) rebuildParams(block, overload);
            return value;
          }),
          'OVERLOAD',
        );
      }
      rebuildParams(this, state.overloads[0] ?? { params: [], returns: 'void', varargs: false });
    },
  };

  javascriptGenerator.forBlock[CALL] = (block) => {
    const state = (block as StatefulBlock<CallState>).kjs!;
    const overload = state.overloads[Number(block.getFieldValue('OVERLOAD') ?? 0)] ?? state.overloads[0];
    const receiver = javascriptGenerator.valueToCode(block, 'OBJ', Order.MEMBER) || state.receiver;
    let code: string;
    if (overload.params.length === 0 && state.property) code = `${receiver}.${state.property}`;
    else {
      const args = overload.params.map((_, i) => javascriptGenerator.valueToCode(block, `P${i}`, Order.COMMA) || 'null');
      code = `${receiver}.${state.name}(${args.join(', ')})`;
    }
    return state.value ? [code, Order.FUNCTION_CALL] : `${code};\n`;
  };
}

interface EventState {
  group: string;
  name: string;
  /** What the optional first argument names; absent if the event takes none. */
  target?: PickKind | 'text';
  targetRequired?: boolean;
  eventClass?: string;
}

function defineEvent() {
  Blockly.Blocks[EVENT] = {
    init(this: StatefulBlock<EventState>) {
      this.setColour(EVENT_COLOUR);
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setTooltip(() => (this.kjs?.eventClass ? shortName(this.kjs.eventClass) : ''));
    },
    saveExtraState(this: StatefulBlock<EventState>) {
      return this.kjs ?? null;
    },
    loadExtraState(this: StatefulBlock<EventState>, state: EventState) {
      this.kjs = state;
      this.appendDummyInput('HEAD').appendField(`${state.group}.${state.name}`);
      if (state.target) {
        const input = this.appendValueInput('TARGET').appendField(state.targetRequired ? t('blocks.event.for') : t('blocks.event.forOptional'));
        input.connection?.setShadowState(
          state.target === 'text' ? { type: 'text', fields: { TEXT: '' } } : { type: ID, extraState: { kind: state.target }, fields: { ID: '' } },
        );
      }
      this.appendStatementInput('DO').appendField(t('blocks.event.do'));
    },
  };

  javascriptGenerator.forBlock[EVENT] = (block) => {
    const state = (block as StatefulBlock<EventState>).kjs!;
    const target = state.target ? javascriptGenerator.valueToCode(block, 'TARGET', Order.COMMA) : '';
    // An empty optional target means "every one": leave it out.
    const args = target && target !== "''" ? `${target}, ` : '';
    const body = javascriptGenerator.statementToCode(block, 'DO');
    return `${state.group}.${state.name}(${args}event => {\n${body}})\n`;
  };

  Blockly.Blocks[EVENT_VAR] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField('event');
      this.setOutput(true);
      this.setColour(EVENT_COLOUR);
      this.setTooltip(() => t('blocks.eventVar.tooltip'));
    },
  };
  javascriptGenerator.forBlock[EVENT_VAR] = () => ['event', Order.ATOMIC];

  Blockly.Blocks[GLOBAL] = {
    init(this: StatefulBlock<{ name: string }>) {
      this.setOutput(true);
      this.setColour(GLOBAL_COLOUR);
    },
    saveExtraState(this: StatefulBlock<{ name: string }>) {
      return this.kjs ?? null;
    },
    loadExtraState(this: StatefulBlock<{ name: string }>, state: { name: string }) {
      this.kjs = state;
      this.appendDummyInput().appendField(state.name);
    },
  };
  javascriptGenerator.forBlock[GLOBAL] = (block) => [(block as StatefulBlock<{ name: string }>).kjs!.name, Order.ATOMIC];
}

const SEARCH_ICON =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"><circle cx="6.5" cy="6.5" r="4.5" fill="none" stroke="#fff" stroke-width="2"/><path d="M10 10l4.5 4.5" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>',
  );
const BLANK = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"/>');

/** Ids show the item's picture where there is one. */
function iconFor(kind: PickKind, id: string): string {
  if (!id || id.startsWith('#') || id.startsWith('@')) return BLANK;
  return kind === 'item' || kind === 'block' ? itemIcon(id) : BLANK;
}

function defineId(context: () => ApiContext | null) {
  Blockly.Blocks[ID] = {
    init(this: StatefulBlock<{ kind: PickKind }>) {
      this.setOutput(true, 'String');
      this.setColour(ID_COLOUR);
      this.setTooltip(() => t('blocks.id.tooltip'));
    },
    saveExtraState(this: StatefulBlock<{ kind: PickKind }>) {
      return this.kjs ?? null;
    },
    loadExtraState(this: StatefulBlock<{ kind: PickKind }>, state: { kind: PickKind }) {
      this.kjs = state;
      const block = this;
      const icon = new Blockly.FieldImage(BLANK, 16, 16, '');
      const text = new Blockly.FieldTextInput('', (value: string) => {
        icon.setValue(iconFor(state.kind, value));
        return value;
      });
      const search = new Blockly.FieldImage(SEARCH_ICON, 14, 14, t('blocks.id.pick'), () => {
        const ctx = context();
        if (!ctx || block.isInFlyout) return;
        ctx.pick(state.kind).then((pick) => {
          if (pick && !block.isDisposed()) block.setFieldValue(pick.prefix + pick.id, 'ID');
        });
      });
      this.appendDummyInput().appendField(icon, 'ICON').appendField(text, 'ID').appendField(search, 'PICK');
    },
  };
  javascriptGenerator.forBlock[ID] = (block) => [javascriptGenerator.quote_(block.getFieldValue('ID') as string), Order.ATOMIC];
}

let defined = false;
/** Defines the block types once; `context` gives the current file's context to the id blocks. */
export function defineApiBlocks(context: () => ApiContext | null) {
  if (defined) return;
  defined = true;
  defineCall();
  defineEvent();
  defineId(context);
}

// ---------------------------------------------------------------- toolbox

const EVENT_METHODS = 'KJS_EVENT_METHODS';
const bindingKey = (name: string) => `KJS_BINDING_${name}`;

/** The categories that depend on the file: events and bindings of its script type. */
export function apiCategories(ctx: ApiContext): object[] {
  const events = {
    kind: 'category',
    name: t('blocks.cat.events'),
    colour: EVENT_COLOUR,
    contents: ctx.groups.map((group) => ({
      kind: 'category',
      name: group.name,
      colour: EVENT_COLOUR,
      contents: group.events.map((event) => {
        const kind = event.target ? targetKind(event.target) : null;
        const state: EventState = {
          group: group.name,
          name: event.name,
          eventClass: event.eventClass,
          target: kind === null ? undefined : kind === 'id' || kind === 'text' || kind === 'other' ? 'text' : kind,
          targetRequired: event.targetRequired,
        };
        return { kind: 'block', type: EVENT, extraState: state };
      }),
    })),
  };
  const globals = {
    kind: 'category',
    name: t('blocks.cat.globals'),
    colour: GLOBAL_COLOUR,
    contents: ctx.bindings
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((binding) => ({ kind: 'category', name: binding.name, colour: GLOBAL_COLOUR, custom: bindingKey(binding.name) })),
  };
  return [events, { kind: 'category', name: t('blocks.cat.eventMethods'), colour: CALL_COLOUR, custom: EVENT_METHODS }, globals];
}

/** Fills the categories that need classes from the server; they show "loading" until then. */
export function registerApiCallbacks(workspace: Blockly.WorkspaceSvg, ctx: ApiContext) {
  const cache = new Map<string, object[]>();
  const pending = new Set<string>();

  /** The flyout for a key, or a loading label while it is fetched in the background. */
  function cached(key: string, build: () => Promise<object[]>): object[] {
    const hit = cache.get(key);
    if (hit) return hit;
    if (!pending.has(key)) {
      pending.add(key);
      build()
        .catch(() => [{ kind: 'label', text: t('blocks.loadFailed') }])
        .then((items) => {
          cache.set(key, items);
          pending.delete(key);
          // The workspace may be gone by now (file closed, language switched).
          try {
            workspace.getToolbox()?.refreshSelection();
          } catch {
            // Nothing to refresh.
          }
        });
    }
    return [{ kind: 'label', text: t('blocks.loading') }];
  }

  workspace.registerToolboxCategoryCallback(EVENT_METHODS, (ws) => {
    const classes = new Map<string, string>();
    for (const block of ws.getBlocksByType(EVENT, false) as StatefulBlock<EventState>[]) {
      const state = block.kjs;
      if (state?.eventClass && !classes.has(state.eventClass)) classes.set(state.eventClass, `${state.group}.${state.name}`);
    }
    if (classes.size === 0) return [{ kind: 'label', text: t('blocks.methods.none') }];
    return [...classes.entries()].flatMap(([eventClass, label]) =>
      cached(eventClass, async () => {
        const { owner, methods } = await methodsOf(eventClass, false);
        const recipes = /RecipesKubeEvent$/.test(eventClass) ? await recipeBlocks() : [];
        return [{ kind: 'label', text: label }, ...callBlocks(owner, methods, { type: EVENT_VAR }, 'event', false), ...recipes];
      }),
    ) as Blockly.utils.toolbox.FlyoutItemInfoArray;
  });

  for (const binding of ctx.bindings) {
    workspace.registerToolboxCategoryCallback(bindingKey(binding.name), () =>
      cached(`binding:${binding.name}`, async () => {
        const statics = binding.kind === 'class';
        const { owner, methods } = await methodsOf(binding.type!, statics);
        const receiver = { type: GLOBAL, extraState: { name: binding.name } };
        if (methods.size === 0) return [{ kind: 'label', text: t('blocks.methods.empty') }];
        return callBlocks(owner, methods, receiver, binding.name, statics);
      }) as Blockly.utils.toolbox.FlyoutItemInfoArray,
    );
  }
}
