// The block editor (Blockly). Loaded only when someone opens the block view, since Blockly is big.
//
// Layers: 0 = a block that holds raw code, 1 = the language itself (logic, loops, math, text,
// lists, variables, functions). The file text stays the source of truth: the blocks are built
// from it and write it back.

import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import { javascriptGenerator, Order } from 'blockly/javascript';
import * as En from 'blockly/msg/en';
import * as De from 'blockly/msg/de';
import { FieldMultilineInput, registerFieldMultilineInput } from '@blockly/field-multilineinput';
import { t } from '../i18n.svelte';
import { apiCategories, defineApiBlocks, EVENT, ID, registerApiCallbacks, type ApiContext, type IdState, type StatefulBlock } from './api';
import type { Pick, PickKind } from '../Picker.svelte';
import { codeToBlocks, plainCode } from './fromCode';
import { CODE, CODE_VALUE } from './names';
import { defineRuleBlocks, ruleCategories } from './rules';

const CODE_COLOUR = '#5b6770';

let ready = false;

/** Code that looks like a recipe call: event.recipes.<mod>.<type>(...) or a shortcut like event.shaped(...). */
const RECIPE_CALL = /^\s*[A-Za-z_$][\w$]*\.(recipes\.[\w$]+\.[\w$]+|[\w$]+)\s*\(/;

/** The text target of the event block around a block, e.g. `item` in StartupEvents.registry('item', ...). */
function eventTarget(block: Blockly.Block): string | null {
  for (let parent = block.getSurroundParent(); parent; parent = parent.getSurroundParent()) {
    if (parent.type !== EVENT) continue;
    const target = parent.getInputTargetBlock('TARGET');
    const value = target?.getField('TEXT') ? target.getFieldValue('TEXT') : target?.getField('ID') ? target.getFieldValue('ID') : null;
    return typeof value === 'string' && value ? value : null;
  }
  return null;
}

/** The event block around a block, as `ServerEvents.tags`; null if there is none. */
function eventName(block: Blockly.Block): string | null {
  for (let parent = block.getSurroundParent(); parent; parent = parent.getSurroundParent()) {
    if (parent.type !== EVENT) continue;
    const state = (parent as StatefulBlock<{ group: string; name: string }>).kjs;
    return state ? `${state.group}.${state.name}` : null;
  }
  return null;
}

/** The parameter name of the event block around a block, `event` if there is none. */
function eventParam(block: Blockly.Block): string {
  for (let parent = block.getSurroundParent(); parent; parent = parent.getSurroundParent()) {
    if (parent.type === EVENT) return (parent as StatefulBlock<{ param?: string }>).kjs?.param ?? 'event';
  }
  return 'event';
}

function setUp() {
  if (ready) return;
  ready = true;
  registerFieldMultilineInput();
  defineRuleBlocks(() => currentApi);

  // Layer 0: anything the other blocks cannot say. Its text goes into the file as it is.
  Blockly.Blocks[CODE] = {
    // A recipe written as code (with chained calls or a shortcut like event.shaped) opens in the form too.
    customContextMenu(this: Blockly.Block, options: Blockly.ContextMenuRegistry.LegacyContextMenuOption[]) {
      const api = currentApi;
      const text = this.getFieldValue('CODE') as string;
      if (!api?.recipeForm || this.isInFlyout || !RECIPE_CALL.test(text)) return;
      options.unshift({
        text: t('blocks.menu.recipeForm'),
        enabled: true,
        callback: async () => {
          const next = await api.recipeForm!(text, eventParam(this), eventTarget(this), eventName(this));
          if (next !== null && !this.isDisposed()) this.setFieldValue(next, 'CODE');
        },
      });
    },
    init(this: Blockly.Block) {
      const field = new FieldMultilineInput('', undefined, { spellcheck: false });
      // Code lines should show whole, not cut off after 50 characters.
      field.maxDisplayLength = 160;
      this.appendDummyInput().appendField(field, 'CODE');
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setColour(CODE_COLOUR);
      this.setTooltip(() => t('blocks.code.tooltip'));
    },
  };
  Blockly.Blocks[CODE_VALUE] = {
    init(this: Blockly.Block) {
      const field = new Blockly.FieldTextInput('null', undefined, { spellcheck: false });
      field.maxDisplayLength = 160;
      this.appendDummyInput().appendField(field, 'CODE');
      this.setOutput(true);
      this.setColour(CODE_COLOUR);
      this.setTooltip(() => t('blocks.codeValue.tooltip'));
    },
  };

  javascriptGenerator.forBlock[CODE] = (block) => {
    const text = block.getFieldValue('CODE') as string;
    return text.endsWith('\n') ? text : `${text}\n`;
  };
  javascriptGenerator.forBlock[CODE_VALUE] = (block) => [block.getFieldValue('CODE') as string, Order.ATOMIC];

  readableCode();
}

/** Blockly's own JavaScript works everywhere; KubeJS runs modern JavaScript, so it can read better. */
function readableCode() {
  const gen = javascriptGenerator;
  const definitions = () => (gen as unknown as { definitions_: Record<string, string> }).definitions_;

  // let instead of var for the declared variables, one blank line after them instead of two.
  const init = gen.init.bind(gen);
  gen.init = (workspace) => {
    init(workspace);
    const defs = definitions();
    if (defs.variables) defs.variables = defs.variables.replace(/^var /, 'let ');
  };
  const finish = gen.finish.bind(gen);
  gen.finish = (code) => {
    const header = Object.values(definitions()).join('\n\n');
    const out = finish(code);
    return header && out.startsWith(`${header}\n\n\n`) ? `${header}\n\n${out.slice(header.length + 3)}` : out;
  };

  // Blank lines that stood before a statement in the file, so a round trip keeps them.
  const scrub = gen.scrub_.bind(gen);
  gen.scrub_ = (block, code, thisOnly) => {
    const out = scrub(block, code, thisOnly);
    const gap = block.outputConnection ? 0 : Number(block.data ?? 0) || 0;
    return '\n'.repeat(gap) + out;
  };
  // Notes become comment lines as they were written, not re-wrapped.
  gen.COMMENT_WRAP = 10000;

  // Strict comparison, as modern scripts write it.
  gen.forBlock.logic_compare = (block) => {
    const op = ({ EQ: '===', NEQ: '!==', LT: '<', LTE: '<=', GT: '>', GTE: '>=' } as Record<string, string>)[block.getFieldValue('OP')];
    const order = op === '===' || op === '!==' ? Order.EQUALITY : Order.RELATIONAL;
    return [`${gen.valueToCode(block, 'A', order) || '0'} ${op} ${gen.valueToCode(block, 'B', order) || '0'}`, order];
  };

  // "x += 1" rather than a type check around it.
  gen.forBlock.math_change = (block) => {
    const name = gen.getVariableName(block.getFieldValue('VAR'));
    return `${name} += ${gen.valueToCode(block, 'DELTA', Order.ASSIGNMENT) || '0'};\n`;
  };
  gen.forBlock.text_append = (block) => {
    const name = gen.getVariableName(block.getFieldValue('VAR'));
    return `${name} += ${gen.valueToCode(block, 'TEXT', Order.ASSIGNMENT) || "''"};\n`;
  };

  // Loop counters with let. Only the loop's own head is touched, never the code inside it.
  for (const type of ['controls_repeat_ext', 'controls_for', 'controls_forEach']) {
    const original = gen.forBlock[type];
    gen.forBlock[type] = (block, generator) => {
      const code = original.call(generator, block, generator) as string;
      const loop = code.indexOf('for (');
      if (loop < 0) return code;
      return code.slice(0, loop).replace(/^var /gm, 'let ') + code.slice(loop).replace(/^for \(var /, 'for (let ');
    };
  }
}

/** A token from app.css (Blockly takes colours as plain strings, not CSS variables). */
const token = (name: string, fallback: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

const theme = () =>
  Blockly.Theme.defineTheme('kjslab-geode', {
    name: 'kjslab-geode',
    base: Blockly.Themes.Classic,
    componentStyles: {
      workspaceBackgroundColour: token('--bg', '#17161c'),
      toolboxBackgroundColour: token('--bar', '#121116'),
      toolboxForegroundColour: token('--text', '#ece7dc'),
      flyoutBackgroundColour: token('--surface', '#1f1d26'),
      flyoutForegroundColour: token('--text', '#ece7dc'),
      flyoutOpacity: 0.97,
      scrollbarColour: token('--line-strong', '#3b3448'),
      scrollbarOpacity: 0.8,
      insertionMarkerColour: token('--brand', '#b18cff'),
      insertionMarkerOpacity: 0.4,
      cursorColour: token('--brand', '#b18cff'),
      selectedGlowColour: token('--brand', '#b18cff'),
    },
    fontStyle: { family: "'Figtree', system-ui, sans-serif", size: 11, weight: '600' },
  });

const category = (name: string, colour: string, types: string[]) => ({
  kind: 'category',
  name,
  colour,
  contents: types.map((type) => ({ kind: 'block', type })),
});

function toolbox(api: ApiContext | null): Blockly.utils.toolbox.ToolboxDefinition {
  return {
    kind: 'categoryToolbox',
    contents: [
      // Plain words first: rules for server scripts, where the rule events run.
      ...(api?.scriptType === 'server' ? [...ruleCategories(), { kind: 'sep' }] : []),
      category(t('blocks.cat.code'), CODE_COLOUR, [CODE, CODE_VALUE]),
      { kind: 'sep' },
      category(t('blocks.cat.logic'), '%{BKY_LOGIC_HUE}', ['controls_if', 'logic_compare', 'logic_operation', 'logic_negate', 'logic_boolean', 'logic_null', 'logic_ternary']),
      category(t('blocks.cat.loops'), '%{BKY_LOOPS_HUE}', ['controls_repeat_ext', 'controls_whileUntil', 'controls_for', 'controls_forEach', 'controls_flow_statements']),
      category(t('blocks.cat.math'), '%{BKY_MATH_HUE}', ['math_number', 'math_arithmetic', 'math_single', 'math_round', 'math_modulo', 'math_constrain', 'math_random_int', 'math_random_float']),
      category(t('blocks.cat.text'), '%{BKY_TEXTS_HUE}', ['text', 'text_join', 'text_append', 'text_length', 'text_isEmpty', 'text_indexOf', 'text_changeCase', 'text_trim']),
      category(t('blocks.cat.lists'), '%{BKY_LISTS_HUE}', ['lists_create_with', 'lists_repeat', 'lists_length', 'lists_isEmpty', 'lists_indexOf', 'lists_getIndex', 'lists_setIndex', 'lists_split', 'lists_sort']),
      { kind: 'sep' },
      { kind: 'category', name: t('blocks.cat.variables'), colour: '%{BKY_VARIABLES_HUE}', custom: 'VARIABLE' },
      { kind: 'category', name: t('blocks.cat.functions'), colour: '%{BKY_PROCEDURES_HUE}', custom: 'PROCEDURE' },
      // Every event, method and global of the dump, with their Java names: for people who know KubeJS.
      ...(api ? [{ kind: 'sep' }, { kind: 'category', name: t('blocks.cat.expert'), colour: '#4a5a6a', contents: apiCategories(api) }] : []),
    ],
  } as Blockly.utils.toolbox.ToolboxDefinition;
}

export interface BlockEditor {
  /** Builds the blocks: from a saved layout if there is one, else from the code. */
  load(code: string, state?: object): Promise<void>;
  /** The current blocks, to come back to them later. */
  state(): object;
  code(): string;
  /** Rebuilds the toolbox and block texts after a language switch. */
  relabel(lang: 'en' | 'de'): void;
  /**
   * Chooses what "insert id" fills (call it before opening the picker): returns the picker tab
   * for it, or null if a new id block will be added.
   */
  idKind(): IdState | null;
  /** Puts a picked id into the id or text block last selected, or adds an id block. */
  insertId(pick: Pick): void;
  resize(): void;
  dispose(): void;
}

/** Asks in the app's own dialog: resolves with the text, '' for a plain OK, or null. */
export type Ask = (message: string, value?: string) => Promise<string | null>;

/** The file open in the block view; id blocks use it to open the picker. */
let currentApi: ApiContext | null = null;

export function createBlockEditor(
  host: HTMLElement,
  lang: 'en' | 'de',
  api: ApiContext | null,
  ask: Ask,
  onchange: (code: string) => void,
): BlockEditor {
  setUp();
  defineApiBlocks(() => currentApi);
  currentApi = api;
  // Blockly asks for variable and function names with the browser's prompt otherwise.
  Blockly.dialog.setPrompt((message, value, callback) => void ask(message, value).then(callback));
  Blockly.dialog.setConfirm((message, callback) => void ask(message).then((result) => callback(result !== null)));
  Blockly.dialog.setAlert((message, callback) => void ask(message).then(() => callback?.()));
  Blockly.setLocale((lang === 'de' ? De : En) as unknown as { [key: string]: string });
  let workspace = inject();
  if (api) api.editRecipe = (block) => void editRecipe(block);
  let loading = false;
  let disposed = false;
  /** The code the blocks stand for right now; the file follows it only when it changes. */
  let shown = '';
  /**
   * The block "insert id" fills. Clicking the toolbar button takes the selection away from the
   * block first, so a block deselected a moment ago still counts.
   */
  let idBlock: Blockly.Block | null = null;
  let deselectedAt = 0;
  let selectedAt = 0;
  const STILL_SELECTED_MS = 3000;
  /** The block chosen when the picker opened. */
  let pending: Blockly.Block | null = null;

  /** An id or text block, or the first empty id socket of a block. */
  function idTargetOf(block: Blockly.Block): Blockly.Block | null {
    if (block.type === ID || block.type === 'text') return block;
    for (const input of block.inputList) {
      const target = input.connection?.targetBlock();
      if (target?.type === ID && !target.getFieldValue('ID')) return target;
    }
    return null;
  }

  function currentIdBlock(): Blockly.Block | null {
    const selected = Blockly.getSelected();
    if (selected instanceof Blockly.Block && selected.workspace === workspace) {
      const target = idTargetOf(selected);
      if (target) return target;
    }
    if (!idBlock || idBlock.isDisposed() || idBlock.workspace !== workspace) return null;
    if (deselectedAt && Date.now() - deselectedAt > STILL_SELECTED_MS) return null;
    return idBlock;
  }

  function inject() {
    const ws = Blockly.inject(host, {
      toolbox: toolbox(api),
      theme: theme(),
      renderer: 'thrasos',
      // Shipped with the editor (see vite.config.ts), never fetched from the internet.
      media: 'blockly-media/',
      trashcan: true,
      sounds: false,
      move: { scrollbars: true, drag: true, wheel: true },
      // Wheel scrolls, Ctrl+wheel (and a trackpad pinch) zooms, dragging the empty canvas moves it.
      zoom: { controls: true, wheel: true, pinch: true, startScale: 0.9, minScale: 0.3, maxScale: 2, scaleSpeed: 1.05 },
      grid: { spacing: 24, length: 2, colour: token('--line', '#2c2934'), snap: true },
    });
    ws.addChangeListener((event) => {
      if (event.type === Blockly.Events.SELECTED) {
        const id = (event as Blockly.Events.Selected).newElementId;
        const block = id ? ws.getBlockById(id) : null;
        if (block) {
          idBlock = idTargetOf(block);
          selectedAt = Date.now();
          deselectedAt = 0;
        } else if (Date.now() - selectedAt > 500) {
          // Editing a field deselects its block right after selecting it; that one does not count.
          deselectedAt = Date.now();
        }
      }
      if (loading || event.isUiEvent) return;
      // Events that change nothing in the code (a note resized, a block re-rendered after
      // loading) must not touch the file: only a real change marks it as unsaved.
      const code = generate();
      if (code === shown) return;
      shown = code;
      onchange(code);
    });
    if (api) registerApiCallbacks(ws, api);
    return ws;
  }

  function generate() {
    return javascriptGenerator.workspaceToCode(workspace);
  }

  /** Opens a recipe block in the form and puts the result in its place. */
  async function editRecipe(block: Blockly.Block) {
    if (!api?.recipeForm) return;
    javascriptGenerator.init(workspace);
    const generated = javascriptGenerator.blockToCode(block, true);
    const code = (Array.isArray(generated) ? generated[0] : generated).trim();
    const receiver = (block.getInputTargetBlock('OBJ') as StatefulBlock<{ name: string }> | null)?.kjs?.name ?? 'event';
    const next = await api.recipeForm(code, receiver, eventTarget(block), eventName(block));
    if (next === null || block.isDisposed()) return;
    // Read back like a file, inside the same event, so the call maps to a block again.
    const target = eventTarget(block);
    const event = eventName(block) ?? 'ServerEvents.recipes';
    const head = `${event}(${target ? `'${target.replace(/'/g, '')}', ` : ''}${receiver} => {`;
    const read = await codeToBlocks(`${head}\n${next}\n})\n`, api);
    const inner = read.blocks.blocks[0]?.inputs?.DO?.block as Blockly.serialization.blocks.State | undefined;
    if (!inner || block.isDisposed()) return;
    delete inner.next;
    replaceBlock(block as Blockly.BlockSvg, inner);
  }

  /** Swaps a statement block for a new one in the same spot of its stack, as one undo step. */
  function replaceBlock(old: Blockly.BlockSvg, state: Blockly.serialization.blocks.State) {
    Blockly.Events.setGroup(true);
    try {
      const parent = old.previousConnection?.targetConnection ?? null;
      const next = old.getNextBlock();
      const at = old.getRelativeToSurfaceXY();
      old.unplug(true);
      old.dispose(false);
      const added = Blockly.serialization.blocks.append(state, workspace) as Blockly.BlockSvg;
      if (parent && added.previousConnection) {
        parent.connect(added.previousConnection);
      } else {
        added.moveTo(at);
        if (next && added.nextConnection && next.previousConnection && !next.previousConnection.isConnected()) {
          added.nextConnection.connect(next.previousConnection);
        }
      }
      Blockly.common.setSelected(added);
    } finally {
      Blockly.Events.setGroup(false);
    }
  }

  /** Counts loads, so a slow conversion does not overwrite a newer one. */
  let loads = 0;
  async function load(code: string, state?: object) {
    const mine = ++loads;
    let blocks = state;
    if (!blocks) {
      try {
        blocks = await codeToBlocks(code, api);
      } catch (error) {
        console.warn('Reading the script into blocks failed, showing it as code blocks', error);
        blocks = plainCode(code);
      }
    }
    if (mine !== loads || disposed) return;
    loading = true;
    try {
      Blockly.serialization.workspaces.load(blocks, workspace);
      shown = generate();
    } finally {
      // Change events fire after the current task, so wait before listening again.
      setTimeout(() => (loading = false));
    }
  }

  return {
    load,
    state: () => Blockly.serialization.workspaces.save(workspace),
    code: generate,
    relabel(next) {
      const saved = Blockly.serialization.workspaces.save(workspace);
      Blockly.setLocale((next === 'de' ? De : En) as unknown as { [key: string]: string });
      workspace.dispose();
      workspace = inject();
      void load('', saved);
    },
    idKind() {
      // Taken now: picking may take longer than the block counts as still selected.
      const block = (pending = currentIdBlock());
      if (!block) return null;
      return block.type === ID ? ((block as StatefulBlock<IdState>).kjs ?? { kind: 'item' }) : { kind: 'item' };
    },
    insertId(pick) {
      const value = pick.prefix + pick.id;
      const block = pending && !pending.isDisposed() ? pending : null;
      pending = null;
      if (block) {
        block.setFieldValue(value, block.type === ID ? 'ID' : 'TEXT');
        return;
      }
      // Nothing to fill: a new id block where the view is, ready to be plugged in.
      const view = workspace.getMetricsManager().getViewMetrics(true);
      const added = Blockly.serialization.blocks.append(
        { type: ID, extraState: { kind: 'item' }, fields: { ID: value }, x: view.left + 40, y: view.top + 40 },
        workspace,
      );
      idBlock = added;
      deselectedAt = 0;
      Blockly.common.setSelected(added as Blockly.BlockSvg);
    },
    resize: () => Blockly.svgResize(workspace),
    dispose: () => {
      disposed = true;
      workspace.dispose();
    },
  };
}
