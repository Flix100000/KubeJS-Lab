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
import { parse } from 'acorn';
import { t } from '../i18n.svelte';
import { apiCategories, defineApiBlocks, registerApiCallbacks, type ApiContext } from './api';

const CODE = 'kjs_code';
const CODE_VALUE = 'kjs_code_value';
const CODE_COLOUR = '#5b6770';

let ready = false;

function setUp() {
  if (ready) return;
  ready = true;
  registerFieldMultilineInput();

  // Layer 0: anything the other blocks cannot say. Its text goes into the file as it is.
  Blockly.Blocks[CODE] = {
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
    // Blank lines that stood before this statement in the file, so a round trip keeps them.
    const gap = Number(block.data ?? 0) || 0;
    const text = block.getFieldValue('CODE') as string;
    return '\n'.repeat(gap) + (text.endsWith('\n') ? text : `${text}\n`);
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

const theme = () =>
  Blockly.Theme.defineTheme('kjseditor-dark', {
    name: 'kjseditor-dark',
    base: Blockly.Themes.Classic,
    componentStyles: {
      workspaceBackgroundColour: '#1e1e1e',
      toolboxBackgroundColour: '#252526',
      toolboxForegroundColour: '#d4d4d4',
      flyoutBackgroundColour: '#2d2d2d',
      flyoutForegroundColour: '#d4d4d4',
      flyoutOpacity: 1,
      scrollbarColour: '#555555',
      scrollbarOpacity: 0.6,
      insertionMarkerColour: '#ffffff',
      insertionMarkerOpacity: 0.3,
      cursorColour: '#4fc1ff',
    },
    fontStyle: { family: 'system-ui, "Segoe UI", sans-serif', size: 11 },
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
      ...(api ? [...apiCategories(api), { kind: 'sep' }] : []),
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
    ],
  } as Blockly.utils.toolbox.ToolboxDefinition;
}

/** Splits a script into one raw code block per top-level statement, keeping comments and gaps. */
function codeToState(code: string): object {
  const blocks: { type: string; data?: string; fields: { CODE: string } }[] = [];
  const push = (text: string, gap: number) => blocks.push({ type: CODE, data: gap ? String(gap) : undefined, fields: { CODE: text } });
  let statements: { start: number; end: number }[];
  try {
    statements = parse(code, { ecmaVersion: 'latest', sourceType: 'script', allowReturnOutsideFunction: true }).body;
  } catch {
    // Not valid JavaScript (yet): keep it whole rather than guess.
    statements = [];
  }
  if (statements.length === 0) {
    if (code.trim()) push(code.replace(/\s+$/, ''), 0);
  } else {
    let from = 0;
    statements.forEach((statement, i) => {
      // Comments before a statement belong to it; the last one also takes what follows it.
      // A comment on the same line after the statement stays with it.
      const sameLine = code.slice(statement.end).match(/^[ \t]*(?:\/\/[^\n]*)?/)![0].length;
      const to = i === statements.length - 1 ? code.length : statement.end + sameLine;
      const slice = code.slice(from, to);
      const leading = slice.match(/^\s*/)![0];
      push(slice.slice(leading.length).replace(/\s+$/, ''), i === 0 ? 0 : Math.max(0, leading.split('\n').length - 2));
      from = to;
    });
  }
  if (blocks.length === 0) return { blocks: { languageVersion: 0, blocks: [] } };
  // One stack, so the code keeps its order.
  type Serialized = { type: string; data?: string; fields: { CODE: string }; x?: number; y?: number; next?: { block: Serialized } };
  const stack: Serialized = { ...blocks[0], x: 20, y: 20 };
  let tail: Serialized = stack;
  for (const block of blocks.slice(1)) {
    const next: Serialized = { ...block };
    tail.next = { block: next };
    tail = next;
  }
  return { blocks: { languageVersion: 0, blocks: [stack] } };
}

export interface BlockEditor {
  /** Builds the blocks: from a saved layout if there is one, else from the code. */
  load(code: string, state?: object): void;
  /** The current blocks, to come back to them later. */
  state(): object;
  code(): string;
  /** Rebuilds the toolbox and block texts after a language switch. */
  relabel(lang: 'en' | 'de'): void;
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
  let loading = false;

  function inject() {
    const ws = Blockly.inject(host, {
      toolbox: toolbox(api),
      theme: theme(),
      renderer: 'thrasos',
      trashcan: true,
      sounds: false,
      move: { scrollbars: true, drag: true, wheel: true },
      zoom: { controls: true, wheel: false, pinch: true, startScale: 0.9 },
      grid: { spacing: 24, length: 2, colour: '#2b2b2b', snap: true },
    });
    ws.addChangeListener((event) => {
      if (loading || event.isUiEvent) return;
      onchange(generate());
    });
    if (api) registerApiCallbacks(ws, api);
    return ws;
  }

  function generate() {
    return javascriptGenerator.workspaceToCode(workspace);
  }

  function load(code: string, state?: object) {
    loading = true;
    try {
      Blockly.serialization.workspaces.load(state ?? codeToState(code), workspace);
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
      load('', saved);
    },
    resize: () => Blockly.svgResize(workspace),
    dispose: () => workspace.dispose(),
  };
}
