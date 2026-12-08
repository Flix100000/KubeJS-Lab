// Blocks generated from the dump (layer 2): the events of the running game, the methods of their
// event objects and of the global bindings, and id blocks that open the picker.
//
// Every block carries what it needs to draw itself in its extra state (signatures, names), so a
// saved layout still works when the dump is not loaded yet.

import * as Blockly from 'blockly/core';
import { javascriptGenerator, Order } from 'blockly/javascript';
import { itemIcon } from '../api';
import { kindOfType, registryOfKind } from '../context';
import { t } from '../i18n.svelte';
import type { Pick, PickKind } from '../Picker.svelte';
import { targetKind } from '../wiki/examples';
import {
  methodsOf,
  loadClassIndex,
  loadEvents,
  loadRecipes,
  shortName,
  shortType,
  type Binding,
  type EventEntry,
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
  pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
  /**
   * Opens the form for a recipe (server scripts) or a `create` call (startup scripts). `target` is
   * the first argument of the event around it, e.g. `item` for StartupEvents.registry('item', ...).
   */
  recipeForm?: (code: string, receiver: string, target: string | null, eventName: string | null) => Promise<string | null>;
  /** Set by the block editor: edits a recipe block with the form. */
  editRecipe?: (block: Blockly.Block) => void;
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
export function pickKindOf(type: string): IdState | null {
  const kind = kindOfType(type);
  if (!kind) return null;
  const registry = registryOfKind(kind);
  if (registry) return { kind: 'other', registry };
  return { kind: kind === 'ingredient' ? 'item' : (kind as PickKind) };
}

/** What an id block knows: the picker tab it opens, and the registry for the "other" tab. */
export interface IdState {
  kind: PickKind;
  registry?: string;
}

/** A block to put into an empty socket of this type, so the block is usable right away. */
function shadowFor(type: string): Blockly.serialization.blocks.State | null {
  const idState = pickKindOf(type);
  if (idState) return { type: ID, extraState: idState, fields: { ID: '' } };
  if (NUMBER.test(type)) return { type: 'math_number', fields: { NUM: 0 } };
  if (BOOLEAN.test(type)) return { type: 'logic_boolean', fields: { BOOL: 'TRUE' } };
  if (STRING.test(type)) return { type: 'text', fields: { TEXT: '' } };
  return null;
}

// ---------------------------------------------------------------- methods

export interface Overload {
  params: { name?: string; type: string }[];
  returns: string;
  varargs: boolean;
}

export interface CallState {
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
  /** The class the method was found on: what a builder method returning its own type gives back. */
  ownerClass?: string;
}

/** Getters read as values; everything else is something the script does. */
function isValue(name: string, overloads: MethodEntry[], statics: boolean): boolean {
  if (overloads.every((m) => m.returns === 'void')) return false;
  if (statics) return true;
  return /^(get|is|has|can)[A-Z]/.test(name) || overloads.every((m) => m.params.length === 0);
}

function callStates(owner: string, methods: Map<string, MethodEntry[]>, receiver: string, statics: boolean, ownerClass?: string): Map<string, CallState> {
  const out = new Map<string, CallState>();
  for (const [name, overloads] of methods) {
    out.set(name, {
      owner,
      name,
      property: overloads.find((m) => m.params.length === 0 && m.property)?.property,
      overloads: overloads
        .slice()
        .sort((a, b) => a.params.length - b.params.length)
        .map((m) => ({ params: m.params, returns: m.returns, varargs: m.varargs })),
      value: isValue(name, overloads, statics),
      receiver,
      ownerClass,
    });
  }
  return out;
}

const callBlocks = (states: Iterable<CallState>, receiver: Blockly.serialization.blocks.State) =>
  [...states].map((state) => ({ kind: 'block', type: CALL, extraState: state, inputs: { OBJ: { shadow: receiver } } }));

/** Each lookup runs once per page; the toolbox and the code reader share it. */
const memo = new Map<string, Promise<unknown>>();
function once<T>(key: string, load: () => Promise<T>): Promise<T> {
  let promise = memo.get(key) as Promise<T> | undefined;
  if (!promise) {
    promise = load();
    promise.catch(() => memo.delete(key));
    memo.set(key, promise);
  }
  return promise;
}

/** The methods of an event object, by name. */
export const eventCalls = (eventClass: string) =>
  once(`event:${eventClass}`, async () => {
    const { owner, methods } = await methodsOf(eventClass, false);
    return callStates(owner, methods, 'event', false, eventClass);
  });

/**
 * The methods of an object a call gives back, e.g. what `event.addTableModifier(...)` returns, so
 * a chain like `.addLoot(...)` on it can be a block too.
 */
export const objectCalls = (className: string) =>
  once(`object:${className}`, async () => {
    if (className.startsWith(RECIPE_RESULT)) return recipeObjectCalls(className);
    const { owner, methods } = await methodsOf(className, false);
    return callStates(owner, methods, 'object', false, className);
  });

/** What a recipe call gives back, per recipe type: `recipe:minecraft:smelting`. */
const RECIPE_RESULT = 'recipe:';
const KUBE_RECIPE = 'dev.latvian.mods.kubejs.recipe.KubeRecipe';

/**
 * The methods of a recipe a script just made: KubeJS' own (`.id(...)`, `.merge(...)`) and the
 * functions of its type's schema (`.xp(...)`, `.cookingTime(...)`). Both give the recipe back.
 */
async function recipeObjectCalls(className: string): Promise<Map<string, CallState>> {
  const typeId = className.slice(RECIPE_RESULT.length);
  const type = (await loadRecipes()).flatMap((ns) => ns.types).find((tp) => tp.id === typeId);
  const { methods } = await methodsOf(KUBE_RECIPE, false).catch(() => ({ methods: new Map<string, MethodEntry[]>() }));
  const out = callStates(typeId, methods, 'object', false, className);
  for (const state of out.values()) {
    state.overloads = state.overloads.map((o) => (o.returns.replace(/<.*$/, '') === KUBE_RECIPE ? { ...o, returns: className } : o));
  }
  const keys = new Map((type?.keys ?? []).map((key) => [key.names[0], key]));
  // Each key's setters (`.xp(2)` for the key xp), and the schema's own functions.
  const setters = new Map<string, RecipeKey | undefined>();
  for (const key of type?.keys ?? []) for (const fn of key.functions ?? []) setters.set(fn, key);
  for (const fn of type?.functions ?? []) if (!setters.has(fn)) setters.set(fn, keys.get(fn));
  for (const [fn, key] of setters) {
    if (out.has(fn)) continue;
    out.set(fn, {
      owner: typeId,
      name: fn,
      overloads: [{ params: [{ name: fn, type: key ? componentType(key) : 'java.lang.Object' }], returns: className, varargs: false }],
      value: false,
      receiver: 'object',
      ownerClass: className,
    });
  }
  return out;
}

/** The class a call gives back for this many arguments, without generics; null for none or plain values. */
export function returnClass(state: CallState, argCount: number): string | null {
  const overload = state.overloads.find((o) => o.params.length === argCount);
  let type = overload?.returns.replace(/<.*$/, '').replace(/\[\]$/, '');
  // A bare type variable (`A`, `T`) on a builder: it gives back its own kind, as fluent builders do.
  if (type && /^[A-Z][A-Za-z0-9_]*$/.test(type) && state.ownerClass) type = state.ownerClass.replace(/<.*$/, '');
  if (type?.startsWith(RECIPE_RESULT)) return type;
  if (!type || type === 'void' || !type.includes('.') || /^java\.lang\.(String|Object|Boolean|Integer|Long|Double|Float|Number)$/.test(type)) return null;
  return type;
}

/** The methods of a global binding: static ones for a class, instance ones for an object. */
export const bindingCalls = (binding: Binding) =>
  once(`binding:${binding.name}`, async () => {
    const statics = binding.kind === 'class';
    const { owner, methods } = await methodsOf(binding.type!, statics);
    return callStates(owner, methods, binding.name, statics, binding.type);
  });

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

/**
 * Every recipe type the game knows, as `event.recipes.<mod>.<type>(...)`, one overload per
 * constructor. Keyed `<mod>.<type>`, grouped by mod.
 */
export const recipeCalls = () =>
  once('recipes', async () => {
    const out = new Map<string, CallState>();
    for (const namespace of await loadRecipes()) {
      for (const type of namespace.types) {
        if (type.hidden || type.constructors.length === 0) continue;
        const path = type.id.split(':')[1];
        const keys = new Map(type.keys.map((key) => [key.names[0], key]));
        out.set(`${namespace.name}.${path}`, {
          owner: type.id,
          name: `recipes.${namespace.name}.${path}`,
          overloads: type.constructors.map((names) => ({
            params: names.map((name) => ({ name, type: keys.has(name) ? componentType(keys.get(name)!) : 'java.lang.Object' })),
            // The recipe it makes, so `.id(...)` or `.xp(...)` after it can be blocks too.
            returns: `${RECIPE_RESULT}${type.id}`,
            varargs: false,
          })),
          value: false,
          receiver: 'event',
        });
      }
    }
    return out;
  });

async function recipeBlocks(receiver: Blockly.serialization.blocks.State): Promise<object[]> {
  const out: object[] = [];
  let mod = '';
  for (const [key, state] of await recipeCalls()) {
    const namespace = key.split('.')[0];
    if (namespace !== mod) {
      mod = namespace;
      out.push({ kind: 'label', text: t('blocks.recipes', { mod }) });
    }
    out.push(...callBlocks([state], receiver));
  }
  return out;
}

// ---------------------------------------------------------------- block types

export type StatefulBlock<S> = Blockly.Block & { kjs?: S };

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

/** Event methods the tag and tooltip forms can show. */
const FORM_METHODS: Record<string, string[]> = {
  'ServerEvents.tags': ['add', 'remove', 'removeAll', 'removeAllTagsFrom'],
  'ItemEvents.modifyTooltips': ['add'],
  'ItemEvents.tooltip': ['add'],
  'ItemEvents.modification': ['modify'],
  'BlockEvents.modification': ['modify'],
};

/** The event block around a block, as `ServerEvents.tags`. */
function surroundingEvent(block: Blockly.Block): string | null {
  for (let parent = block.getSurroundParent(); parent; parent = parent.getSurroundParent()) {
    if (parent.type !== EVENT) continue;
    const state = (parent as StatefulBlock<EventState>).kjs;
    return state ? `${state.group}.${state.name}` : null;
  }
  return null;
}

function defineCall(context: () => ApiContext | null) {
  Blockly.Blocks[CALL] = {
    customContextMenu(this: StatefulBlock<CallState>, options: Blockly.ContextMenuRegistry.LegacyContextMenuOption[]) {
      const ctx = context();
      if (!this.kjs || !ctx?.editRecipe || this.isInFlyout) return;
      if (!this.kjs.name.startsWith('recipes.') && !(FORM_METHODS[surroundingEvent(this) ?? '']?.includes(this.kjs.name) ?? false)) return;
      options.unshift({ text: t('blocks.menu.recipeForm'), enabled: true, callback: () => ctx.editRecipe?.(this) });
    },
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
      // A getter reads as the property the code uses: `.player`, not `.getPlayer`.
      const asProperty = state.property && state.overloads.length === 1 && state.overloads[0].params.length === 0;
      const head = this.appendDummyInput('HEAD').appendField(`.${asProperty ? state.property : state.name}`);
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

export interface EventState {
  group: string;
  name: string;
  /** The callback's parameter, `event` unless the script named it otherwise. */
  param?: string;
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
    return `${state.group}.${state.name}(${args}${state.param ?? 'event'} => {\n${body}})\n`;
  };

  Blockly.Blocks[EVENT_VAR] = {
    init(this: StatefulBlock<{ name: string }>) {
      this.appendDummyInput().appendField(new Blockly.FieldLabel('event'), 'NAME');
      this.setOutput(true);
      this.setColour(EVENT_COLOUR);
      this.setTooltip(() => t('blocks.eventVar.tooltip'));
    },
    // Named like the callback's parameter, which a script may call `e` or anything else.
    saveExtraState(this: StatefulBlock<{ name: string }>) {
      return this.kjs ?? null;
    },
    loadExtraState(this: StatefulBlock<{ name: string }>, state: { name: string }) {
      this.kjs = state;
      this.setFieldValue(state.name, 'NAME');
    },
  };
  javascriptGenerator.forBlock[EVENT_VAR] = (block) => [(block as StatefulBlock<{ name: string }>).kjs?.name ?? 'event', Order.ATOMIC];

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

export const SEARCH_ICON =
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
    init(this: StatefulBlock<IdState>) {
      this.setOutput(true, 'String');
      this.setColour(ID_COLOUR);
      this.setTooltip(() => t('blocks.id.tooltip'));
    },
    saveExtraState(this: StatefulBlock<IdState>) {
      return this.kjs ?? null;
    },
    loadExtraState(this: StatefulBlock<IdState>, state: IdState) {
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
        ctx.pick(state.kind, state.registry).then((pick) => {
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
  defineCall(context);
  defineEvent();
  defineId(context);
}

// ---------------------------------------------------------------- toolbox

const EVENT_METHODS = 'KJS_EVENT_METHODS';
const bindingKey = (name: string) => `KJS_BINDING_${name}`;

/** How an event block describes an event of the dump. */
export function eventState(group: string, event: EventEntry, param?: string): EventState {
  const kind = event.target ? targetKind(event.target) : null;
  return {
    group,
    name: event.name,
    param: param && param !== 'event' ? param : undefined,
    eventClass: event.eventClass,
    target: kind === null ? undefined : kind === 'id' || kind === 'text' || kind === 'other' ? 'text' : kind,
    targetRequired: event.targetRequired,
  };
}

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
      contents: group.events.map((event) => ({ kind: 'block', type: EVENT, extraState: eventState(group.name, event) })),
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
    // One section per event class and parameter name: a script may call it `e` instead of `event`.
    const sections = new Map<string, { eventClass: string; param: string; label: string }>();
    for (const block of ws.getBlocksByType(EVENT, false) as StatefulBlock<EventState>[]) {
      const state = block.kjs;
      if (!state?.eventClass) continue;
      const param = state.param ?? 'event';
      const key = `${state.eventClass} ${param}`;
      if (!sections.has(key)) sections.set(key, { eventClass: state.eventClass, param, label: `${state.group}.${state.name}` });
    }
    if (sections.size === 0) return [{ kind: 'label', text: t('blocks.methods.none') }];
    return [...sections.entries()].flatMap(([key, { eventClass, param, label }]) =>
      cached(key, async () => {
        const receiver = param === 'event' ? { type: EVENT_VAR } : { type: EVENT_VAR, extraState: { name: param } };
        const calls = await eventCalls(eventClass);
        const recipes = /RecipesKubeEvent$/.test(eventClass) ? await recipeBlocks(receiver) : [];
        return [{ kind: 'label', text: label }, ...callBlocks(calls.values(), receiver), ...recipes];
      }),
    ) as Blockly.utils.toolbox.FlyoutItemInfoArray;
  });

  for (const binding of ctx.bindings) {
    workspace.registerToolboxCategoryCallback(bindingKey(binding.name), () =>
      cached(`binding:${binding.name}`, async () => {
        const calls = await bindingCalls(binding);
        if (calls.size === 0) return [{ kind: 'label', text: t('blocks.methods.empty') }];
        return callBlocks(calls.values(), { type: GLOBAL, extraState: { name: binding.name } });
      }) as Blockly.utils.toolbox.FlyoutItemInfoArray,
    );
  }
}
