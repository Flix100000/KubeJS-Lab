<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { parse as acornParse } from 'acorn';
  import { installFocusNewRow } from './lib/focusNewRow';
  import { SvelteMap, SvelteSet } from 'svelte/reactivity';
  import {
    ApiError,
    isOffline,
    checkScript,
    createFile,
    getLootTable,
    createFolder,
    deleteEntry,
    fileHashes,
    getMe,
    getRecipeJson,
    hasToken,
    listFiles,
    listProblems,
    MISSING,
    move,
    readFile,
    reload,
    reportPresence,
    restoreFromTrash,
    writeFile,
    type FileEntry,
    type ScriptProblem,
    type SyntaxProblem,
    type TrashEntry,
    type Version,
  } from './lib/api';
  import BlockView from './lib/BlockView.svelte';
  import RecipeForm, { type RecipeFormRequest } from './lib/recipes/RecipeForm.svelte';
  import { loadCatalog, type RecipeCatalog } from './lib/recipes/catalog';
  import TeachSchemaForm, { type TeachSchemaRequest } from './lib/recipes/TeachSchemaForm.svelte';
  import ConfigForm, { type ConfigFormRequest } from './lib/data/ConfigForm.svelte';
  import { configPath } from './lib/data/kubejsconfig';
  import { buildKeys } from './lib/recipes/schemaGen';
  import { findAt, newCall, type RecipeCall } from './lib/recipes/model';
  import { callFromJson, customCall } from './lib/recipes/fromJson';
  import BuilderForm, { type BuilderFormRequest } from './lib/builders/BuilderForm.svelte';
  import TextureEditor, { type TextureRequest } from './lib/texture/TextureEditor.svelte';
  import { loadBuilderCatalog, readBuilderCall, type BuilderCatalog } from './lib/builders/catalog';
  import { builderAt } from './lib/builders/model';
  import CallForm, { type CallFormRequest } from './lib/forms/CallForm.svelte';
  import ModifyForm, { type ModifyFormRequest } from './lib/forms/ModifyForm.svelte';
  import { loadModifyCatalog, MODIFY_EVENTS, modifyAt, readModify, type ModifyCatalog, type ModifyKind } from './lib/forms/modify';
  import ChangePreview, { type ChangeRequest, type FileChange } from './lib/ChangePreview.svelte';
  import { spotAt, type CallSpot, type EventSpot } from './lib/forms/calls';
  import { mergeIntoEvent } from './lib/forms/mergeEvent';
  import { readTag, readTooltip } from './lib/forms/model';
  import LootForm, { type LootFormRequest } from './lib/loot/LootForm.svelte';
  import { lootIdOf, lootPathOf } from './lib/loot/model';
  import ConflictPanel from './lib/ConflictPanel.svelte';
  import ContextMenu, { type MenuItem } from './lib/ContextMenu.svelte';
  import Dialog, { type DialogRequest } from './lib/Dialog.svelte';
  import FileTree from './lib/FileTree.svelte';
  import { buildHref, openEditor, openObjects, openPack, openRecipes, openStart, openTags, openWiki, route } from './lib/wiki/route.svelte';
  import PackPage from './lib/pack/PackPage.svelte';
  import type { PackCard } from './lib/pack/scan';
  import HubPage from './lib/nav/HubPage.svelte';
  import FormDone from './lib/nav/FormDone.svelte';
  import ConnectionBanner, { type Connection } from './lib/nav/ConnectionBanner.svelte';
  import { beginPageTask, endPageTask, formMode } from './lib/nav/formMode.svelte';
  import BuildPage from './lib/nav/BuildPage.svelte';
  import TopBar, { type Crumb } from './lib/nav/TopBar.svelte';
  import AppMenu from './lib/nav/AppMenu.svelte';
  import Rail from './lib/nav/Rail.svelte';
  import RailStatus from './lib/nav/RailStatus.svelte';
  import EditorToolbar from './lib/EditorToolbar.svelte';
  import AreaBand from './lib/ui/AreaBand.svelte';
  import { railArea } from './lib/nav/rail';
  import { rail, setRailCollapsed } from './lib/nav/railState.svelte';
  import TaskSearch from './lib/nav/TaskSearch.svelte';
  import { eventName as targetEvent } from './lib/target/events';
  import { canStartTask, isTaskAvailable, pageText, pageTitle, START_GROUPS, taskTitle } from './lib/nav/tasks';
  import PageHeader from './lib/ui/PageHeader.svelte';
  import Splitter from './lib/ui/Splitter.svelte';
  import { layout, LAYOUT_DEFAULTS, setLayout, type Layout } from './lib/nav/layout.svelte';
  import { remember, type RecentEntry } from './lib/nav/recent.svelte';
  import ObjectsPage from './lib/objects/ObjectsPage.svelte';
  import TagBrowser from './lib/tags/TagBrowser.svelte';
  import SettingsDialog from './lib/SettingsDialog.svelte';
  import ConsolePanel from './lib/ConsolePanel.svelte';
  import ViewerForm, { type ViewerFormRequest } from './lib/forms/ViewerForm.svelte';
  import CreativeForm, { type CreativeFormRequest } from './lib/forms/CreativeForm.svelte';
  import { CREATIVE_EVENT, readCreative } from './lib/forms/creative';
  import DropsForm, { type DropsFormRequest } from './lib/forms/DropsForm.svelte';
  import { dropsAt, type DropsKind } from './lib/forms/drops';
  import SpawnForm, { type SpawnFormRequest } from './lib/forms/SpawnForm.svelte';
  import { spawnAt, type SpawnKind } from './lib/forms/spawn';
  import RuleForm, { type RuleFormRequest } from './lib/forms/RuleForm.svelte';
  import { newAction, newRule, ruleAt, type RuleCall, type TriggerId } from './lib/forms/rules';
  import SmallForm, { type SmallFormRequest } from './lib/forms/SmallForm.svelte';
  import TierForm, { type TierFormRequest } from './lib/forms/TierForm.svelte';
  import OreForm, { type OreFormRequest } from './lib/data/OreForm.svelte';
  import AdvancementForm, { type AdvancementFormRequest } from './lib/data/AdvancementForm.svelte';
  import DamageTypeForm, { type DamageTypeFormRequest } from './lib/data/DamageTypeForm.svelte';
  import { isOreScriptPath, oreIdOf, orePaths, oreScript, readOre, readOreScript } from './lib/data/ore';
  import BiomeForm, { type BiomeFormRequest } from './lib/data/BiomeForm.svelte';
  import PaintingForm, { type PaintingFormRequest } from './lib/data/PaintingForm.svelte';
  import SoundForm, { type SoundFormRequest } from './lib/data/SoundForm.svelte';
  import TrimForm, { type TrimFormRequest } from './lib/data/TrimForm.svelte';
  import { readTrim, trimIdOf, trimPath } from './lib/data/trim';
  import { langPath, paintingPath, PLACEABLE_PATH, readPainting } from './lib/data/painting';
  import { DISC_SCRIPT, readSound, songPath, soundsJsonPath } from './lib/data/sound';
  import { biomeChangeIdOf, biomeChangeKind, biomeChangePath, readBiomeChange } from './lib/data/biome';
  import { advancementIdOf, advancementPath, readAdvancement } from './lib/data/advancement';
  import { damageTypeIdOf, damageTypePath, readDamageType } from './lib/data/damageType';
  import { readTier, TIER_EVENT, tiersIn, VANILLA_TIERS } from './lib/forms/tier';
  import { ARMOR_TIER_EVENT, armorTiersIn, readArmorTier, VANILLA_ARMOR } from './lib/forms/armorTier';
  import ArmorTierForm, { type ArmorTierFormRequest } from './lib/forms/ArmorTierForm.svelte';
  import DebugLinesForm, { type DebugLinesFormRequest } from './lib/forms/DebugLinesForm.svelte';
  import LangForm, { type LangFormRequest } from './lib/forms/LangForm.svelte';
  import { langAt } from './lib/forms/lang';
  import { DEBUG_EVENTS, readDebugLines } from './lib/forms/debugLines';
  import { COMPOST_EVENT, readCompost, readReplace } from './lib/forms/small';
  import { readViewer, VIEWER_EVENTS, viewerEventOf } from './lib/forms/viewer';
  import { checkAgainstGame, forgetChecks } from './lib/checks';
  import { matchesChord, parseChord, settings, type Chord } from './lib/settings.svelte';
  import { setTypeChecks } from './lib/typings';
  import RecipeBrowser from './lib/recipes/RecipeBrowser.svelte';
  import { taskRunner } from './lib/wiki/TaskButton.svelte';
  import Wiki from './lib/wiki/Wiki.svelte';
  import { forgetReloadable, loadEvents, loadMeta, loadRecipeIds, type Meta } from './lib/wiki/data';
  import { eventExample } from './lib/wiki/examples';
  import HistoryPanel from './lib/HistoryPanel.svelte';
  import SearchPanel from './lib/SearchPanel.svelte';
  import TabBar from './lib/TabBar.svelte';
  import { fileTemplates } from './lib/templates';
  import { expectedKind, registryOfKind } from './lib/context';
  import { registerHover } from './lib/hover';
  import { registerFixes, rememberFixes } from './lib/fixes';
  import { registerSnippets } from './lib/snippets';
  import { insertId, registerIdCompletion, stringAt } from './lib/ids';
  import Picker, { pickKindFor, type Pick, type PickKind } from './lib/Picker.svelte';
  import ProblemsPanel, { type PanelProblem } from './lib/ProblemsPanel.svelte';
  import TrashDialog from './lib/TrashDialog.svelte';
  import ScriptOptions from './lib/ScriptOptions.svelte';
  import GameFilesDialog from './lib/GameFilesDialog.svelte';
  import ActivityDialog from './lib/ActivityDialog.svelte';
  import ShareDialog from './lib/share/ShareDialog.svelte';
  import AdvancementTreeDialog from './lib/data/AdvancementTreeDialog.svelte';
  import InspectPage from './lib/inspect/InspectPage.svelte';
  import { pageFocus } from './lib/nav/pageFocus.svelte';
  import { canReloadScriptsOnly } from './lib/reloadScope';
  import { minimalEdit } from './lib/scriptHeaders';
  import { formatTime, locale, t, toggleLang } from './lib/i18n.svelte';
  import { geodeTheme, languageFor, monaco } from './lib/monaco';
  import { canCreateIn, canWrite, type Me } from './lib/permissions';
  import { scriptTypeOf, useTypings } from './lib/typings';
  import { buildTree, isEditable, isPicture, type TreeNode } from './lib/tree';

  interface OpenFile {
    model: monaco.editor.ITextModel;
    savedVersion: number;
    /** Hash of the disk content the editor's text is based on; sent along with each save. */
    hash: string;
  }

  /** A file changed or deleted on disk while it had unsaved changes in the editor. */
  interface Conflict {
    /** null if the file was deleted. */
    diskText: string | null;
    diskHash: string;
  }

  /** How often open files are compared with the disk while the tab is visible. */
  const DISK_CHECK_MS = 5000;
  /** Pause after the last keystroke before a script is parsed for syntax errors. */
  const SYNTAX_CHECK_MS = 500;

  let entries = $state<FileEntry[]>([]);
  /** Why the file list could not be read: no right to it, or any other failure. */
  let filesFailed = $state<'denied' | 'failed' | null>(null);
  /** The files (no folders); one array per file list, so the main menu only rescans when it changes. */
  const filePaths = $derived(entries.filter((e) => !e.dir).map((e) => e.path));
  let current = $state<string | null>(null);
  let status = $state<{ error: boolean; text: string } | null>(null);
  let busy = $state(false);
  const dirty = new SvelteSet<string>();
  const conflicts = new SvelteMap<string, Conflict>();
  /** Counts saves, so a disk check that overlapped one throws its stale answer away. */
  let saves = 0;
  let checking = false;
  const openFiles = new Map<string, OpenFile>();

  let container: HTMLDivElement;
  let editor: monaco.editor.IStandaloneCodeEditor | undefined;

  const tree = $derived(buildTree(entries));

  let dialog = $state<DialogRequest | null>(null);
  let menu = $state<{ x: number; y: number; items: MenuItem[] } | null>(null);
  let historyOpen = $state(false);
  /** Open files in the order of their tabs. */
  let openOrder = $state<string[]>([]);
  let asideView = $state<'files' | 'search'>('files');
  /** Open scripts shown as blocks, with the code beside them. */
  const blockFiles = new SvelteSet<string>();
  let blockView = $state<BlockView>();
  const showBlocks = $derived(current !== null && blockFiles.has(current) && openFiles.has(current));
  const canShowBlocks = (path: string | null) => path !== null && path.endsWith('.js');
  function toggleBlocks() {
    if (!current) return;
    if (blockFiles.has(current)) blockFiles.delete(current);
    else blockFiles.add(current);
  }
  let pickerOpen = $state(false);
  /** The page the picker was opened on; it closes when the player goes to another one. */
  let pickerHash = '';
  let pickerKind = $state<PickKind>('item');
  let pickerRegistry = $state<string | undefined>(undefined);

  /** Opens the picker on the list that fits where the cursor is, e.g. blocks in BlockEvents.broken(''). */
  async function openPicker() {
    if (readOnly) return;
    // In the block view the id goes into the selected id block, not into the code beside it.
    if (showBlocks && blockView) {
      const view = blockView;
      const idState = view.idKind();
      const pick = await pickFor(idState?.kind ?? 'item', idState?.registry);
      if (pick) view.insertId(pick);
      return;
    }
    if (!editor) return;
    const model = editor.getModel();
    const position = editor.getPosition();
    let kind = null;
    if (model && position) {
      const string = stringAt(model.getLineContent(position.lineNumber), position.column);
      kind = await expectedKind(model, position, string?.start);
    }
    // Where the spot does not say what it expects, the tab from the settings.
    pickerKind = kind === null && settings.pickerTab !== 'auto' ? settings.pickerTab : pickKindFor(kind);
    pickerRegistry = registryOfKind(kind) ?? undefined;
    pickerForField = false;
    pickerHash = location.hash;
    pickerOpen = true;
  }
  /** Set while an id block waits for the picker: the pick goes there instead of into the code. */
  let pickerResolve: ((pick: Pick | null) => void) | null = null;
  /** Opens the picker; `registry` presets the registry of the "other" and "tag" tabs. */
  function pickFor(kind: PickKind, registry?: string): Promise<Pick | null> {
    pickerResolve?.(null);
    pickerKind = kind;
    pickerRegistry = registry;
    pickerForField = true;
    pickerHash = location.hash;
    pickerOpen = true;
    return new Promise((resolve) => {
      pickerResolve = (pick) => {
        // Picking an item counts as filling in the form (asks before leaving the page).
        if (pick && formMode.current === 'page') formMode.touched = true;
        resolve(pick);
      };
    });
  }
  /** The picker fills a form field (true) or inserts into the code at the cursor (false). */
  let pickerForField = $state(false);
  let recipeForm = $state<{ request: RecipeFormRequest; catalog: RecipeCatalog } | null>(null);
  /** Opens the recipe form; resolves with the recipe's code, or null if it was closed. */
  async function openRecipeForm(code: string | null, receiver: string, indent: string): Promise<string | null> {
    const catalog = await loadCatalog();
    const found = code ? findAt(code, 1, catalog.types, catalog.keyWidget).found : null;
    if (code && !found) {
      status = { error: true, text: t('recipe.form.notRecipe') };
      return null;
    }
    return new Promise((resolve) => {
      recipeForm = {
        catalog,
        request: {
          call: found?.call ?? null,
          receiver: found?.call.receiver ?? receiver,
          indent,
          resolve: (result) => {
            recipeForm = null;
            resolve(result);
          },
        },
      };
    });
  }

  /** Indentation for a new line of code at `line`: like the code above it, one deeper after `{`. */
  function indentAt(model: monaco.editor.ITextModel, line: number): string {
    const own = model.getLineContent(line);
    if (own.trim()) return own.match(/^\s*/)![0];
    for (let above = line - 1; above >= 1; above--) {
      const text = model.getLineContent(above);
      if (!text.trim()) continue;
      const base = text.match(/^\s*/)![0];
      return /[{(\[]\s*$/.test(text) ? `${base}  ` : base;
    }
    return '';
  }

  /** The recipe under the cursor in the form, or a new one at the cursor. */
  /** `initial`: a recipe to start a new one from (copy or override from the recipe browser). */
  /** Resolves to whether the form's code went into the file (false: cancelled or not opened). */
  async function recipeFormAtCursor(initial: RecipeCall | null = null): Promise<boolean> {
    if (!editor || formKind !== 'recipe' || showBlocks) return false;
    const model = editor.getModel();
    const position = editor.getPosition();
    if (!model || !position) return false;
    try {
      const catalog = await loadCatalog();
      const { found, receiver } = findAt(model.getValue(), model.getOffsetAt(position), catalog.types, catalog.keyWidget);
      const line = found ? model.getPositionAt(found.start).lineNumber : position.lineNumber;
      const indent = found ? model.getLineContent(line).match(/^\s*/)![0] : indentAt(model, line);
      // Outside a recipes event, the recipe gets one around it.
      const shape = (code: string) =>
        !found && receiver === null ? `ServerEvents.recipes(event => {\n  ${code.split('\n').join('\n  ')}\n})` : code;
      const replace = found ? { start: found.start, end: found.end } : null;
      const code = await new Promise<string | null>((resolve) => {
        recipeForm = {
          catalog,
          request: {
            call: found?.call ?? initial,
            receiver: receiver ?? 'event',
            // A new recipe is indented line by line when placed; only one written over an old call needs it.
            indent: found ? indent : '',
            confirm: confirmFor(model, replace, line, indent, shape),
            resolve: (result) => {
              recipeForm = null;
              resolve(result);
            },
          },
        };
      });
      if (code === null || model.isDisposed()) return false;
      placeCode(model, replace, line, indent, shape(code));
      return true;
    } catch (error) {
      showError(error);
      return false;
    }
  }
  let smallFormRequest = $state<SmallFormRequest | null>(null);

  /** Compost or replace at the cursor: the call there, a new one in the event, or a new event. */
  async function smallFormAtCursor(kind: 'compost' | 'replace', spot: { event: EventSpot | null; call: CallSpot | null }) {
    if (!editor) return;
    const model = editor.getModel();
    const position = editor.getPosition();
    if (!model || !position) return;
    const receiver = spot.event?.receiver ?? 'event';
    const read = spot.call ? (kind === 'compost' ? readCompost(spot.call, receiver) : readReplace(spot.call, receiver)) : null;
    if (spot.call && !read && kind === 'compost') status = { error: false, text: t('form.notReadable') };
    const line = read && spot.call ? model.getPositionAt(spot.call.start).lineNumber : position.lineNumber;
    const indent = read ? model.getLineContent(line).match(/^\s*/)![0] : indentAt(model, line);
    const replace = read && spot.call ? { start: spot.call.start, end: spot.call.end } : null;
    const code = await new Promise<string | null>((resolve) => {
      smallFormRequest = {
        ...(kind === 'compost' ? { kind, call: read as ReturnType<typeof readCompost> } : { kind, call: read as ReturnType<typeof readReplace> }),
        receiver,
        wrap: !spot.event,
        confirm: confirmFor(model, replace, line, indent),
        resolve: (result: string | null) => {
          smallFormRequest = null;
          resolve(result);
        },
      } as SmallFormRequest;
    });
    if (code === null || model.isDisposed()) return;
    placeCode(model, replace, line, indent, code);
  }

  let ruleFormRequest = $state<RuleFormRequest | null>(null);

  /** The rule form: the whole rule at the cursor, or a new one at the cursor's line. */
  async function ruleForm(found: ReturnType<typeof ruleAt>, trigger?: TriggerId, preset?: RuleCall) {
    if (!editor) return;
    const model = editor.getModel();
    const position = editor.getPosition();
    if (!model || !position) return;
    const replace = found ? { start: found.start, end: found.end } : null;
    const line = found ? model.getPositionAt(found.start).lineNumber : position.lineNumber;
    const indent = found ? model.getLineContent(line).match(/^\s*/)![0] : '';
    const code = await new Promise<string | null>((resolve) => {
      ruleFormRequest = {
        call: found?.call ?? null,
        trigger,
        preset,
        confirm: confirmFor(model, replace, line, indent),
        resolve: (result) => {
          ruleFormRequest = null;
          resolve(result);
        },
      };
    });
    if (code === null || model.isDisposed()) return;
    placeCode(model, replace, line, indent, code);
  }

  let spawnFormRequest = $state<SpawnFormRequest | null>(null);

  /** The spawn form: the whole spawn event at the cursor, or a new one at the cursor's line. */
  async function spawnForm(found: ReturnType<typeof spawnAt>, kind: SpawnKind) {
    if (!editor) return;
    const model = editor.getModel();
    const position = editor.getPosition();
    if (!model || !position) return;
    const replace = found ? { start: found.start, end: found.end } : null;
    const line = found ? model.getPositionAt(found.start).lineNumber : position.lineNumber;
    const indent = found ? model.getLineContent(line).match(/^\s*/)![0] : '';
    const code = await new Promise<string | null>((resolve) => {
      spawnFormRequest = {
        call: found?.call ?? null,
        kind,
        confirm: confirmFor(model, replace, line, indent),
        resolve: (result) => {
          spawnFormRequest = null;
          resolve(result);
        },
      };
    });
    if (code === null || model.isDisposed()) return;
    placeCode(model, replace, line, indent, code);
  }

  let dropsFormRequest = $state<DropsFormRequest | null>(null);

  /** The drops form: the whole drops event at the cursor, or a new one at the cursor's line. */
  async function dropsForm(found: ReturnType<typeof dropsAt>, kind: DropsKind) {
    if (!editor) return;
    const model = editor.getModel();
    const position = editor.getPosition();
    if (!model || !position) return;
    const replace = found ? { start: found.start, end: found.end } : null;
    const line = found ? model.getPositionAt(found.start).lineNumber : position.lineNumber;
    const indent = found ? model.getLineContent(line).match(/^\s*/)![0] : '';
    const code = await new Promise<string | null>((resolve) => {
      dropsFormRequest = {
        call: found?.call ?? null,
        kind,
        confirm: confirmFor(model, replace, line, indent),
        resolve: (result) => {
          dropsFormRequest = null;
          resolve(result);
        },
      };
    });
    if (code === null || model.isDisposed()) return;
    placeCode(model, replace, line, indent, code);
  }

  let creativeForm = $state<CreativeFormRequest | null>(null);

  /** Creative tabs at the cursor: the call there, a new one in the event, or a new event. */
  async function creativeFormAtCursor(spot: { event: EventSpot | null; call: CallSpot | null }) {
    if (!editor) return;
    const model = editor.getModel();
    const position = editor.getPosition();
    if (!model || !position) return;
    const receiver = spot.event?.receiver ?? 'event';
    const read = spot.call ? readCreative(spot.call, receiver, spot.event?.target ?? null) : null;
    if (spot.call && !read) status = { error: false, text: t('form.notReadable') };
    const line = read && spot.call ? model.getPositionAt(spot.call.start).lineNumber : position.lineNumber;
    const indent = read ? model.getLineContent(line).match(/^\s*/)![0] : indentAt(model, line);
    const replace = read && spot.call ? { start: spot.call.start, end: spot.call.end } : null;
    const code = await new Promise<string | null>((resolve) => {
      creativeForm = {
        call: read,
        tab: spot.event?.target ?? null,
        receiver,
        indent,
        wrap: !spot.event,
        confirm: confirmFor(model, replace, line, indent),
        resolve: (result) => {
          creativeForm = null;
          resolve(result);
        },
      };
    });
    if (code === null || model.isDisposed()) return;
    placeCode(model, replace, line, indent, code);
  }

  let viewerForm = $state<ViewerFormRequest | null>(null);

  /** The recipe viewer form at the cursor: the call there, a new one in the event, or a new event. */
  async function viewerFormAtCursor(spot: { event: EventSpot | null; call: CallSpot | null }) {
    if (!editor) return;
    const model = editor.getModel();
    const position = editor.getPosition();
    if (!model || !position) return;
    const event = spot.event ? viewerEventOf(spot.event.name, spot.event.target) : null;
    const action = event?.action ?? null;
    const receiver = spot.event?.receiver ?? 'event';
    const read = spot.call && event ? readViewer(spot.call, event.action, receiver, event.entryType, event.viewer) : null;
    if (spot.call && !read) status = { error: false, text: t('form.notReadable') };
    const line = read && spot.call ? model.getPositionAt(spot.call.start).lineNumber : position.lineNumber;
    const indent = read ? model.getLineContent(line).match(/^\s*/)![0] : indentAt(model, line);
    const replace = read && spot.call ? { start: spot.call.start, end: spot.call.end } : null;
    const call = read;
    const code = await new Promise<string | null>((resolve) => {
      viewerForm = {
        call,
        action,
        entryType: event?.entryType ?? null,
        receiver,
        indent,
        wrap: !spot.event,
        confirm: confirmFor(model, replace, line, indent),
        resolve: (result) => {
          viewerForm = null;
          resolve(result);
        },
      };
    });
    if (code === null || model.isDisposed()) return;
    placeCode(model, replace, line, indent, code);
  }

  /** A picture from the file tree in the texture editor. */
  let textureEdit = $state<TextureRequest | null>(null);
  let settingsOpen = $state(false);
  let consoleOpen = $state(false);

  /** A chord from the settings as a Monaco keybinding, or null if it cannot be one. */
  function keybinding(chord: Chord | null): number | null {
    if (!chord) return null;
    const name = /^[A-Z]$/.test(chord.key) ? `Key${chord.key}` : /^[0-9]$/.test(chord.key) ? `Digit${chord.key}` : chord.key;
    const code = (monaco.KeyCode as unknown as Record<string, number>)[name];
    if (code === undefined) return null;
    return (chord.ctrl ? monaco.KeyMod.CtrlCmd : 0) | (chord.shift ? monaco.KeyMod.Shift : 0) | (chord.alt ? monaco.KeyMod.Alt : 0) | code;
  }
  /** The rebindable editor shortcuts, registered again whenever the settings change them. */
  let keyBindings: monaco.IDisposable[] = [];
  function bindKeys() {
    if (!editor) return;
    keyBindings.forEach((d) => d.dispose());
    const keys = (text: string) => {
      const key = keybinding(parseChord(text));
      return key === null ? [] : [key];
    };
    keyBindings = [
      editor.addAction({
        id: 'kjslab.recipeForm',
        label: t('action.form.title'),
        keybindings: keys(settings.keyForm),
        contextMenuGroupId: 'navigation',
        contextMenuOrder: 0.5,
        run: () => void formAtCursor(),
      }),
      // Ctrl+Alt+I by default: Ctrl+Shift+I would open the browser's developer tools instead.
      editor.addAction({
        id: 'kjslab.insertId',
        label: t('action.insertId'),
        keybindings: keys(settings.keyPicker),
        contextMenuGroupId: 'navigation',
        contextMenuOrder: 0,
        run: () => void openPicker(),
      }),
      editor.addAction({ id: 'kjslab.saveReload', label: t('action.saveReload'), keybindings: keys(settings.keySaveReload), run: () => void saveAndReload() }),
      // Ctrl K is the search everywhere, here too: it wins over Monaco's Ctrl K chords
      // (commenting out still works with Ctrl /).
      editor.addAction({ id: 'kjslab.search', label: t('nav.search'), keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyK], run: () => void (searchOpen = true) }),
    ];
  }
  $effect(() => {
    void settings.keyForm;
    void settings.keyPicker;
    void settings.keySaveReload;
    bindKeys();
  });
  // Editor look and behaviour from the settings.
  /** Puts the editor settings into effect; also called once the editor exists. */
  function applyEditorSettings() {
    document.body.style.fontSize = `${settings.uiFontSize}px`;
    setTypeChecks(settings.typeChecks);
    const options: monaco.editor.IEditorOptions = {
      fontSize: settings.editorFontSize,
      wordWrap: settings.wordWrap ? 'on' : 'off',
      minimap: { enabled: settings.minimap },
      hover: { delay: settings.hoverDelay },
      quickSuggestionsDelay: settings.suggestDelay,
    };
    const tabSize = settings.tabSize;
    if (!editor) return;
    editor.updateOptions(options);
    for (const file of openFiles.values()) file.model.updateOptions({ tabSize, indentSize: tabSize });
  }
  // Every setting is read before the editor check, so the effect re-runs on each change.
  $effect(applyEditorSettings);
  // The search panel's shortcut works everywhere on the page, not only in the editor.
  $effect(() => {
    const chord = parseChord(settings.keySearch);
    const onKey = (event: KeyboardEvent) => {
      if (!matchesChord(event, chord)) return;
      event.preventDefault();
      openEditor();
      asideView = 'search';
      setTimeout(() => document.querySelector<HTMLInputElement>('.search-panel input, aside input')?.focus());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  let trashOpen = $state(false);
  let scriptOptionsOpen = $state(false);
  let gameFilesOpen = $state(false);
  let activityOpen = $state(false);
  let shareOpen = $state(false);

  /** The tree of the game's advancements, open while the player picks one in it. */
  let advTree = $state<{ resolve: (id: string | null) => void } | null>(null);
  const chooseAdvancementInTree = () =>
    new Promise<string | null>((resolve) => {
      advTree = {
        resolve: (id) => {
          advTree = null;
          resolve(id);
        },
      };
    });

  /** Other players' open files, as the server last told: path to names. */
  let others = $state<Record<string, string[]>>({});
  const colleagues = $derived(current ? (others[current] ?? []) : []);
  // Tells the server which file is open (every few seconds, so it can tell others) and learns who else has it.
  $effect(() => {
    if (!me || (!me.wiki && !me.read)) return;
    const path = away ? null : current;
    let stopped = false;
    const send = () =>
      reportPresence(path)
        .then((result) => {
          if (!stopped) others = result;
        })
        .catch(() => {});
    void send();
    const timer = setInterval(send, 10_000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  });

  /** A script file in one of the three script folders: the ones with header comments. */
  function hasScriptOptions(path: string | null): boolean {
    return path !== null && path.endsWith('.js') && scriptTypeOf(path) !== null;
  }

  /** Puts the new header lines into the open file as one edit (Ctrl+Z undoes it); saving is up to the player. */
  function applyScriptOptions(text: string) {
    const file = current ? openFiles.get(current) : undefined;
    if (!file) return;
    const edit = minimalEdit(file.model.getValue(), text);
    if (!edit) return;
    const from = file.model.getPositionAt(edit.start);
    const to = file.model.getPositionAt(edit.end);
    file.model.pushEditOperations([], [{ range: new monaco.Range(from.lineNumber, from.column, to.lineNumber, to.column), text: edit.text }], () => null);
  }
  let me = $state<Me | null>(null);
  const wikiAllowed = $derived(me !== null && (me.wiki || me.read));
  const inWiki = $derived(route.mode === 'wiki' && wikiAllowed);
  const inRecipes = $derived(route.mode === 'recipes' && wikiAllowed);
  const inTags = $derived(route.mode === 'tags' && wikiAllowed);
  const inObjects = $derived(route.mode === 'objects' && wikiAllowed);
  const inInspect = $derived(route.mode === 'inspect' && wikiAllowed);
  /**
   * A wiki, recipe or tag page for a player who may see none of them: a page that says so. Without
   * any right at all the server refuses even /api/me, so `me` stays empty and the refusal tells.
   */
  const inDenied = $derived((me !== null ? !wikiAllowed : filesFailed === 'denied') && ['wiki', 'recipes', 'tags', 'objects', 'inspect'].includes(route.mode));
  const inStart = $derived(route.mode === 'start');
  const inBuild = $derived(route.mode === 'build');
  const inPack = $derived(route.mode === 'pack');
  /** The editor's own views are hidden (but kept) while the wiki or the recipe browser is open. */
  const away = $derived(inStart || inBuild || inPack || inWiki || inRecipes || inTags || inObjects || inInspect || inDenied);

  let searchOpen = $state(false);

  // The rail shows only icons when the player folded it, and always below 1000 px.
  const narrowQuery = matchMedia('(max-width: 1000px)');
  let narrow = $state(narrowQuery.matches);
  $effect(() => {
    const onChange = () => (narrow = narrowQuery.matches);
    narrowQuery.addEventListener('change', onChange);
    return () => narrowQuery.removeEventListener('change', onChange);
  });
  const railIcons = $derived(rail.collapsed || narrow);

  /** The reload as the strip on top shows it; ok/error stay for a moment, then fade back. */
  let reloadProgress = $state<'idle' | 'running' | 'ok' | 'error'>('idle');
  let progressTimer: ReturnType<typeof setTimeout> | undefined;
  function showReloadResult(result: 'ok' | 'error') {
    reloadProgress = result;
    clearTimeout(progressTimer);
    progressTimer = setTimeout(() => (reloadProgress = 'idle'), 1400);
  }

  /** Where the player is, for the top bar: the main menu, then the area, then what is open in it. */
  const crumbs = $derived.by((): Crumb[] => {
    if (inBuild && route.id === PACK_EDIT) return [{ label: pageTitle('pack'), href: '#/pack' }, { label: taskTitle(PACK_EDIT) }];
    if (inBuild) return route.id ? [{ label: pageTitle('build'), href: '#/build' }, { label: taskTitle(route.id.split(':')[0]) }] : [{ label: pageTitle('build') }];
    if (inPack) return [{ label: pageTitle('pack') }];
    if (inRecipes) return [{ label: pageTitle('recipes') }];
    if (inTags) return [{ label: pageTitle('tags') }];
    if (inObjects) return [{ label: pageTitle('objects') }];
    if (inInspect) return [{ label: t('inspect.title') }];
    if (inWiki) return [{ label: pageTitle('wiki'), href: '#/wiki' }];
    if (inDenied) return [{ label: route.mode === 'inspect' ? t('inspect.title') : pageTitle(route.mode as 'recipes' | 'tags' | 'objects' | 'wiki') }];
    // The open file's name, folder and state are in the tool row above it.
    return [{ label: pageTitle('editor') }];
  });

  // Files worked on in the code editor go to "Continue" on the main menu, with the cursor line.
  $effect(() => {
    if (away || !current) return;
    const path = current;
    remember({ kind: 'file', path, line: editor?.getPosition()?.lineNumber });
    const sub = editor?.onDidChangeCursorPosition((e) => {
      if (current === path) rememberLine(path, e.position.lineNumber);
    });
    return () => sub?.dispose();
  });
  let lineTimer: ReturnType<typeof setTimeout> | undefined;
  /** The cursor line, written a moment after it stops moving. */
  function rememberLine(path: string, line: number) {
    clearTimeout(lineTimer);
    lineTimer = setTimeout(() => remember({ kind: 'file', path, line }), 800);
  }

  // The main menu's header line and recipe count: shown once loaded, nothing while loading.
  let hubMeta = $state<Meta | null>(null);
  let recipeCount = $state<number | null>(null);
  $effect(() => {
    if (!inStart || !me) return;
    if (!hubMeta) loadMeta().then((m) => (hubMeta = m)).catch(() => {});
    if (wikiAllowed && recipeCount === null) loadRecipeIds().then((r) => (recipeCount = r.length)).catch(() => {});
  });

  /** "Continue": a file at its line, or a fresh form of the same kind on the same file. */
  async function openRecent(entry: RecentEntry) {
    if (entry.kind === 'form' && entry.task) return startTask(entry.task);
    openEditor();
    await jumpTo({ path: entry.path, line: entry.line ?? 0 });
  }

  // ---- forms as pages
  const openForms = () =>
    [
      recipeForm, smallFormRequest, ruleFormRequest, spawnFormRequest, dropsFormRequest, creativeForm, viewerForm, callForm,
      builderForm, modifyForm, tierFormRequest, armorTierFormRequest, debugLinesForm, langFormRequest, teachForm, configForm, oreForm, advancementForm,
      damageTypeForm, biomeForm, paintingForm, soundForm, trimForm, lootForm,
    ].filter((f) => f !== null);
  const anyFormOpen = $derived(openForms().length > 0);
  const pageTaskIcon = $derived(formMode.task ? START_GROUPS.flatMap((g) => g.tasks).find((x) => x.id === formMode.task!.split(':')[0])?.icon : undefined);

  /** Closes whatever form is open as if it was cancelled. */
  function closeOpenForms() {
    for (const form of openForms() as unknown as Record<string, unknown>[]) {
      const request = (form.request ?? form) as { resolve?: (v: null) => void; close?: () => void };
      if (request.resolve) request.resolve(null);
      else request.close?.();
    }
  }

  // A form page whose form closed without saving was cancelled: back to where the player came from,
  // and an empty file made only for this form goes again.
  $effect(() => {
    if (formMode.current !== 'page' || !formMode.task) return;
    if (anyFormOpen) {
      formMode.opened = true;
      return;
    }
    if (!formMode.opened || formMode.saving || formMode.done) return;
    // Saving starts a moment after the form closes (the code is placed after its promise settles).
    const timer = setTimeout(() => {
      if (formMode.current === 'page' && formMode.opened && !formMode.saving && !formMode.done && openForms().length === 0) void cancelPageForm();
    }, 60);
    return () => clearTimeout(timer);
  });

  async function cancelPageForm() {
    const created = formMode.created;
    location.hash = formMode.from;
    endPageTask();
    await removeIfStillEmpty(created);
  }

  /** A file made only for a form page that was left without saving: it goes again while still empty. */
  async function removeIfStillEmpty(created: string | null) {
    if (!created || openFiles.get(created)?.model.getValue().trim() !== '' || dirty.has(created)) return;
    const neverSaved = openFiles.get(created)?.hash === MISSING;
    closeFile(created);
    if (neverSaved) return;
    try {
      await deleteEntry(created);
      await refreshFiles();
    } catch {
      // It stays as an empty file; nothing is lost.
    }
  }

  // Leaving a form page (main menu, back button …) asks first when something was filled in.
  let leaving = false;
  /** The task whose page the route has reached; before that, the old route is not a "leave". */
  let arrivedAt: string | null = null;
  $effect(() => {
    const task = formMode.task;
    if (!task || formMode.current !== 'page') return;
    const onForm = route.mode === 'build' && route.id === task;
    if (onForm) arrivedAt = task;
    if (onForm || leaving || arrivedAt !== task) return;
    if (formMode.done || !anyFormOpen) {
      endPageTask();
      return;
    }
    const target = location.hash;
    const created = formMode.created;
    if (!formMode.touched) {
      endPageTask();
      closeOpenForms();
      void removeIfStillEmpty(created);
      return;
    }
    leaving = true;
    location.hash = buildHref(task);
    void ask({ title: t('form.leave.title'), message: t('form.leave.message'), confirmLabel: t('form.leave.confirm'), danger: true }).then((answer) => {
      leaving = false;
      if (answer === null) return;
      endPageTask();
      closeOpenForms();
      void removeIfStillEmpty(created);
      location.hash = target;
    });
  });

  // Arriving at a form page without its form (page reload, a pasted link): start it.
  $effect(() => {
    if (route.mode !== 'build' || !route.id || !me) return;
    if (formMode.task === route.id) return;
    // The route lags behind a hash change made a moment ago (leaving after cancel): not a new arrival.
    if (location.hash !== buildHref(route.id)) return;
    void startTask(route.id);
  });

  // Closing the tab with a half-filled form page asks the browser's own question.
  $effect(() => {
    const onUnload = (event: BeforeUnloadEvent) => {
      if (formMode.current === 'page' && formMode.touched && !formMode.done && anyFormOpen) event.preventDefault();
    };
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  });

  // ---- resizable panels of the code editor
  let stageEl: HTMLDivElement | undefined = $state();
  let dragStart = 0;
  const startDrag = (key: keyof Layout) => () => (dragStart = layout[key]);
  const resetLayout = (key: keyof Layout) => () => setLayout(key, LAYOUT_DEFAULTS[key]);

  // Ctrl K opens the search anywhere; inside the code editor a Monaco action does it (see the editor's actions).
  $effect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'k') return;
      if ((event.target as HTMLElement | null)?.closest?.('.monaco-editor')) return;
      event.preventDefault();
      searchOpen = true;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  /** Where the recipe browser writes removals by default. */
  // Default target files, from the settings.
  const REMOVALS = $derived(settings.removalsFile);
  const NEW_RECIPES = $derived(settings.recipesFile);
  const TAG_CHANGES = $derived(settings.tagsFile);

  /**
   * Writes a whole small file straight to disk (lang entries, item models) after showing the change.
   * A file open with unsaved edits is left alone, so nothing typed there is lost.
   */
  async function writeWholeFiles(files: { path: string; content: string }[]): Promise<boolean> {
    if (files.length === 0) return true;
    for (const { path } of files) {
      const open = openFiles.get(path);
      if (open && open.model.getAlternativeVersionId() !== open.savedVersion) {
        status = { error: true, text: t(collected.includes(path) ? 'objects.onList' : 'objects.unsaved', { path }) };
        return false;
      }
    }
    const befores = await Promise.all(files.map(async (f) => (entries.some((e) => e.path === f.path) ? await readFile(f.path) : null)));
    const changes = files.map((f, i) => ({ path: f.path, before: befores[i]?.content ?? '', after: f.content }));
    if (!(await previewChange(changes[0].path, changes[0].before, changes[0].after, changes.slice(1), true))) return false;
    for (const [i, f] of files.entries()) {
      const before = befores[i];
      const hash = await writeFile(f.path, f.content, before?.hash ?? MISSING);
      // An open tab follows at once, so the editor does not report its own write as a change from outside.
      const open = openFiles.get(f.path);
      if (open) {
        open.model.setValue(f.content);
        open.savedVersion = open.model.getAlternativeVersionId();
        if (hash) open.hash = hash;
        dirty.delete(f.path);
      }
    }
    await refreshFiles();
    status = { error: false, text: t('status.saved', { path: files.map((f) => f.path).join(', ') }) };
    return true;
  }

  /**
   * Writes data files a form made (an ore is three files), all shown in one preview first. Files
   * open with unsaved edits stop it; open clean ones show the new text afterwards.
   */
  async function writeFilesTogether(files: { path: string; content: string }[]): Promise<boolean> {
    for (const f of files) {
      const open = openFiles.get(f.path);
      if (open && open.model.getAlternativeVersionId() !== open.savedVersion) {
        status = { error: true, text: t('objects.unsaved', { path: f.path }) };
        return false;
      }
    }
    const befores = await Promise.all(files.map(async (f) => (entries.some((e) => e.path === f.path) ? await readFile(f.path) : null)));
    const changes = files.map((f, i) => ({ path: f.path, before: befores[i]?.content ?? '', after: f.content }));
    if (!(await previewChange(changes[0].path, changes[0].before, changes[0].after, changes.slice(1), true))) return false;
    if (formMode.collect && formMode.current === 'page') {
      try {
        // Each file goes into an editor tab, unsaved; a new one only reaches the disk when saved.
        for (const f of files) {
          await openFile(f.path, true);
          openFiles.get(f.path)?.model.setValue(f.content);
        }
        await collectChange(files.map((f) => f.path));
        return true;
      } catch (error) {
        showError(error);
        return false;
      }
    }
    const pageTask = formMode.current === 'page' ? formMode.task : null;
    if (pageTask) formMode.saving = true;
    try {
    for (const [i, f] of files.entries()) {
      const before = befores[i];
      if (before && before.content === f.content) continue;
      const hash = await writeFile(f.path, f.content, before?.hash ?? MISSING);
      const open = openFiles.get(f.path);
      if (open) {
        open.model.setValue(f.content);
        open.savedVersion = open.model.getAlternativeVersionId();
        if (hash) open.hash = hash;
        dirty.delete(f.path);
      }
    }
    await refreshFiles();
    status = { error: false, text: t('status.saved', { path: files.map((f) => f.path).join(', ') }) };
    if (pageTask && formMode.task === pageTask) {
      formMode.done = { paths: files.map((f) => f.path) };
      remember({ kind: 'form', path: files[0].path, task: pageTask });
    }
    return true;
    } catch (error) {
      // The form stays open with what was typed; the player sees why and can try again or cancel.
      showError(error);
      return false;
    } finally {
      if (pageTask && formMode.task === pageTask && !formMode.done) formMode.saving = false;
    }
  }

  /** From the tag browser: the changes as a `ServerEvents.tags` block at the end of a server script. */
  async function addTagChanges(registry: string, lines: string[]) {
    if (lines.length === 0) return;
    const path = await ask({
      title: t('tags.writeTo.title'),
      message: t('tags.writeTo.message'),
      value: TAG_CHANGES,
      confirmLabel: t('tags.writeTo.ok'),
    });
    if (!path) return;
    try {
      const exists = entries.some((e) => e.path === path);
      const now = openFiles.get(path)?.model.getValue() ?? (exists ? (await readFile(path)).content : '');
      const lead = now.length > 0 && !now.endsWith('\n') ? '\n' : '';
      const added = `${lead}${now.trim() ? '\n' : ''}ServerEvents.tags('${registry}', event => {\n${lines.map((l) => `  ${l}`).join('\n')}\n})\n`;
      if (!(await previewChange(path, now, now + added))) return;
      openEditor();
      await openFile(path, true);
      const model = editor?.getModel();
      if (!editor || !model) return;
      const end = model.getFullModelRange().getEndPosition();
      editor.executeEdits('tag-browser', [{ range: new monaco.Range(end.lineNumber, end.column, end.lineNumber, end.column), text: added }]);
      editor.pushUndoStop();
      editor.revealLine(model.getLineCount());
      status = { error: false, text: t('status.tagsAdded', { path }) };
    } catch (error) {
      showError(error);
    }
  }

  /**
   * From the recipe browser: a new recipe, or a loaded one to copy or override, opened in the recipe
   * form at the end of a server script. An override removes the original first, then adds the
   * changed recipe under the same id. Recipes the form cannot show are written as JSON.
   */
  async function recipeFromBrowser(id: string | null, mode: 'override' | 'copy' | 'new') {
    const path = await ask({
      title: t('browser.editTo.title'),
      message: t('browser.editTo.message'),
      value: NEW_RECIPES,
      confirmLabel: t('browser.editTo.ok'),
    });
    if (!path) return;
    try {
      const catalog = await loadCatalog();
      const json = id ? JSON.parse(await getRecipeJson(id)) : null;
      const newId = id && mode === 'copy' ? `${id}_copy` : (id ?? '');
      openEditor();
      await openFile(path, true);
      const model = editor?.getModel();
      if (!editor || !model) return;
      // What the file held before the browser's edits, to put back if the form is cancelled.
      const before = model.getValue();
      // A fresh line at the end, outside any event, for the recipe and its event.
      const last = model.getLineCount();
      const tail = model.getLineContent(last);
      const prefix = (tail.trim() ? '\n' : '') + (model.getValue().trim() ? '\n' : '');
      if (prefix) editor.executeEdits('recipe-browser', [{ range: new monaco.Range(last, tail.length + 1, last, tail.length + 1), text: prefix }]);
      const line = model.getLineCount();
      editor.setPosition({ lineNumber: line, column: 1 });
      editor.revealLine(line);
      const removal = mode === 'override' && id ? `event.remove({ id: '${id}' })\n  ` : '';
      const call = json ? callFromJson(json, catalog, 'event') : null;
      if (json && !call) {
        // No form for this one: the JSON itself, which KubeJS adds as it is.
        const code = `ServerEvents.recipes(event => {\n  ${removal}${customCall(json, 'event', newId, '  ')}\n})\n`;
        editor.executeEdits('recipe-browser', [{ range: new monaco.Range(line, 1, line, 1), text: code }]);
        editor.pushUndoStop();
        status = { error: false, text: t('browser.asJson') };
        return;
      }
      if (removal) {
        // The removal goes in first; the form then adds the recipe inside the same event.
        editor.executeEdits('recipe-browser', [{ range: new monaco.Range(line, 1, line, 1), text: `ServerEvents.recipes(event => {\n  ${removal}\n})\n` }]);
        editor.setPosition({ lineNumber: line + 2, column: 3 });
      }
      if (call) call.id = newId;
      // Cancelled: no removal of the original (an override) and no blank lines may stay behind.
      // Undone step by step, so the file counts as unchanged again where it was before.
      if (!(await recipeFormAtCursor(call)) && !model.isDisposed()) {
        for (let step = 0; step < 10 && model.getValue() !== before && model.canUndo(); step++) await model.undo();
      }
    } catch (error) {
      showError(error);
    }
  }

  /** Puts `event.remove(...)` lines into a server script, opened in the editor for a check. */
  async function addRemovals(lines: string[]): Promise<boolean> {
    if (lines.length === 0) return false;
    const path = await ask({
      title: t('browser.removeTo.title'),
      message: t('browser.removeTo.message'),
      value: REMOVALS,
      confirmLabel: t('browser.removeTo.ok'),
    });
    if (!path) return false;
    try {
      // The file as it is now (open, on disk, or not there yet), and with the removals added.
      const exists = entries.some((e) => e.path === path);
      const now = openFiles.get(path)?.model.getValue() ?? (exists ? (await readFile(path)).content : '');
      const lead = now.length > 0 && !now.endsWith('\n') ? '\n' : '';
      const added = `${lead}${now.trim() ? '\n' : ''}ServerEvents.recipes(event => {\n${lines.map((l) => `  ${l}`).join('\n')}\n})\n`;
      if (!(await previewChange(path, now, now + added))) return false;
      openEditor();
      await openFile(path, true);
      const model = editor?.getModel();
      if (!editor || !model) return false;
      const end = model.getFullModelRange().getEndPosition();
      editor.executeEdits('recipe-browser', [{ range: new monaco.Range(end.lineNumber, end.column, end.lineNumber, end.column), text: added }]);
      editor.pushUndoStop();
      editor.revealLine(model.getLineCount());
      status = { error: false, text: t('status.removalsAdded', { count: String(lines.length), path }) };
      return true;
    } catch (error) {
      showError(error);
      return false;
    }
  }
  const readOnly = $derived(current !== null && !canWrite(me, current));
  /** Forms: recipes in server scripts, items and blocks in startup scripts. */
  const formKind = $derived(
    current === null
      ? 'data'
      : readOnly
      ? null
      : lootIdOf(current) !== null
        ? 'loot'
        : current.startsWith('data/') && current.endsWith('.json')
          ? 'data'
        : !current.endsWith('.js')
          ? null
      : scriptTypeOf(current) === 'server'
        ? 'recipe'
        : scriptTypeOf(current) === 'startup'
          ? 'builder'
          : scriptTypeOf(current) === 'client'
            ? 'tooltip'
            : null,
  );
  const TAGS = 'ServerEvents.tags';
  // `ItemEvents.tooltip` on KubeJS 6.
  const tooltipsEvent = () => targetEvent('ItemEvents.modifyTooltips') ?? 'ItemEvents.modifyTooltips';
  let callForm = $state<CallFormRequest | null>(null);

  let changePreview = $state<ChangeRequest | null>(null);

  /** Shows a change to a file before it is made; resolves true to make it. */
  function previewChange(path: string, before: string, after: string, more?: FileChange[], direct = false): Promise<boolean> {
    // A form page always shows what it will write: there is no code on screen to see it in.
    if (settings.preview === 'never' && formMode.current !== 'page') return Promise.resolve(true);
    return new Promise((resolve) => {
      changePreview = {
        path,
        before,
        after,
        more,
        direct,
        resolve: (apply) => {
          changePreview = null;
          // Backing out of the preview: the next press of Save saves again.
          if (!apply) formMode.collect = false;
          resolve(apply);
        },
      };
    });
  }

  /** The whole file as `placeCode` would leave it, to preview it first. */
  /**
   * Where a whole new event goes: after the top-level statement the cursor is in (never into the
   * middle of another event), at the top level, with a blank line before and after it.
   */
  function eventSpot(model: monaco.editor.ITextModel, line: number, indent: string, code: string): { line: number; indent: string; code: string } {
    if (!/^(?:[A-Z]\w*Events\.\w+\(|\/\/ |if \(Platform\.)/.test(code)) return { line, indent, code };
    // The same event is in the file already: its block takes the new lines.
    const merge = mergeIntoEvent(model.getValue(), code);
    if (merge) return merge;
    const lineText = model.getLineContent(line);
    const at = model.getOffsetAt({ lineNumber: line, column: Math.max(1, lineText.search(/\S/) + 1) });
    const statement = lineText.trim() ? statementAt(model.getValue(), at) : null;
    const target = statement ? model.getPositionAt(statement.end).lineNumber : line;
    const own = model.getLineContent(target).trim();
    const before = target > 1 ? model.getLineContent(target - 1).trim() : '';
    const next = target < model.getLineCount() ? model.getLineContent(target + 1).trim() : '';
    // A filled target line gets the code below it; an empty one is taken, so look one line up.
    const gapBefore = own ? '\n' : before ? '\n' : '';
    const gapAfter = next ? '\n' : '';
    return { line: target, indent: '', code: `${gapBefore}${code}${gapAfter}` };
  }

  function textWith(model: monaco.editor.ITextModel, replace: { start: number; end: number } | null, line: number, indent: string, code: string): string {
    const text = model.getValue();
    if (replace) return text.slice(0, replace.start) + code + text.slice(replace.end);
    ({ line, indent, code } = eventSpot(model, line, indent, code));
    const from = model.getOffsetAt({ lineNumber: line, column: 1 });
    const own = model.getLineContent(line);
    const to = from + own.length;
    const indented = code.split('\n').join(`\n${indent}`);
    return text.slice(0, from) + (own.trim() === '' ? `${indent}${indented}` : `${own}\n${indent}${indented}`) + text.slice(to);
  }

  /** A form's confirm step: the file with the form's code in place, shown before it is applied. */
  function confirmFor(model: monaco.editor.ITextModel, replace: { start: number; end: number } | null, line: number, indent: string, shape: (code: string) => string = (c) => c) {
    const path = current ?? '';
    return (code: string) => previewChange(path, model.getValue(), textWith(model, replace, line, indent, shape(code)));
  }

  /** Puts a form's code where it belongs: over the call it was read from, or as a new line at `line`. */
  function placeCode(model: monaco.editor.ITextModel, replace: { start: number; end: number } | null, line: number, indent: string, code: string) {
    if (!editor) return;
    if (replace) {
      const from = model.getPositionAt(replace.start);
      const to = model.getPositionAt(replace.end);
      editor.executeEdits('form', [{ range: new monaco.Range(from.lineNumber, from.column, to.lineNumber, to.column), text: code }]);
    } else {
      ({ line, indent, code } = eventSpot(model, line, indent, code));
      const text = model.getLineContent(line);
      const indented = code.split('\n').join(`\n${indent}`);
      // On an empty line the code takes the line; otherwise it goes on a new line below.
      editor.executeEdits('form', [{ range: new monaco.Range(line, 1, line, text.length + 1), text: text.trim() === '' ? `${indent}${indented}` : `${text}\n${indent}${indented}` }]);
    }
    editor.pushUndoStop();
    if (formMode.current === 'page' && formMode.task) {
      if (formMode.collect && current) void collectChange([current]);
      else void finishPageForm();
      return;
    }
    editor.focus();
  }

  /** Files with a change that waits for "review and save all". */
  let collected = $state<string[]>([]);
  const pending = $derived(collected.filter((p) => dirty.has(p)));

  /** The result of a form page is kept unsaved; the player goes on to the next task. */
  async function collectChange(paths: string[]) {
    for (const p of paths) if (!collected.includes(p)) collected = [...collected, p];
    status = { error: false, text: t('collect.added', { count: String(collected.filter((p) => dirty.has(p)).length) }) };
    endPageTask();
    location.hash = '#/build';
  }

  /** One preview of everything collected, then one save of each file and one reload. */
  async function reviewCollected() {
    const paths = pending;
    if (paths.length === 0) return;
    try {
      const changes = await Promise.all(
        paths.map(async (p) => ({
          path: p,
          before: entries.some((e) => e.path === p) ? (await readFile(p)).content : '',
          after: openFiles.get(p)?.model.getValue() ?? '',
        })),
      );
      if (!(await previewChange(changes[0].path, changes[0].before, changes[0].after, changes.slice(1), true))) return;
      for (const p of paths) if (!(await save(p))) return;
      collected = [];
      await reloadScripts();
    } catch (error) {
      showError(error);
    }
  }

  /**
   * The Reload button: the game reads the files as they are saved, so changes still waiting on the
   * list would be left out (a new data file is even empty on disk until then). Offer to save them first.
   */
  async function reloadFromRail() {
    const waiting = pending.length;
    if (waiting > 0) {
      const answer = await ask({
        title: t('collect.reload.title'),
        message: t('collect.reload.message', { count: String(waiting) }),
        confirmLabel: t('collect.reload.confirm'),
      });
      if (answer !== null) await reviewCollected();
      return;
    }
    await reloadScripts();
  }

  /** A form page put its code into the (hidden) file: save it right away and say so. */
  async function finishPageForm() {
    const path = current;
    const task = formMode.task;
    if (!path || !task) return;
    formMode.saving = true;
    if (await save()) {
      if (formMode.task !== task) return;
      formMode.done = { paths: [path] };
      remember({ kind: 'form', path, task });
    } else {
      // A conflict, a syntax error or no permission: the code editor shows what went wrong.
      endPageTask();
      openEditor();
    }
  }

  /** A form request without its resolver, kept apart per kind of form. */
  type Unresolved<T> = T extends unknown ? Omit<T, 'resolve'> : never;
  function showCallForm(request: Unresolved<CallFormRequest>): Promise<string | null> {
    return new Promise((resolve) => {
      callForm = {
        ...request,
        resolve: (result: string | null) => {
          callForm = null;
          resolve(result);
        },
      } as CallFormRequest;
    });
  }

  /** The tag or tooltip form at the cursor: editing the call there, or a new one. */
  async function callFormAtCursor(kind: 'tag' | 'tooltip', spot: { event: EventSpot | null; call: CallSpot | null }) {
    if (!editor) return;
    const model = editor.getModel();
    const position = editor.getPosition();
    if (!model || !position) return;
    const receiver = spot.event?.receiver ?? 'event';
    const read = spot.call ? (kind === 'tag' ? readTag(spot.call, receiver) : readTooltip(spot.call, receiver)) : null;
    if (spot.call && !read) status = { error: false, text: t('form.notReadable') };
    const line = read && spot.call ? model.getPositionAt(spot.call.start).lineNumber : position.lineNumber;
    const indent = read ? model.getLineContent(line).match(/^\s*/)![0] : indentAt(model, line);
    const replace = read && spot.call ? { start: spot.call.start, end: spot.call.end } : null;
    const base = { receiver, indent, wrap: !spot.event, client: (current ?? '').startsWith('client_scripts/'), confirm: confirmFor(model, replace, line, indent) };
    const code = await showCallForm(
      kind === 'tag'
        ? { kind, call: read as ReturnType<typeof readTag>, registry: spot.event?.target ?? null, ...base }
        : { kind, call: read as ReturnType<typeof readTooltip>, ...base },
    );
    if (code === null || model.isDisposed()) return;
    placeCode(model, replace, line, indent, code);
  }
  let builderForm = $state<{ request: BuilderFormRequest; catalog: BuilderCatalog } | null>(null);
  function showBuilderForm(catalog: BuilderCatalog, request: Omit<BuilderFormRequest, 'resolve'>): Promise<string | null> {
    return new Promise((resolve) => {
      builderForm = {
        catalog,
        request: {
          ...request,
          resolve: (result) => {
            builderForm = null;
            resolve(result);
          },
        },
      };
    });
  }

  let modifyForm = $state<{ request: ModifyFormRequest; catalog: ModifyCatalog } | null>(null);
  function showModifyForm(catalog: ModifyCatalog, request: Omit<ModifyFormRequest, 'resolve'>): Promise<string | null> {
    return new Promise((resolve) => {
      modifyForm = {
        catalog,
        request: {
          ...request,
          resolve: (result) => {
            modifyForm = null;
            resolve(result);
          },
        },
      };
    });
  }

  /** The `modify` call under the cursor in the form, or a new one (with its event if there is none). */
  async function modifyFormAtCursor(kind: ModifyKind | null, targets?: string[]) {
    if (!editor) return;
    const model = editor.getModel();
    const position = editor.getPosition();
    if (!model || !position) return;
    try {
      const catalog = await loadModifyCatalog();
      const spot = modifyAt(model.getValue(), model.getOffsetAt(position));
      const eventKind = spot.event?.kind ?? kind;
      const call = spot.found && eventKind ? readModify(spot.found.expression, model.getValue(), eventKind, catalog.fields[eventKind]) : null;
      if (spot.found && !call) status = { error: false, text: t('form.notReadable') };
      const line = spot.found && call ? model.getPositionAt(spot.found.start).lineNumber : position.lineNumber;
      const indent = spot.found && call ? model.getLineContent(line).match(/^\s*/)![0] : indentAt(model, line);
      const replace = spot.found && call ? { start: spot.found.start, end: spot.found.end } : null;
      const code = await showModifyForm(catalog, {
        call,
        kind: spot.event?.kind ?? kind,
        targets,
        receiver: spot.event?.receiver ?? 'event',
        indent,
        wrap: !spot.event,
        confirm: confirmFor(model, replace, line, indent),
      });
      if (code === null || model.isDisposed()) return;
      placeCode(model, replace, line, indent, code);
    } catch (error) {
      showError(error);
    }
  }

  let tierFormRequest = $state<TierFormRequest | null>(null);

  /** The tool tier at the cursor in its form, or a new one (with its event if there is none). */
  async function tierFormAtCursor(spot: { event: EventSpot | null; call: CallSpot | null }) {
    if (!editor) return;
    const model = editor.getModel();
    const position = editor.getPosition();
    if (!model || !position) return;
    const receiver = spot.event?.receiver ?? 'event';
    const read = spot.call ? readTier(spot.call, receiver, model.getValue()) : null;
    if (spot.call && !read) status = { error: false, text: t('form.notReadable') };
    const line = read && spot.call ? model.getPositionAt(spot.call.start).lineNumber : position.lineNumber;
    const indent = read ? model.getLineContent(line).match(/^\s*/)![0] : indentAt(model, line);
    const replace = read && spot.call ? { start: spot.call.start, end: spot.call.end } : null;
    const code = await new Promise<string | null>((resolve) => {
      tierFormRequest = {
        call: read,
        receiver,
        indent,
        wrap: !spot.event,
        confirm: confirmFor(model, replace, line, indent),
        resolve: (result) => {
          tierFormRequest = null;
          resolve(result);
        },
      };
    });
    if (code === null || model.isDisposed()) return;
    placeCode(model, replace, line, indent, code);
  }

  let armorTierFormRequest = $state<ArmorTierFormRequest | null>(null);

  /** An armor material in a startup script: the one at the cursor, or a new one. */
  async function armorTierFormAtCursor(spot: { event: EventSpot | null; call: CallSpot | null }) {
    if (!editor) return;
    const model = editor.getModel();
    const position = editor.getPosition();
    if (!model || !position) return;
    const receiver = spot.event?.receiver ?? 'event';
    const read = spot.call ? readArmorTier(spot.call, receiver, model.getValue()) : null;
    if (spot.call && !read) status = { error: false, text: t('form.notReadable') };
    const line = read && spot.call ? model.getPositionAt(spot.call.start).lineNumber : position.lineNumber;
    const indent = read ? model.getLineContent(line).match(/^\s*/)![0] : indentAt(model, line);
    const replace = read && spot.call ? { start: spot.call.start, end: spot.call.end } : null;
    const code = await new Promise<string | null>((resolve) => {
      armorTierFormRequest = {
        call: read,
        receiver,
        indent,
        wrap: !spot.event,
        confirm: confirmFor(model, replace, line, indent),
        resolve: (result) => {
          armorTierFormRequest = null;
          resolve(result);
        },
      };
    });
    if (code === null || model.isDisposed()) return;
    placeCode(model, replace, line, indent, code);
  }

  let debugLinesForm = $state<DebugLinesFormRequest | null>(null);
  let teachForm = $state<TeachSchemaRequest | null>(null);
  let configForm = $state<ConfigFormRequest | null>(null);

  /** KubeJS' own settings: its .properties files in one form. */
  async function openConfigForm() {
    const [common, client, dev] = await Promise.all([readText(configPath('common')), readText(configPath('client')), readText(configPath('dev'))]);
    configForm = { common, client, dev, save: writeFilesTogether, close: () => (configForm = null) };
  }

  /** A recipe schema for a type KubeJS has no fields for, from recipes of it the game has loaded. */
  async function teachSchema(type: string) {
    try {
      const ids = (await loadRecipeIds()).filter((r) => r.serializer === type).slice(0, 12);
      const samples: Record<string, unknown>[] = [];
      for (const r of ids) {
        const json = JSON.parse(await getRecipeJson(r.id));
        if (json && typeof json === 'object') samples.push(json as Record<string, unknown>);
      }
      if (samples.length === 0) {
        status = { error: true, text: t('teach.none', { type }) };
        return;
      }
      teachForm = { type, samples: samples.length, keys: buildKeys(samples), save: writeFilesTogether, close: () => (teachForm = null) };
    } catch (error) {
      showError(error);
    }
  }
  let langFormRequest = $state<LangFormRequest | null>(null);

  /** Names and texts for one language: the lang event at the cursor, or a new one. */
  async function langForm(found: ReturnType<typeof langAt>) {
    if (!editor) return;
    const model = editor.getModel();
    const position = editor.getPosition();
    if (!model || !position) return;
    const replace = found ? { start: found.start, end: found.end } : null;
    const line = found ? model.getPositionAt(found.start).lineNumber : position.lineNumber;
    const indent = found ? '' : indentAt(model, line);
    const code = await new Promise<string | null>((resolve) => {
      langFormRequest = {
        call: found?.call ?? null,
        confirm: confirmFor(model, replace, line, indent),
        resolve: (result) => {
          langFormRequest = null;
          resolve(result);
        },
      };
    });
    if (code === null || model.isDisposed()) return;
    placeCode(model, replace, line, indent, code);
  }

  /** A script's text: the open model if there is one, else the file, else nothing. */
  async function scriptText(path: string): Promise<string> {
    return openFiles.get(path)?.model.getValue() ?? (entries.some((e) => e.path === path) ? (await readFile(path)).content : '');
  }

  /** F3 lines in a client script: the event at the cursor, or a new one. */
  async function debugLinesFormAtCursor(spot: { event: EventSpot | null }) {
    if (!editor) return;
    const model = editor.getModel();
    const position = editor.getPosition();
    if (!model || !position) return;
    const found = spot.event ? statementAt(model.getValue(), model.getOffsetAt(position)) : null;
    const read = found ? readDebugLines(model.getValue().slice(found.start, found.end)) : null;
    if (found && !read) status = { error: false, text: t('form.notReadable') };
    const line = read && found ? model.getPositionAt(found.start).lineNumber : position.lineNumber;
    const indent = read ? '' : indentAt(model, line);
    const replace = read && found ? found : null;
    const code = await new Promise<string | null>((resolve) => {
      debugLinesForm = {
        lines: read,
        confirm: confirmFor(model, replace, line, indent),
        resolve: (result) => {
          debugLinesForm = null;
          resolve(result);
        },
      };
    });
    if (code === null || model.isDisposed()) return;
    placeCode(model, replace, line, indent, code);
  }

  /** The top-level statement around an offset, with its offsets. */
  function statementAt(source: string, offset: number): { start: number; end: number } | null {
    try {
      const program = acornParse(source, { ecmaVersion: 'latest', sourceType: 'script', allowReturnOutsideFunction: true });
      const s = (program.body as { start: number; end: number }[]).find((st) => offset >= st.start && offset <= st.end);
      return s ? { start: s.start, end: s.end } : null;
    } catch {
      return null;
    }
  }

  /** Tool tiers for the tier dropdown of tools: Minecraft's and the ones the startup scripts add. */
  async function knownTiers(): Promise<string[]> {
    const names = new Set(VANILLA_TIERS);
    for (const entry of entries) {
      if (entry.dir || !/^startup_scripts\/.+\.js$/.test(entry.path)) continue;
      try {
        const text = openFiles.get(entry.path)?.model.getValue() ?? (await readFile(entry.path)).content;
        for (const name of tiersIn(text)) names.add(name);
      } catch {
        // An unreadable file adds no tiers.
      }
    }
    return [...names];
  }

  /** Armor materials: Minecraft's and those the startup scripts define. */
  async function knownArmorTiers(): Promise<string[]> {
    const names = new Set(VANILLA_ARMOR);
    for (const entry of entries) {
      if (entry.dir || !/^startup_scripts\/.+\.js$/.test(entry.path)) continue;
      try {
        const text = openFiles.get(entry.path)?.model.getValue() ?? (await readFile(entry.path)).content;
        for (const name of armorTiersIn(text)) names.add(name);
      } catch {
        // An unreadable file adds no materials.
      }
    }
    return [...names];
  }

  let oreForm = $state<OreFormRequest | null>(null);
  let advancementForm = $state<AdvancementFormRequest | null>(null);
  let damageTypeForm = $state<DamageTypeFormRequest | null>(null);
  let biomeForm = $state<BiomeFormRequest | null>(null);
  let paintingForm = $state<PaintingFormRequest | null>(null);
  let soundForm = $state<SoundFormRequest | null>(null);
  let trimForm = $state<TrimFormRequest | null>(null);

  /** A file's text (the open, maybe unsaved one first), or null if there is none. */
  async function readText(path: string): Promise<string | null> {
    if (entries.length === 0) await refreshFilesQuietly();
    return openFiles.get(path)?.model.getValue() ?? (entries.some((e) => e.path === path) ? (await readFile(path)).content : null);
  }

  /** A data file as JSON, or null if there is none (or it is not JSON). */
  async function readJson(path: string): Promise<Record<string, unknown> | null> {
    if (entries.length === 0) await refreshFilesQuietly();
    const text = openFiles.get(path)?.model.getValue() ?? (entries.some((e) => e.path === path) ? (await readFile(path)).content : null);
    if (text === null || !text.trim()) return null;
    try {
      const value = JSON.parse(text);
      return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
    } catch {
      return null;
    }
  }

  /** The data form for the open file (ore, advancement, damage type, …), or a choice of new ones. */
  async function dataFormForFile() {
    const path = current ?? '';
    try {
      if ((['common', 'client', 'dev'] as const).some((f) => path === configPath(f))) return await openConfigForm();
      // A biome modifier that adds or removes spawns or removes features is a biome change; one
      // that adds features belongs to an ore.
      const biome = biomeChangeIdOf(path);
      if (biome && biomeChangeKind(await readJson(path))) return await openBiomeForm(biome);
      const ore = oreIdOf(path);
      if (ore) return await openOreForm(ore);
      const trim = trimIdOf(path);
      if (trim) return await openTrimForm(trim);
      const adv = advancementIdOf(path);
      if (adv) return await openAdvancementForm(adv);
      const damage = damageTypeIdOf(path);
      if (damage) return await openDamageTypeForm(damage);
      let chosen = 'ore';
      const confirmed = await ask({
        title: t('form.choose.title'),
        message: t('data.choose.message'),
        confirmLabel: t('form.choose.ok'),
        choiceLabel: t('form.choose.label'),
        choices: [
          { value: 'ore', label: t('data.choose.ore') },
          { value: 'advancement', label: t('data.choose.advancement') },
          { value: 'damage', label: t('data.choose.damage') },
          { value: 'biome', label: t('data.choose.biome') },
          { value: 'painting', label: t('data.choose.painting') },
          { value: 'sound', label: t('data.choose.sound') },
          { value: 'trim', label: t('data.choose.trim') },
          { value: 'lootTable', label: t('data.choose.lootTable') },
        ].filter((c) => isTaskAvailable(c.value)),
        onchoice: (value) => (chosen = value),
      });
      if (confirmed === null) return;
      if (chosen === 'ore') return await openOreForm(null);
      if (chosen === 'advancement') return await openAdvancementForm(null);
      if (chosen === 'biome') return await openBiomeForm(null);
      if (chosen === 'painting') return await openPaintingForm(null);
      if (chosen === 'sound') return await openSoundForm(null);
      if (chosen === 'trim') return await openTrimForm(null);
      if (chosen === 'lootTable') return await changeLootTable();
      return await openDamageTypeForm(null);
    } catch (error) {
      showError(error);
    }
  }

  async function openOreForm(id: string | null) {
    const paths = id ? orePaths(id) : null;
    // Fabric: the biomes are in a startup script in place of the biome modifier.
    const script = paths && oreScript() && entries.some((e) => e.path === paths.script) ? (await readFile(paths.script)).content : null;
    const files = paths
      ? { configured: await readJson(paths.configured), placed: await readJson(paths.placed), modifier: oreScript() ? null : await readJson(paths.modifier), script }
      : { configured: null, placed: null, modifier: null, script: null };
    oreForm = { ore: id ? readOre(id, files) : null, files, save: writeFilesTogether, close: () => (oreForm = null) };
  }

  async function openAdvancementForm(id: string | null) {
    const before = id ? await readJson(advancementPath(id)) : null;
    // The file may also sit in the old plural folder.
    const own = id && !before && current ? await readJson(current) : before;
    advancementForm = { read: id ? readAdvancement(id, own) : null, before: own, save: writeFilesTogether, close: () => (advancementForm = null) };
  }

  async function openPaintingForm(id: string | null) {
    const painting = id ? readPainting(id, await readText(paintingPath(id)), await readText(PLACEABLE_PATH), await readText(langPath(id.split(':')[0]))) : null;
    paintingForm = { painting, readText, save: writeFilesTogether, close: () => (paintingForm = null) };
  }

  async function openSoundForm(id: string | null) {
    const sound = id
      ? readSound(id, { sounds: await readText(soundsJsonPath(id.split(':')[0])), song: await readText(songPath(id)), script: await readText(DISC_SCRIPT) })
      : null;
    soundForm = { sound, readText, save: writeFilesTogether, close: () => (soundForm = null) };
  }

  async function openTrimForm(id: string | null) {
    const trim = id ? readTrim(id, await readText(trimPath(id))) : null;
    trimForm = { trim, readText, save: writeFilesTogether, close: () => (trimForm = null) };
  }

  async function openBiomeForm(id: string | null) {
    const before = id ? await readJson(biomeChangePath(id)) : null;
    biomeForm = { change: id ? readBiomeChange(id, before) : null, before, save: writeFilesTogether, close: () => (biomeForm = null) };
  }

  async function openDamageTypeForm(id: string | null) {
    const before = id ? await readJson(damageTypePath(id)) : null;
    damageTypeForm = { damage: id ? readDamageType(id, before) : null, before, save: writeFilesTogether, close: () => (damageTypeForm = null) };
  }

  /** The item or block under the cursor in the form, or a new one at the cursor. */
  async function builderFormAtCursor(preset?: { registry: string }) {
    if (!editor || formKind !== 'builder' || showBlocks) return;
    const model = editor.getModel();
    const position = editor.getPosition();
    if (!model || !position) return;
    const offset = model.getOffsetAt(position);
    const creativeSpot = spotAt(model.getValue(), offset, [CREATIVE_EVENT]);
    if (creativeSpot.event) return creativeFormAtCursor(creativeSpot);
    if (modifyAt(model.getValue(), offset).event) return modifyFormAtCursor(null);
    const tierSpot = spotAt(model.getValue(), offset, [TIER_EVENT]);
    if (tierSpot.event) return tierFormAtCursor(tierSpot);
    const armorSpot = spotAt(model.getValue(), offset, [ARMOR_TIER_EVENT]);
    if (armorSpot.event) return armorTierFormAtCursor(armorSpot);
    try {
      const catalog = await loadBuilderCatalog();
      catalog.enums.set('net.minecraft.world.item.Tier', await knownTiers());
      catalog.enums.set('net.minecraft.world.item.ArmorMaterial', await knownArmorTiers());
      const source = model.getValue();
      const spot = builderAt(source, offset);
      if (!spot.event && !spot.found && !preset) {
        // Outside any event: a new object, or a change to one the game already has.
        let chosen = 'builder';
        const confirmed = await ask({
          title: t('form.choose.title'),
          message: t('form.choose.message'),
          confirmLabel: t('form.choose.ok'),
          choiceLabel: t('form.choose.label'),
          choices: [
            { value: 'builder', label: t('form.choose.builder') },
            { value: 'item', label: t('form.choose.modifyItem') },
            { value: 'block', label: t('form.choose.modifyBlock') },
            { value: 'creative', label: t('form.choose.creative') },
            { value: 'tier', label: t('form.choose.tier') },
            { value: 'armorTier', label: t('form.choose.armorTier') },
          ].filter((c) => isTaskAvailable(c.value)),
          onchoice: (value) => (chosen = value),
        });
        if (confirmed === null) return;
        if (chosen === 'creative') return creativeFormAtCursor({ event: null, call: null });
        if (chosen === 'tier') return tierFormAtCursor({ event: null, call: null });
        if (chosen === 'armorTier') return armorTierFormAtCursor({ event: null, call: null });
        if (chosen !== 'builder') return modifyFormAtCursor(chosen as ModifyKind);
      }
      const call = spot.found ? await readBuilderCall(catalog, spot.found.expression, source, spot.found.registry) : null;
      const line = spot.found ? model.getPositionAt(spot.found.start).lineNumber : position.lineNumber;
      const indent = spot.found ? model.getLineContent(line).match(/^\s*/)![0] : indentAt(model, line);
      const replace = spot.found && call ? { start: spot.found.start, end: spot.found.end } : null;
      const code = await showBuilderForm(catalog, {
        call,
        registry: spot.event?.registry ?? preset?.registry ?? null,
        receiver: spot.event?.receiver ?? 'event',
        indent,
        wrap: !spot.event,
        confirm: confirmFor(model, replace, line, indent),
      });
      if (code === null || model.isDisposed()) return;
      placeCode(model, replace, line, indent, code);
    } catch (error) {
      showError(error);
    }
  }

  let lootForm = $state<LootFormRequest | null>(null);

  /** The open loot table file in the form; the whole file is written back. */
  async function lootFormForFile() {
    const model = editor?.getModel();
    if (!editor || !model || !current) return;
    let table;
    try {
      table = model.getValue().trim() ? JSON.parse(model.getValue()) : {};
    } catch {
      status = { error: true, text: t('loot.badJson') };
      return;
    }
    const json = await new Promise<string | null>((resolve) => {
      const path = current!;
      lootForm = {
        table,
        id: lootIdOf(path),
        confirm: (json) => previewChange(path, model.getValue(), json),
        resolve: (result) => {
          lootForm = null;
          resolve(result);
        },
      };
    });
    if (json === null || model.isDisposed()) return;
    editor.executeEdits('loot-form', [{ range: model.getFullModelRange(), text: json }]);
    editor.pushUndoStop();
    editor.focus();
  }

  /**
   * A table the game already has (Minecraft's or a mod's), changed in the form: it is written to
   * kubejs/data under its own id, which replaces it. A table changed before opens as it was saved.
   */
  async function changeLootTable(known?: string) {
    const chosen = known ? { id: known } : await pickFor('loot');
    if (!chosen) {
      // Nothing picked on a form page: no empty page left behind.
      if (formMode.current === 'page' && !formMode.opened) await cancelPageForm();
      return;
    }
    const id = chosen.id;
    const path = lootPathOf(id);
    const table = (await readJson(path)) ?? JSON.parse(await getLootTable(id));
    // The form stays open while its file is written, so a form page does not count it as cancelled.
    lootForm = {
      table,
      id,
      confirm: (json) => writeFilesTogether([{ path, content: json }]),
      resolve: (json) => {
        lootForm = null;
        if (json !== null && formMode.current !== 'page') void openFile(path);
      },
    };
  }

  /** The form that fits where the cursor is; outside any known event, the player chooses. */
  /** Where each start page task writes; the file is made if it is not there yet. */
  const TASK_FILES: Record<string, string> = {
    item: 'startup_scripts/items.js',
    block: 'startup_scripts/blocks.js',
    modifyItem: 'startup_scripts/item_changes.js',
    tier: 'startup_scripts/tool_tiers.js',
    armorTier: 'startup_scripts/armor_tiers.js',
    creative: 'startup_scripts/creative_tabs.js',
    effect: 'startup_scripts/effects.js',
    potion: 'startup_scripts/potions.js',
    recipe: 'server_scripts/recipes.js',
    replace: 'server_scripts/recipes.js',
    compost: 'server_scripts/compost.js',
    tag: 'server_scripts/tags.js',
    rule: 'server_scripts/rules.js',
    command: 'server_scripts/commands.js',
    hud: 'server_scripts/screen.js',
    blockDrops: 'server_scripts/drops.js',
    entityDrops: 'server_scripts/drops.js',
    lootScript: 'server_scripts/loot_tables.js',
    spawn: 'server_scripts/spawns.js',
    tooltip: 'client_scripts/tooltips.js',
    viewer: 'client_scripts/recipe_viewer.js',
    lang: 'client_scripts/names.js',
  };

  /** Opens a task's file (made if missing) with the cursor on a free line at its end. */
  async function openTaskFile(path: string) {
    // The file list may be old: not there yet right after the page loads (a form page opened by its
    // link), or the file was deleted outside the editor since. Unless the file is open here, look again.
    if (!openFiles.has(path)) await refreshFiles();
    if (!entries.some((e) => e.path === path) && formMode.current === 'page') formMode.created = path;
    await openFile(path, true);
    const model = editor?.getModel();
    if (!editor || !model) return;
    const last = model.getLineCount();
    editor.setPosition({ lineNumber: last, column: model.getLineMaxColumn(last) });
  }

  /**
   * An event no form covers: its explained example at the end of a script of the side it runs on
   * (`client_scripts/paint_screen.js`), in the code editor. An example already there is only shown.
   */
  async function eventExampleTask(eventId: string) {
    const dot = eventId.indexOf('.');
    const group = eventId.slice(0, dot);
    const name = eventId.slice(dot + 1);
    const entry = (await loadEvents()).find((g) => g.name === group)?.events.find((e) => e.name === name);
    if (!entry) return openWiki('event', eventId);
    const file = `${entry.scriptTypes[0] ?? 'server'}_scripts/${name.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)}.js`;
    if (formMode.task) endPageTask();
    openEditor();
    await tick();
    await refreshFiles();
    await openFile(file, true);
    const model = editor?.getModel();
    if (!editor || !model) return;
    let at = model.getValue().indexOf(`${eventId}(`);
    if (at < 0) {
      const last = model.getLineCount();
      const end = model.getLineMaxColumn(last);
      const before = !model.getValue().trim() ? '' : model.getLineContent(last).trim() ? '\n\n' : '\n';
      editor.executeEdits('example', [{ range: new monaco.Range(last, end, last, end), text: `${before}${eventExample(group, entry)}\n` }]);
      editor.pushUndoStop();
      at = model.getValue().indexOf(`${eventId}(`);
    }
    const spot = model.getPositionAt(at);
    editor.setPosition(spot);
    editor.revealLineInCenter(spot.lineNumber);
    editor.focus();
  }

  /** A tile of the start page: the page, or the file and form for it, without knowing folders. */
  async function startTask(task: string) {
    // `rule:blockBroken` or `recipe:minecraft:smelting`: the task and what to preset in its form.
    const split = task.indexOf(':');
    const id = split < 0 ? task : task.slice(0, split);
    const preset = split < 0 ? '' : task.slice(split + 1);
    try {
      if (id === 'recipeBrowser') return openRecipes();
      if (id === 'tagBrowser') return openTags();
      if (id === 'translations') return openObjects();
      if (id === 'wiki') return openWiki();
      if (id === 'pack') return openPack();
      if (id === 'code') return openEditor();
      if (id === 'event') return preset ? await eventExampleTask(preset) : openWiki();
      // A form page from My pack has nothing to start again (a reload of its link): back there.
      if (id === PACK_EDIT) {
        if (formMode.task) endPageTask();
        return openPack();
      }
      // A task id from an old link or a stale "Continue" entry: the task list instead of an empty page.
      const known = START_GROUPS.flatMap((g) => g.tasks).find((x) => x.id === id);
      if (!known || (known.writes !== null && !canWrite(me, known.writes))) {
        if (formMode.task) endPageTask();
        if (!known) status = { error: true, text: t('nav.unknownTask', { task: id }) };
        else status = { error: true, text: t('start.noPermission') };
        location.hash = buildHref();
        return;
      }
      // Forms started here are pages of their own; the code editor stays hidden behind them.
      arrivedAt = null;
      if (formMode.task !== task || formMode.done) {
        const from = route.mode === 'build' && route.id === task ? '#/build' : location.hash || '#/start';
        beginPageTask(task, from);
      }
      if (location.hash !== buildHref(task)) location.hash = buildHref(task);
      const file = TASK_FILES[id];
      if (file) await openTaskFile(file);
      // Forms work on the code view.
      if (showBlocks) toggleBlocks();
      switch (id) {
        case 'item':
          return await builderFormAtCursor({ registry: 'item' });
        case 'block':
          return await builderFormAtCursor({ registry: 'block' });
        case 'effect':
          return await builderFormAtCursor({ registry: 'mob_effect' });
        case 'potion':
          return await builderFormAtCursor({ registry: 'potion' });
        case 'modifyItem': {
          // `modifyItem:block:minecraft:stone` (from the inspector): what to change, already filled in.
          const [what, ...target] = preset.split(':');
          return await modifyFormAtCursor(what === 'block' ? 'block' : 'item', target.length > 0 ? [target.join(':')] : undefined);
        }
        case 'tier':
          return await tierFormAtCursor({ event: null, call: null });
        case 'armorTier':
          return await armorTierFormAtCursor({ event: null, call: null });
        case 'creative':
          return await creativeFormAtCursor({ event: null, call: null });
        case 'recipe': {
          const catalog = await loadCatalog();
          const type = preset ? catalog.types.find((tp) => tp.id === preset) : undefined;
          return await recipeFormAtCursor(type ? newCall(type, 'event', catalog.keyWidget) : null);
        }
        case 'replace':
        case 'compost':
          return await smallFormAtCursor(id, { event: null, call: null });
        case 'tag':
          return await callFormAtCursor('tag', { event: null, call: null });
        case 'tooltip':
          return await callFormAtCursor('tooltip', { event: null, call: null });
        case 'viewer':
          return await viewerFormAtCursor({ event: null, call: null });
        case 'lang':
          return await langForm(null);
        case 'rule':
          return await ruleForm(null, (preset || undefined) as TriggerId | undefined);
        case 'command':
          return await ruleForm(null, 'command');
        case 'hud':
          return await ruleForm(null, 'loggedIn', { ...newRule('loggedIn'), actions: [newAction('hudText')] });
        case 'blockDrops':
        case 'entityDrops':
          return await dropsForm(null, id === 'blockDrops' ? 'block' : 'entity');
        case 'lootScript':
          return await dropsForm(null, 'chest');
        case 'spawn':
          return await spawnForm(null, 'block');
        case 'ore':
          return await openOreForm(null);
        case 'biome':
          return await openBiomeForm(null);
        case 'advancement':
          return await openAdvancementForm(null);
        case 'damage':
          return await openDamageTypeForm(null);
        case 'painting':
          return await openPaintingForm(null);
        case 'sound':
          return await openSoundForm(null);
        case 'trim':
          return await openTrimForm(null);
        case 'kubejsConfig':
          return await openConfigForm();
        case 'lootTable':
          // `lootTable:minecraft:blocks/stone` (from the inspector): the table is already chosen.
          return await changeLootTable(preset || undefined);
      }
    } catch (error) {
      showError(error);
      // The form never opened: no empty page left behind.
      if (formMode.task === task && !formMode.opened) {
        const back = formMode.from;
        endPageTask();
        location.hash = back;
      }
    }
  }

  // Wiki pages start the same tasks; their button shows only where the player may write the file.
  taskRunner.start = (task) => void startTask(task);
  taskRunner.canStart = (task) => canStartTask(task, (path) => canWrite(me, path));

  /** The page task of a form opened from a My pack card. */
  const PACK_EDIT = 'packEdit';
  /** Cards that only open their file: there is no form for them. */
  const FORMLESS = new Set(['event', 'broken', 'data', 'tagFile', 'texture']);

  /** A card of "My pack": its file at its line, and the form for what is there. */
  async function openPackCard(card: PackCard) {
    try {
      // A sound file has no text to show; its form knows it by the id.
      if (card.kind === 'soundFile') return await openSoundForm(card.title);
      // A card with a form opens it as a page of its own, like "Build new" does; the code editor
      // only for what has no form, or when no form fits the spot after all.
      if (!FORMLESS.has(card.kind) && (await packCardAsPage(card))) return;
      openEditor();
      await jumpTo({ path: card.path, line: card.line });
      if (!editor || current !== card.path) return;
      const model = editor.getModel();
      // On the statement itself, not the spaces in front of it, so the forms find it.
      if (model && card.line > 0) editor.setPosition({ lineNumber: card.line, column: model.getLineFirstNonWhitespaceColumn(card.line) || 1 });
      if (FORMLESS.has(card.kind)) return;
      if (showBlocks) toggleBlocks();
      await formAtCursor();
    } catch (error) {
      showError(error);
    }
  }

  /** The form of a My pack card as a page; false when no form opened (the caller shows the code). */
  async function packCardAsPage(card: PackCard): Promise<boolean> {
    arrivedAt = null;
    beginPageTask(PACK_EDIT, location.hash || '#/pack');
    location.hash = buildHref(PACK_EDIT);
    try {
      await openFile(card.path);
      const model = editor?.getModel();
      if (!editor || !model || current !== card.path) throw new Error(card.path);
      if (card.line > 0) editor.setPosition({ lineNumber: card.line, column: model.getLineFirstNonWhitespaceColumn(card.line) || 1 });
      if (showBlocks) toggleBlocks();
      await formAtCursor();
    } catch (error) {
      if (formMode.task === PACK_EDIT) endPageTask();
      throw error;
    }
    if (formMode.task !== PACK_EDIT || formMode.opened) return true;
    endPageTask();
    return false;
  }

  async function formAtCursor() {
    if (!editor || formKind === null || showBlocks) return;
    if (formKind === 'builder' && current && isOreScriptPath(current)) {
      const ore = readOreScript(editor.getModel()?.getValue() ?? '');
      if (ore) return openOreForm(ore.id);
    }
    if (formKind === 'builder') return builderFormAtCursor();
    if (formKind === 'loot') return lootFormForFile();
    if (formKind === 'data') return dataFormForFile();
    const model = editor.getModel();
    const position = editor.getPosition();
    if (!model || !position) return;
    const source = model.getValue();
    const offset = model.getOffsetAt(position);
    const rule = ruleAt(source, offset);
    if (rule) return ruleForm(rule);
    const drops = dropsAt(source, offset);
    if (drops) return dropsForm(drops, drops.call.kind);
    const lang = langAt(source, offset);
    if (lang) return langForm(lang);
    const spawn = spawnAt(source, offset);
    if (spawn) return spawnForm(spawn, spawn.call.kind);
    const spot = spotAt(source, offset, [TAGS, tooltipsEvent(), 'ServerEvents.recipes', COMPOST_EVENT, ...VIEWER_EVENTS]);
    if (spot.event?.name === COMPOST_EVENT) return smallFormAtCursor('compost', spot);
    if (spot.event?.name === 'ServerEvents.recipes' && (spot.call?.method === 'replaceInput' || spot.call?.method === 'replaceOutput')) return smallFormAtCursor('replace', spot);
    if (spot.event && VIEWER_EVENTS.includes(spot.event.name)) return viewerFormAtCursor(spot);
    if (spot.event?.name === TAGS) return callFormAtCursor('tag', spot);
    if (spot.event?.name === tooltipsEvent()) return callFormAtCursor('tooltip', spot);
    const debugSpot = formKind === 'tooltip' ? spotAt(source, offset, Object.values(DEBUG_EVENTS)) : null;
    if (debugSpot?.event) return debugLinesFormAtCursor(debugSpot);
    if (formKind === 'tooltip' && !spot.event) {
      // Client scripts: tooltips, what the recipe viewer shows, F3 lines.
      let pickedClient = 'tooltip';
      const ok = await ask({
        title: t('form.choose.title'),
        message: t('form.choose.message'),
        confirmLabel: t('form.choose.ok'),
        choiceLabel: t('form.choose.label'),
        choices: [
          { value: 'tooltip', label: t('form.choose.tooltip') },
          { value: 'viewer', label: t('form.choose.viewer') },
          { value: 'debug', label: t('form.choose.debug') },
          { value: 'lang', label: t('form.choose.lang') },
        ].filter((c) => isTaskAvailable(c.value)),
        onchoice: (value) => (pickedClient = value),
      });
      if (ok === null) return;
      if (pickedClient === 'debug') return debugLinesFormAtCursor({ event: null });
      if (pickedClient === 'lang') return langForm(null);
      if (pickedClient === 'viewer') return viewerFormAtCursor({ event: null, call: null });
      return callFormAtCursor('tooltip', { event: null, call: null });
    }
    if (formKind === 'tooltip') return callFormAtCursor('tooltip', { event: null, call: null });
    if (spot.event) return recipeFormAtCursor();
    // A recipe outside a recipes event still opens; otherwise ask what to create.
    try {
      const catalog = await loadCatalog();
      if (findAt(source, offset, catalog.types, catalog.keyWidget).found) return recipeFormAtCursor();
    } catch (error) {
      showError(error);
      return;
    }
    let chosen = 'recipe';
    const confirmed = await ask({
      title: t('form.choose.title'),
      message: t('form.choose.message'),
      confirmLabel: t('form.choose.ok'),
      choiceLabel: t('form.choose.label'),
      choices: [
        { value: 'recipe', label: t('form.choose.recipe') },
        { value: 'rule', label: t('form.choose.rule') },
        { value: 'replace', label: t('form.choose.replace') },
        { value: 'compost', label: t('form.choose.compost') },
        { value: 'tag', label: t('form.choose.tag') },
        { value: 'tooltip', label: t('form.choose.tooltip') },
        { value: 'viewer', label: t('form.choose.viewer') },
        { value: 'blockDrops', label: t('form.choose.blockDrops') },
        { value: 'entityDrops', label: t('form.choose.entityDrops') },
        { value: 'lootScript', label: t('form.choose.lootScript') },
        { value: 'spawnBlock', label: t('form.choose.spawnBlock') },
        { value: 'spawnEquip', label: t('form.choose.spawnEquip') },
      ],
      onchoice: (value) => (chosen = value),
    });
    if (confirmed === null) return;
    if (chosen === 'recipe') return recipeFormAtCursor();
    if (chosen === 'viewer') return viewerFormAtCursor({ event: null, call: null });
    if (chosen === 'rule') return ruleForm(null);
    if (chosen === 'replace' || chosen === 'compost') return smallFormAtCursor(chosen, { event: null, call: null });
    if (chosen === 'spawnBlock' || chosen === 'spawnEquip') return spawnForm(null, chosen === 'spawnBlock' ? 'block' : 'equip');
    if (chosen === 'blockDrops' || chosen === 'entityDrops') return dropsForm(null, chosen === 'blockDrops' ? 'block' : 'entity');
    if (chosen === 'lootScript') return dropsForm(null, 'chest');
    return callFormAtCursor(chosen as 'tag' | 'tooltip', { event: null, call: null });
  }

  /** The block view's "edit as form": by the event around the block and the kind of script. */
  async function openForm(code: string, receiver: string, target: string | null, eventName: string | null): Promise<string | null> {
    if (eventName === TAGS || eventName === tooltipsEvent()) {
      const head = eventName === TAGS ? `${TAGS}('${(target ?? 'item').replace(/'/g, '')}', ${receiver} => {\n` : `${tooltipsEvent()}(${receiver} => {\n`;
      const spot = spotAt(`${head}${code}\n})`, head.length + 1, [TAGS, tooltipsEvent()]);
      const read = spot.call ? (eventName === TAGS ? readTag(spot.call, receiver) : readTooltip(spot.call, receiver)) : null;
      if (!read) {
        status = { error: true, text: t('form.notReadable') };
        return null;
      }
      const base = { receiver, indent: '', wrap: false };
      return showCallForm(
        eventName === TAGS
          ? { kind: 'tag', call: read as ReturnType<typeof readTag>, registry: target ?? 'item', ...base }
          : { kind: 'tooltip', call: read as ReturnType<typeof readTooltip>, ...base },
      );
    }
    if (formKind !== 'builder') return openRecipeForm(code, receiver, '');
    const modifyKind = (Object.keys(MODIFY_EVENTS) as ModifyKind[]).find((k) => MODIFY_EVENTS[k] === eventName);
    if (modifyKind) {
      const catalog = await loadModifyCatalog();
      const head = `${eventName}(${receiver} => {\n`;
      const source = `${head}${code}\n})`;
      const spot = modifyAt(source, head.length + 1);
      const call = spot.found ? readModify(spot.found.expression, source, modifyKind, catalog.fields[modifyKind]) : null;
      if (!call) {
        status = { error: true, text: t('form.notReadable') };
        return null;
      }
      return showModifyForm(catalog, { call, kind: modifyKind, receiver, indent: '', wrap: false });
    }
    const catalog = await loadBuilderCatalog();
    const registry = target || 'item';
    const head = `StartupEvents.registry('${registry.replace(/'/g, '')}', ${receiver} => {\n`;
    const source = `${head}${code}\n})`;
    const spot = builderAt(source, head.length + 1);
    const call = spot.found ? await readBuilderCall(catalog, spot.found.expression, source, registry) : null;
    if (!call) {
      status = { error: true, text: t('builder.form.notBuilder') };
      return null;
    }
    return showBuilderForm(catalog, { call, registry, receiver, indent: '', wrap: false });
  }

  let problems = $state<ScriptProblem[]>([]);
  /** Files saved since KubeJS last reported: its findings there may no longer hold. */
  const stale = new SvelteSet<string>();
  /** Rhino's live findings per open script, shown next to KubeJS' own in the panel. */
  const syntaxProblems = new SvelteMap<string, SyntaxProblem[]>();
  const panelProblems = $derived<PanelProblem[]>([
    ...[...syntaxProblems.entries()].flatMap(([path, found]) =>
      found.map((p) => ({ type: 'syntax' as const, severity: p.severity, path, source: '', line: p.line, message: p.message, time: 0 })),
    ),
    ...problems.map((p) => ({ ...p, stale: p.path !== null && stale.has(p.path) })),
  ]);
  const panelErrors = $derived(panelProblems.filter((p) => p.severity === 'error' && !p.stale).length);
  const tabs = $derived(
    openOrder.map((path) => ({
      path,
      dirty: dirty.has(path),
      errors: panelProblems.some((p) => p.path === path && p.severity === 'error' && !p.stale),
    })),
  );
  let problemsOpen = $state(false);
  let reloading = $state(false);
  const errorCount = $derived(problems.filter((problem) => problem.severity === 'error').length);
  const syntaxTimers = new Map<string, ReturnType<typeof setTimeout>>();

  /** Shows the dialog and resolves with the entered name, '' for a plain confirm, or null. */
  function ask(request: Omit<DialogRequest, 'resolve' | 'cancelLabel'>): Promise<string | null> {
    return new Promise((resolve) => {
      dialog = {
        ...request,
        cancelLabel: t('dialog.cancel'),
        resolve: (result) => {
          dialog = null;
          resolve(result);
        },
      };
    });
  }

  const parentOf = (path: string) => path.slice(0, Math.max(path.lastIndexOf('/'), 0));
  const join = (folder: string, name: string) => (folder ? `${folder}/${name}` : name);
  const folderLabel = (folder: string) => `kubejs/${folder}`;
  /** Open files at this path or, for a folder, below it. */
  const openUnder = (path: string) =>
    [...openFiles.keys()].filter((open) => open === path || open.startsWith(`${path}/`));

  /** Shows problems as squiggles in a file. Each owner's markers replace only its own earlier ones. */
  function setMarkers(
    model: monaco.editor.ITextModel,
    owner: string,
    items: { severity: string; line: number; column?: number; message: string }[],
  ) {
    if (model.isDisposed()) return;
    monaco.editor.setModelMarkers(
      model,
      owner,
      items.map((item) => {
        const line = Math.min(Math.max(item.line, 1), model.getLineCount());
        const column = item.column && item.column > 0 ? item.column : 1;
        return {
          severity:
            item.severity === 'error' ? monaco.MarkerSeverity.Error
            : item.severity === 'info' ? monaco.MarkerSeverity.Info
            : monaco.MarkerSeverity.Warning,
          message: item.message,
          startLineNumber: line,
          endLineNumber: line,
          startColumn: Math.min(column, model.getLineMaxColumn(line)),
          endColumn: model.getLineMaxColumn(line),
        };
      }),
    );
  }

  /** KubeJS' own findings from the last load, on every open file they belong to. */
  function showProblemMarkers() {
    for (const path of openFiles.keys()) showProblemMarkersFor(path);
  }

  /** After a save, the file's findings are from an older version: shown faintly, marked as such. */
  function showProblemMarkersFor(path: string) {
    const file = openFiles.get(path);
    if (!file) return;
    const outdated = stale.has(path);
    setMarkers(
      file.model,
      'kubejs',
      problems
        .filter((problem) => problem.path === path && problem.line > 0)
        .map((problem) => ({
          ...problem,
          severity: outdated ? 'info' : problem.severity,
          message: outdated ? t('problems.staleMessage', { message: problem.message }) : problem.message,
        })),
    );
  }

  function setSyntax(path: string, model: monaco.editor.ITextModel, found: SyntaxProblem[]) {
    setMarkers(model, 'syntax', found);
    if (found.length > 0) syntaxProblems.set(path, found);
    else syntaxProblems.delete(path);
  }

  /** Saves the file a while after the last change, if the settings ask for it and it is still shown. */
  let autosaveTimer: ReturnType<typeof setTimeout> | undefined;
  function scheduleAutosave(path: string) {
    if (settings.autosave !== 'delay') return;
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => {
      if (current === path && dirty.has(path) && !busy) save();
    }, settings.autosaveDelay);
  }

  /** Events in the wrong folder, unknown ids and recipe types: warnings from what the game loaded. */
  const gameCheckTimers = new Map<string, ReturnType<typeof setTimeout>>();
  function scheduleGameChecks(path: string, model: monaco.editor.ITextModel) {
    clearTimeout(gameCheckTimers.get(path));
    if (!path.endsWith('.js') || !settings.gameChecks) {
      monaco.editor.setModelMarkers(model, 'kjslab-checks', []);
      rememberFixes(model, []);
      return;
    }
    gameCheckTimers.set(
      path,
      setTimeout(async () => {
        gameCheckTimers.delete(path);
        if (model.isDisposed()) return;
        const text = model.getValue();
        const findings = await checkAgainstGame(text, scriptTypeOf(path)).catch(() => null);
        if (!findings || model.isDisposed() || model.getValue() !== text) return;
        rememberFixes(model, findings);
        monaco.editor.setModelMarkers(
          model,
          'kjslab-checks',
          findings.map((f) => {
            const from = model.getPositionAt(f.start);
            const to = model.getPositionAt(f.end);
            return { severity: monaco.MarkerSeverity.Warning, message: f.message, startLineNumber: from.lineNumber, startColumn: from.column, endLineNumber: to.lineNumber, endColumn: to.column };
          }),
        );
      }, 600),
    );
  }

  function scheduleSyntaxCheck(path: string, model: monaco.editor.ITextModel) {
    scheduleGameChecks(path, model);
    if (!path.endsWith('.js') || !settings.syntaxChecks) return;
    clearTimeout(syntaxTimers.get(path));
    syntaxTimers.set(
      path,
      setTimeout(async () => {
        syntaxTimers.delete(path);
        if (model.isDisposed()) return;
        try {
          setSyntax(path, model, await checkScript(path, model.getValue()));
        } catch {
          // Only a hint while typing. A game that is gone is reported by the disk check already.
        }
      }, SYNTAX_CHECK_MS),
    );
  }

  /** Reads the problems; `open` shows the panel when there are errors (not for a reload the player did not start here). */
  async function loadProblems(open = true) {
    try {
      problems = await listProblems();
      stale.clear();
      showProblemMarkers();
      if (open && errorCount > 0) problemsOpen = true;
    } catch (error) {
      showError(error);
    }
  }

  /** Opens the script a problem points at and puts the cursor on its line. */
  async function jumpTo(problem: { path: string | null; line: number }) {
    if (!problem.path) return;
    historyOpen = false;
    // From the problems panel over another page (a form, the recipes …): to the code editor.
    const wasAway = away;
    if (wasAway) openEditor();
    await openFile(problem.path);
    if (!editor || current !== problem.path) return;
    // The editor was hidden: let it be shown and measured first, or it paints a stale line.
    if (wasAway) {
      await new Promise((done) => requestAnimationFrame(done));
      editor.layout();
    }
    if (problem.line > 0) {
      editor.revealLineInCenter(problem.line);
      editor.setPosition({ lineNumber: problem.line, column: 1 });
    }
    editor.focus();
  }

  function closeFile(path: string) {
    clearTimeout(syntaxTimers.get(path));
    syntaxTimers.delete(path);
    const index = openOrder.indexOf(path);
    openOrder = openOrder.filter((open) => open !== path);
    syntaxProblems.delete(path);
    openFiles.get(path)?.model.dispose();
    openFiles.delete(path);
    dirty.delete(path);
    conflicts.delete(path);
    blockFiles.delete(path);
    if (current === path) {
      editor?.setModel(null);
      current = null;
      // The neighbouring tab takes over, like in other editors.
      const next = openOrder[Math.min(index, openOrder.length - 1)];
      if (next) openFile(next);
    }
  }

  /** Closing a tab with unsaved changes asks first: they would be lost. */
  async function requestClose(path: string) {
    if (dirty.has(path)) {
      const confirmed = await ask({
        title: t('dialog.closeDirty.title', { name: path.slice(path.lastIndexOf('/') + 1) }),
        message: t('dialog.closeDirty.message'),
        confirmLabel: t('dialog.closeDirty.confirm'),
        danger: true,
      });
      if (confirmed === null) return;
    }
    closeFile(path);
  }

  async function newFile(folder: string) {
    // Templates fitting the folder, if the running game has the events they use.
    const templates = await fileTemplates(folder).catch(() => []);
    let template = '';
    let name = await ask({
      title: t('dialog.newFile.title', { folder: folderLabel(folder) }),
      message: t('dialog.newFile.hint'),
      value: '',
      confirmLabel: t('dialog.create'),
      choices: templates.length > 0 ? [{ value: '', label: t('template.empty') }, ...templates.map((tpl) => ({ value: tpl.content, label: tpl.label }))] : undefined,
      choiceLabel: t('template.label'),
      choice: templates[0]?.content,
      onchoice: (value) => (template = value),
    });
    if (!name) return;
    // Data packs hold JSON; scripts are JavaScript.
    const data = /^data(\/|$)/.test(folder);
    if (!/\.[^/]+$/.test(name)) name += data ? '.json' : '.js';
    const path = join(folder, name);
    try {
      // A template only suits the kind of file it was made for; others start empty.
      await createFile(path, path.endsWith(data ? '.json' : '.js') ? template : '');
      await refreshFiles();
      status = { error: false, text: t('status.created', { path }) };
      await openFile(path);
      if (settings.newJsInBlocks && path.endsWith('.js') && !showBlocks) toggleBlocks();
    } catch (error) {
      showError(error);
    }
  }

  async function newFolder(folder: string) {
    const name = await ask({
      title: t('dialog.newFolder.title', { folder: folderLabel(folder) }),
      value: '',
      confirmLabel: t('dialog.create'),
    });
    if (!name) return;
    const path = join(folder, name);
    try {
      await createFolder(path);
      await refreshFiles();
      status = { error: false, text: t('status.created', { path }) };
    } catch (error) {
      showError(error);
    }
  }

  async function rename(node: TreeNode) {
    const unsaved = openUnder(node.path).find((path) => dirty.has(path));
    if (unsaved) {
      status = { error: true, text: t('error.unsavedRename', { path: unsaved }) };
      return;
    }
    const name = await ask({
      title: t('dialog.rename.title', { name: node.name }),
      message: t('dialog.rename.hint'),
      value: node.name,
      confirmLabel: t('dialog.rename'),
    });
    if (!name || name === node.name) return;
    const target = join(parentOf(node.path), name);
    try {
      await move(node.path, target);
      // Models are keyed by path, so they are reopened under the new one. Nothing is lost: only
      // files without unsaved changes get this far.
      const wasCurrent = current;
      const moved = openUnder(node.path);
      moved.forEach(closeFile);
      await refreshFiles();
      if (wasCurrent && moved.includes(wasCurrent)) {
        await openFile(target + wasCurrent.slice(node.path.length));
      }
      status = { error: false, text: t('status.renamed', { path: target }) };
    } catch (error) {
      showError(error);
    }
  }

  async function remove(node: TreeNode) {
    const hasUnsaved = openUnder(node.path).some((path) => dirty.has(path));
    const confirmed = await ask({
      title: t('dialog.delete.title', { name: node.name }),
      message: t('dialog.delete.message') + (hasUnsaved ? ` ${t('dialog.delete.dirty')}` : ''),
      confirmLabel: t('dialog.delete'),
      danger: true,
    });
    if (confirmed === null) return;
    try {
      await deleteEntry(node.path);
      openUnder(node.path).forEach(closeFile);
      await refreshFiles();
      status = { error: false, text: t('status.deleted', { path: node.path }) };
    } catch (error) {
      showError(error);
    }
  }

  /** node null = the empty space below the tree, which stands for kubejs/ itself. */
  function openMenu(node: TreeNode | null, event: MouseEvent) {
    const folder = node === null ? '' : node.dir ? node.path : null;
    const items: MenuItem[] = [];
    if (folder !== null && canCreateIn(me, folder)) {
      items.push({ label: t('menu.newFile'), action: () => newFile(folder) });
      items.push({ label: t('menu.newFolder'), action: () => newFolder(folder) });
    }
    if (node && canWrite(me, node.path)) {
      // Only editable files can be renamed: the server keeps every file openable.
      if (node.dir || isEditable(node.path)) items.push({ label: t('menu.rename'), action: () => rename(node) });
      items.push({ label: t('menu.delete'), action: () => remove(node), danger: true });
    }
    if (items.length > 0) menu = { x: event.clientX, y: event.clientY, items };
  }

  /** Where the toolbar buttons create things: next to the open file, or at the top. */
  const targetFolder = () => (current ? parentOf(current) : '');

  function showError(error: unknown) {
    let text: string;
    if (error instanceof ApiError && error.status === 401) {
      text = t('error.unauthorized');
      connection = 'unauthorized';
    } else if (error instanceof ApiError && error.status === 403) {
      // The server names the missing permission node; an admin needs that name to grant it.
      const node = error.message.match(/^Missing permission (\S+)$/)?.[1];
      text = node ? t('error.missingPermission', { node }) : t('error.forbidden', { message: error.message });
    } else if (error instanceof ApiError && error.status === 413) {
      text = t('error.tooLarge');
    } else if (error instanceof ApiError && error.status === 400 && error.message.startsWith('Invalid name: ')) {
      text = t('error.invalidName', { name: error.message.slice('Invalid name: '.length) });
    } else if (isOffline(error)) {
      // No answer at all, or the game is shutting down: the banner says so and keeps trying.
      text = t('error.offline');
      connection = 'offline';
    } else {
      text = t('error.generic', { message: error instanceof Error ? error.message : String(error) });
      // Unexpected: the stack in the browser console tells where it came from.
      console.error(error);
    }
    status = { error: true, text };
  }

  // ---- connection to the game: a clear banner when it is gone, and reconnecting by itself
  let connection = $state<Connection>('ok');
  let retrying = $state(false);
  async function reconnect() {
    if (retrying) return;
    retrying = true;
    try {
      const who = await getMe();
      me = who;
      seenReloads = who.reloads ?? null;
      connection = 'ok';
      status = { error: false, text: t('conn.back') };
      if (who.read) {
        await refreshFiles();
        loadProblems();
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) connection = 'unauthorized';
    } finally {
      retrying = false;
    }
  }
  $effect(() => {
    if (connection !== 'offline') return;
    const timer = setInterval(() => void reconnect(), 4000);
    return () => clearInterval(timer);
  });
  // A light heartbeat, so a closed world shows up even when nothing else asks the game.
  $effect(() => {
    if (connection !== 'ok' || !hasToken()) return;
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      getMe()
        .then((who) => {
          if (!who.read) return;
          // Files added or deleted outside the editor show up in the tree.
          void refreshFilesQuietly();
          // A /reload typed in the game or console: its problems replace the old list.
          if (who.reloads !== undefined && seenReloads !== null && who.reloads !== seenReloads) void loadProblems(false);
          seenReloads = who.reloads ?? null;
        })
        .catch((error) => {
          if (isOffline(error) || error instanceof ApiError) showError(error);
        });
    }, 10000);
    return () => clearInterval(timer);
  });

  /** The game's reload count when the problems were last read (see the heartbeat). */
  let seenReloads: number | null = null;

  /** The file list again, without a message on failure; the tree only changes when the list did. */
  async function refreshFilesQuietly() {
    try {
      const next = await listFiles();
      if (JSON.stringify(next) !== JSON.stringify($state.snapshot(entries))) entries = next;
    } catch {
      // The next look, or the ↻ button, tries again.
    }
  }

  async function refreshFiles() {
    try {
      entries = await listFiles();
      filesFailed = null;
    } catch (error) {
      entries = [];
      filesFailed = error instanceof ApiError && error.status === 403 ? 'denied' : 'failed';
      showError(error);
    }
  }

  /**
   * Opens a file in a tab. With `allowNew`, a file that is not there yet opens empty and is only
   * made on disk by its first save, so a cancelled form or list leaves no empty file behind.
   */
  async function openFile(path: string, allowNew = false) {
    if (!editor) return;
    // A picture under assets/ opens in the texture editor, not as text.
    if (isPicture(path)) {
      textureEdit = { path, resolve: () => (textureEdit = null) };
      return;
    }
    try {
      let file = openFiles.get(path);
      const read = file
        ? null
        : await readFile(path).catch((error) => {
            if (allowNew && error instanceof ApiError && error.status === 404) return { content: '', hash: MISSING };
            throw error;
          });
      // Two quick opens of the same file both wait for it above; only the first makes the model.
      file ??= openFiles.get(path);
      if (!file && read) {
        const { content, hash } = read;
        const uri = monaco.Uri.parse(`file:///${path}`);
        // A model this page no longer tracks (left over from a hot reload during development) is replaced.
        monaco.editor.getModel(uri)?.dispose();
        const model = monaco.editor.createModel(content, languageFor(path), uri);
        // An empty or new file would get the system's line ends (CRLF on Windows); scripts use LF.
        if (!content.includes('\r\n')) model.setEOL(monaco.editor.EndOfLineSequence.LF);
        file = { model, savedVersion: model.getAlternativeVersionId(), hash };
        const opened = file;
        // Undo back to the saved text clears the marker again, which a plain "changed" flag would not.
        model.updateOptions({ tabSize: settings.tabSize, indentSize: settings.tabSize });
        model.onDidChangeContent(() => {
          if (model.getAlternativeVersionId() === opened.savedVersion) dirty.delete(path);
          else dirty.add(path);
          scheduleSyntaxCheck(path, model);
          scheduleAutosave(path);
        });
        openFiles.set(path, file);
        if (!openOrder.includes(path)) openOrder = [...openOrder, path];
        setMarkers(model, 'kubejs', problems.filter((problem) => problem.path === path && problem.line > 0));
        scheduleSyntaxCheck(path, model);
      }
      if (!file) return;
      editor.setModel(file.model);
      editor.focus();
      current = path;
    } catch (error) {
      showError(error);
    }
  }

  /** Resolves true once the current file is saved. */
  async function save(target?: unknown): Promise<boolean> {
    // A path saves that file; anything else (a click, the key) saves the open one.
    const path = typeof target === 'string' ? target : current;
    const file = path ? openFiles.get(path) : undefined;
    if (!path || !file || busy) return false;
    busy = true;
    saves++;
    try {
      if (settings.formatOnSave && path.endsWith('.js') && editor?.getModel() === file.model && path === current) {
        await editor.getAction('editor.action.formatDocument')?.run();
      }
      const version = file.model.getAlternativeVersionId();
      const text = file.model.getValue();
      const syntaxError = await firstSyntaxError(path, file.model, text);
      if (syntaxError) {
        const confirmed = await ask({
          title: t('dialog.syntax.title', { path }),
          message: t('dialog.syntax.message', { line: String(syntaxError.line), message: syntaxError.message }),
          confirmLabel: t('dialog.saveAnyway'),
          danger: true,
        });
        if (confirmed === null) return false;
      }
      const wasNew = file.hash === MISSING;
      file.hash = await writeFile(path, text, file.hash);
      file.savedVersion = version;
      if (wasNew) await refreshFiles();
      if (file.model.getAlternativeVersionId() === version) dirty.delete(path);
      conflicts.delete(path);
      if (problems.some((problem) => problem.path === path)) {
        stale.add(path);
        showProblemMarkersFor(path);
      }
      status = { error: false, text: t('status.saved', { path }) };
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.status === 412) await recordConflict(path);
      else showError(error);
      return false;
    } finally {
      busy = false;
    }
  }

  /**
   * Parses the text about to be saved and refreshes its markers. A failed check never blocks a
   * save: the check is a help, not a gate.
   */
  async function firstSyntaxError(
    path: string,
    model: monaco.editor.ITextModel,
    text: string,
  ): Promise<SyntaxProblem | undefined> {
    if (!path.endsWith('.js')) return undefined;
    try {
      const found = await checkScript(path, text);
      setSyntax(path, model, found);
      return found.find((problem) => problem.severity === 'error');
    } catch {
      return undefined;
    }
  }

  /** Reads what is on disk now and shows the conflict view for the file. */
  async function recordConflict(path: string) {
    let diskText: string | null = null;
    let diskHash = MISSING;
    try {
      const disk = await readFile(path);
      diskText = disk.content;
      diskHash = disk.hash;
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 404)) {
        showError(error);
        return;
      }
    }
    conflicts.set(path, { diskText, diskHash });
    status = { error: true, text: t('status.conflict', { path }) };
  }

  /**
   * Swaps the editor's text for the disk content as one edit, so Ctrl+Z brings the old text back,
   * and marks the result as saved.
   */
  function replaceWithDisk(path: string, file: OpenFile, text: string, hash: string) {
    file.model.pushEditOperations([], [{ range: file.model.getFullModelRange(), text }], () => null);
    file.savedVersion = file.model.getAlternativeVersionId();
    file.hash = hash;
    dirty.delete(path);
    conflicts.delete(path);
  }

  /**
   * Compares the open files with the disk. Files without unsaved changes simply follow the disk;
   * the others get the conflict view.
   */
  async function checkDisk() {
    if (checking || busy || openFiles.size === 0) return;
    checking = true;
    const savesBefore = saves;
    try {
      const hashes = await fileHashes([...openFiles.keys()]);
      for (const [path, hash] of Object.entries(hashes)) {
        const file = openFiles.get(path);
        if (busy || saves !== savesBefore) return;
        if (!file || hash === file.hash || conflicts.get(path)?.diskHash === hash) continue;
        if (dirty.has(path) || hash === MISSING) {
          await recordConflict(path);
          continue;
        }
        const disk = await readFile(path);
        // The user may have typed or saved while the file loaded.
        if (openFiles.get(path) !== file || dirty.has(path) || busy || saves !== savesBefore) continue;
        replaceWithDisk(path, file, disk.content, disk.hash);
        status = { error: false, text: t('status.reloadedFromDisk', { path }) };
      }
    } catch (error) {
      showError(error);
    } finally {
      checking = false;
    }
  }

  /** Conflict view: save the editor's text over whatever is on disk now. */
  async function keepMine(path: string) {
    const conflict = conflicts.get(path);
    const file = openFiles.get(path);
    if (!conflict || !file) return;
    file.hash = conflict.diskHash;
    await save();
  }

  /** Conflict view: drop the editor's text and take the disk version. */
  function loadDisk(path: string) {
    const conflict = conflicts.get(path);
    const file = openFiles.get(path);
    if (!conflict || !file || conflict.diskText === null) return;
    replaceWithDisk(path, file, conflict.diskText, conflict.diskHash);
    status = { error: false, text: t('status.loadedFromDisk', { path }) };
  }

  /**
   * Puts an earlier version into the editor and saves it. Done as an edit, so Ctrl+Z still brings
   * back what was there, and the save keeps the replaced content in the history.
   */
  async function restoreVersion(text: string, version: Version): Promise<boolean> {
    const path = current;
    const file = path ? openFiles.get(path) : undefined;
    if (!path || !file) return false;
    const time = formatTime(version.time);
    const confirmed = await ask({
      title: t('dialog.restoreVersion.title', { time }),
      message: t('dialog.restoreVersion.message') + (dirty.has(path) ? ` ${t('dialog.restoreVersion.dirty')}` : ''),
      confirmLabel: t('dialog.restore'),
    });
    if (confirmed === null) return false;
    file.model.pushEditOperations([], [{ range: file.model.getFullModelRange(), text }], () => null);
    if (!(await save())) return false;
    status = { error: false, text: t('status.versionRestored', { path, time }) };
    return true;
  }

  async function restoreTrashEntry(entry: TrashEntry) {
    trashOpen = false;
    try {
      let restored: string;
      try {
        restored = await restoreFromTrash(entry.id);
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 409)) throw error;
        const name = await ask({
          title: t('dialog.restoreAs.title', { path: entry.path }),
          message: t('dialog.restoreAs.message'),
          value: entry.path,
          confirmLabel: t('dialog.restore'),
        });
        if (!name) return;
        restored = await restoreFromTrash(entry.id, name);
      }
      await refreshFiles();
      status = { error: false, text: t('status.restored', { path: restored }) };
      if (!entry.dir) await openFile(restored);
    } catch (error) {
      showError(error);
    }
  }

  async function reloadScripts(scope?: 'server-scripts') {
    if (reloading) return;
    reloading = true;
    reloadProgress = 'running';
    status = { error: false, text: t('status.reloading') };
    let failed = true;
    try {
      problems = await reload(scope);
      failed = false;
      // Recipes, tags and data may have changed: the browser and the pickers fetch them again.
      // A scripts-only reload reads none of that again.
      if (!scope) {
        forgetReloadable();
        forgetChecks();
      }
      stale.clear();
      showProblemMarkers();
      const warnings = problems.length - errorCount;
      status = {
        error: errorCount > 0,
        text: t(scope ? 'status.reloadedScripts' : 'status.reloaded', { errors: String(errorCount), warnings: String(warnings) }),
      };
      if (problems.length > 0) problemsOpen = true;
    } catch (error) {
      showError(error);
    } finally {
      reloading = false;
      showReloadResult(failed || errorCount > 0 ? 'error' : 'ok');
    }
  }

  /** Opens a search hit with the found text selected. */
  async function openMatch(match: { path: string; line: number; column: number; length: number }) {
    await openFile(match.path);
    if (!editor || current !== match.path) return;
    const range = new monaco.Range(match.line, match.column, match.line, match.column + match.length);
    editor.setSelection(range);
    editor.revealRangeInCenter(range);
    editor.focus();
  }

  async function confirmReplace(count: number, files: number, skipped: string[]): Promise<boolean> {
    const confirmed = await ask({
      title: t('dialog.replace.title', { count: String(count), files: String(files) }),
      message: t('dialog.replace.message') + (skipped.length > 0 ? ` ${t('dialog.replace.skipped', { files: skipped.join(', ') })}` : ''),
      confirmLabel: t('dialog.replace.confirm'),
      danger: true,
    });
    return confirmed !== null;
  }

  /** Open files that were replaced in: the editor shows the new text (Ctrl+Z brings the old back). */
  async function afterReplace(done: { path: string; count: number; hash: string }[]) {
    for (const { path } of done) {
      const file = openFiles.get(path);
      if (!file || dirty.has(path)) continue;
      try {
        const disk = await readFile(path);
        replaceWithDisk(path, file, disk.content, disk.hash);
      } catch (error) {
        showError(error);
      }
    }
    const total = done.reduce((sum, f) => sum + f.count, 0);
    status = { error: false, text: t('status.replaced', { count: String(total), files: String(done.length) }) };
  }

  /** Whether reloading picks up this file: server scripts and data load with /reload. */
  const reloadable = (path: string | null) =>
    path !== null && /^(server_scripts|data)\//i.test(path) && me?.reload === true;

  /** The check loop in one step: save, reload, see what KubeJS says. */
  /** `full` forces the whole reload where the quick one would do. */
  async function saveAndReload(full = false) {
    if (!reloadable(current)) return;
    if (dirty.has(current!) && !(await save())) return;
    await reloadScripts(!full && quickReload(current) ? 'server-scripts' : undefined);
  }

  /** After a form saved: like Save & reload in the code editor, only the scripts when that is enough. */
  async function reloadAfterForm(paths: string[]) {
    let quick = paths.length > 0;
    for (const path of paths) {
      if (!quick) break;
      const text = openFiles.get(path)?.model.getValue() ?? (await readFile(path).catch(() => null))?.content;
      quick = text != null && canReloadScriptsOnly(path, text);
    }
    await reloadScripts(quick ? 'server-scripts' : undefined);
  }

  /** Only the scripts need to run again (the file does nothing but listen to live events). */
  function quickReload(path: string | null): boolean {
    const text = path ? openFiles.get(path)?.model.getValue() : undefined;
    return path !== null && text !== undefined && canReloadScriptsOnly(path, text);
  }

  // "+ add" in any form puts the cursor into the new row.
  onMount(installFocusNewRow);

  onMount(() => {
    editor = monaco.editor.create(container, {
      model: null,
      theme: geodeTheme(),
      fontFamily: "'IBM Plex Mono', Consolas, monospace",
      automaticLayout: true,
      minimap: { enabled: false },
      fontSize: 14,
      tabSize: 2,
      // Ids live in strings, so suggestions there should come up while typing, not only on Ctrl+Space.
      quickSuggestions: { other: true, comments: false, strings: true },
    });
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, save);
    editor.onDidBlurEditorWidget(() => {
      if (settings.autosave === 'blur' && current && dirty.has(current) && !busy) save();
    });
    bindKeys();
    applyEditorSettings();
    registerIdCompletion();
    registerHover();
    registerFixes();
    registerSnippets();

    const warnUnsaved = (event: BeforeUnloadEvent) => {
      if (dirty.size > 0) event.preventDefault();
    };
    window.addEventListener('beforeunload', warnUnsaved);

    // Other editors may change files at any time; look again on return to the tab and every few
    // seconds while it is visible.
    const onFocus = () => {
      if (!hasToken()) return;
      refreshFiles();
      checkDisk();
    };
    window.addEventListener('focus', onFocus);
    const timer = setInterval(() => {
      if (hasToken() && document.visibilityState === 'visible') checkDisk();
    }, DISK_CHECK_MS);

    if (hasToken()) {
      getMe()
        .then((who) => {
          me = who;
          seenReloads = who.reloads ?? null;
          // Tells the forms which game they write for (1.21.1 or 1.20.1) before the first one opens.
          loadMeta().catch(() => {});
          if (who.read) {
            refreshFiles();
            loadProblems();
          } else filesFailed = 'denied';
        })
        .catch((error) => {
          // Without any right on this server the file list is not empty, it is closed.
          if (error instanceof ApiError && error.status === 403) filesFailed = 'denied';
          showError(error);
        });
    } else {
      status = { error: true, text: t('error.noToken') };
      connection = 'noToken';
    }

    return () => {
      window.removeEventListener('beforeunload', warnUnsaved);
      window.removeEventListener('focus', onFocus);
      clearInterval(timer);
      editor?.dispose();
    };
  });

  // Completion and checks follow the open file's folder: server scripts see server names, and so on.
  // Other files in kubejs/ get the server's, the most complete set.
  $effect(() => {
    const path = current;
    if (!path?.endsWith('.js') || !wikiAllowed) return;
    useTypings(scriptTypeOf(path) ?? 'server').catch(() => {
      // Without typings the editor still works, just without completion for KubeJS names.
    });
  });

  // Files the player may not change open read-only, so nothing is typed that cannot be saved.
  $effect(() => {
    // In the block view the blocks write the code; typing beside them would be overwritten.
    editor?.updateOptions({ readOnly: readOnly || showBlocks });
  });

  $effect(() => {
    document.documentElement.lang = locale.lang;
  });
</script>

<div class="app" style:--rail-w={railIcons ? '56px' : '184px'} style:--aside-w={`${layout.aside}px`} style:--blocks-w={`${layout.blocks}%`} style:--problems-h={`${layout.problems}px`} style:--console-h={`${layout.console}px`}>
  <Rail active={railArea(route)} collapsed={railIcons} ontoggle={narrow ? undefined : () => setRailCollapsed(!rail.collapsed)}>
    {#snippet status()}
      <RailStatus
        progress={reloadProgress}
        offline={connection !== 'ok'}
        unauthorized={connection === 'unauthorized'}
        errors={panelErrors}
        warnings={panelProblems.filter((p) => p.severity !== 'error' && !p.stale).length}
        canReload={me?.reload === true}
        {reloading}
        {problemsOpen}
        onreload={reloadFromRail}
        onproblems={() => (problemsOpen = !problemsOpen)}
        collapsed={railIcons}
      >
        {#snippet menu()}
          <AppMenu
            up
            user={me?.name ?? null}
            {consoleOpen}
            onconsole={() => (consoleOpen = !consoleOpen)}
            onlang={toggleLang}
            onsettings={() => (settingsOpen = true)}
            ongamefiles={me?.game ? () => (gameFilesOpen = true) : undefined}
            onactivity={me?.game ? () => (activityOpen = true) : undefined}
            onshare={me?.read ? () => (shareOpen = true) : undefined}
          >
          </AppMenu>
        {/snippet}
      </RailStatus>
    {/snippet}
  </Rail>

  {#if !inStart}
    <TopBar crumbs={crumbs} progress={reloadProgress} onsearch={() => (searchOpen = true)}>
      {#snippet actions()}
        {#if pending.length > 0}
          <button class="collected" onclick={reviewCollected} title={t('collect.reviewHint')}>{t('collect.review', { count: String(pending.length) })}</button>
        {/if}
      {/snippet}
    </TopBar>
  {/if}

  {#if inStart}
    <section class="wiki-area">
      <HubPage
        meta={hubMeta}
        {recipeCount}
        problems={panelProblems.filter((p) => !p.stale)}
        canWrite={(path) => canWrite(me, path)}
        {wikiAllowed}
        onstart={(id) => void startTask(id)}
        onsearch={() => (searchOpen = true)}
        onopenrecent={openRecent}
        offline={connection !== 'ok'}
        progress={reloadProgress}
        paths={filePaths}
        read={async (path) => openFiles.get(path)?.model.getValue() ?? (await readFile(path)).content}
        player={me?.name ?? null}
        onopenproblem={(problem) => {
          openEditor();
          void jumpTo(problem);
        }}
      >
      </HubPage>
    </section>
  {/if}
  {#if inBuild && route.id}
    <!-- Form pages render here (FormShell moves itself in), or what was saved. -->
    <section class="wiki-area form-page" id="form-page" oninput={() => (formMode.touched = true)} onchange={() => (formMode.touched = true)}>
      <AreaBand area={railArea(route)} />
      {#if formMode.done}
        <FormDone
          paths={formMode.done.paths}
          icon={pageTaskIcon}
          canReload={me?.reload === true}
          {reloading}
          onreload={() => void reloadAfterForm(formMode.done?.paths ?? [])}
          oneditor={() => {
            const path = formMode.done?.paths[0];
            endPageTask();
            openEditor();
            if (path) void openFile(path);
          }}
          onback={() => (location.hash = formMode.task === PACK_EDIT ? '#/pack' : '#/start')}
          backLabel={formMode.task === PACK_EDIT ? t('form.done.backToPack') : undefined}
          onagain={formMode.task === PACK_EDIT
            ? undefined
            : () => {
                const task = formMode.task;
                if (task) void startTask(task);
              }}
        />
      {/if}
    </section>
  {/if}
  {#if inBuild && !route.id}
    <section class="wiki-area">
      <AreaBand area={railArea(route)} />
      <BuildPage onstart={(id) => void startTask(id)} canWrite={(path) => canWrite(me, path)} />
    </section>
  {/if}
  {#if inDenied}
    <section class="wiki-area">
      <AreaBand area={railArea(route)} />
      <div class="no-access">
        <h2 class="pixel">{t('access.denied.title')}</h2>
        <p>{t('access.denied.text')}</p>
        <button type="button" onclick={openStart}>{t('access.denied.back')}</button>
      </div>
    </section>
  {/if}
  {#if inPack}
    <section class="wiki-area">
      <AreaBand area={railArea(route)} />
      <PackPage
        paths={entries.filter((e) => !e.dir).map((e) => e.path)}
        read={async (path) => openFiles.get(path)?.model.getValue() ?? (await readFile(path)).content}
        onopen={(card) => void openPackCard(card)}
        onstart={openStart}
        unreadable={filesFailed === null ? null : t(filesFailed === 'denied' ? 'files.denied' : 'files.failed')}
      />
    </section>
  {/if}
  {#if inRecipes}
    <section class="wiki-area tool-page">
      <AreaBand area={railArea(route)} />
      <PageHeader compact icon="minecraft:knowledge_book" title={pageTitle('recipes')} text={pageText('recipes')} />
      <RecipeBrowser
        canRemove={canWrite(me, 'server_scripts/x.js')}
        onremove={addRemovals}
        onedit={(id, mode) => recipeFromBrowser(id, mode)}
        onnew={() => recipeFromBrowser(null, 'new')}
        onerror={showError}
        type={route.id}
      />
    </section>
  {/if}
  {#if inObjects}
    <section class="wiki-area tool-page">
      <AreaBand area={railArea(route)} />
      <PageHeader compact icon="minecraft:book" title={pageTitle('objects')} text={pageText('objects')} />
      <ObjectsPage
        paths={entries.filter((e) => !e.dir).map((e) => e.path)}
        read={async (path) => openFiles.get(path)?.model.getValue() ?? (await readFile(path)).content}
        onopen={(path, line) => {
          openEditor();
          jumpTo({ path, line });
        }}
        onchange={writeWholeFiles}
        pick={pickFor}
        canWrite={canWrite(me, 'assets/x.json')}
        onerror={showError}
      />
    </section>
  {/if}
  {#if inInspect}
    <section class="wiki-area">
      <AreaBand area={railArea(route)} />
      {#key route.id}
        <InspectPage
          id={route.id}
          canEdit={canWrite(me, 'startup_scripts/x.js')}
          onrecipes={(id, as) => {
            pageFocus.recipeItem = id;
            pageFocus.recipeAs = as;
            openRecipes();
          }}
          ontag={(tag) => {
            pageFocus.tag = tag;
            openTags();
          }}
          onchange={(kind, id) => void startTask(`modifyItem:${kind}:${id}`)}
          onloot={(table) => void startTask(`lootTable:${table}`)}
          onobjects={(id) => {
            pageFocus.objectQuery = id;
            openObjects();
          }}
          onwiki={(registry) => openWiki('registry', registry)}
          onerror={showError}
        />
      {/key}
    </section>
  {/if}
  {#if inTags}
    <section class="wiki-area tool-page">
      <AreaBand area={railArea(route)} />
      <PageHeader compact icon="minecraft:name_tag" title={pageTitle('tags')} text={pageText('tags')} />
      <TagBrowser canWrite={canWrite(me, 'server_scripts/x.js')} onwrite={addTagChanges} pick={pickFor} onerror={showError} />
    </section>
  {/if}
  {#if inWiki}
    <section class="wiki-area">
      <AreaBand area={railArea(route)} />
      <Wiki canEditRecipes={canWrite(me, 'server_scripts/x.js')} oneditrecipe={(id, mode) => recipeFromBrowser(id, mode)} onteachschema={canWrite(me, 'startup_scripts/x.js') ? (type) => void teachSchema(type) : undefined} />
    </section>
  {/if}

  <aside
    class:hidden={away}
    oncontextmenu={(event) => {
      event.preventDefault();
      openMenu(null, event);
    }}
  >
    <div class="aside-switch" role="tablist">
      <button role="tab" class="switch" class:on={asideView === 'files'} aria-selected={asideView === 'files'} onclick={() => (asideView = 'files')}>{t('files.title')}</button>
      <button role="tab" class="switch" class:on={asideView === 'search'} aria-selected={asideView === 'search'} onclick={() => (asideView = 'search')}>{t('search.title')}</button>
    </div>
    {#if asideView === 'search'}
      <SearchPanel
        onopen={openMatch}
        canWrite={(path) => canWrite(me, path)}
        {dirty}
        confirm={confirmReplace}
        onreplaced={afterReplace}
        onerror={showError}
      />
    {:else}
    <div class="aside-head">
      <span class="aside-title"></span>
      <button class="icon" onclick={() => newFile(targetFolder())} disabled={!canCreateIn(me, targetFolder())} title={t('action.newFile')} aria-label={t('action.newFile')}>+</button>
      <button class="icon" onclick={() => newFolder(targetFolder())} disabled={!canCreateIn(me, targetFolder())} title={t('action.newFolder')} aria-label={t('action.newFolder')}>⊞</button>
      <button class="icon" onclick={refreshFiles} title={t('action.refresh')} aria-label={t('action.refresh')}>⟳</button>
      <button class="icon" onclick={() => (trashOpen = true)} title={t('action.trash')} aria-label={t('action.trash')}>🗑</button>
    </div>
    {#if filesFailed}
      <p class="empty">{t(filesFailed === 'denied' ? 'files.denied' : 'files.failed')}</p>
    {:else if entries.length === 0 && hasToken()}
      <p class="empty">{t('files.empty')}</p>
    {:else}
      <FileTree nodes={tree} selected={current} {dirty} onopen={openFile} oncontext={openMenu} />
    {/if}
    {/if}
  </aside>

  <div class="split-aside" class:hidden={away}>
    <Splitter direction="x" onstart={startDrag('aside')} ondrag={(d) => setLayout('aside', dragStart + d)} onreset={resetLayout('aside')} />
  </div>

  <main class:hidden={away}>
    <AreaBand area="editor" size="strip" />
    {#if tabs.length > 0}
      <TabBar {tabs} {current} onselect={openFile} onclose={requestClose} />
    {/if}
    {#if current}
      <EditorToolbar
        path={current}
        scriptType={scriptTypeOf(current)}
        dirty={dirty.has(current)}
        {readOnly}
        {showBlocks}
        canBlocks={canShowBlocks(current)}
        canForm={formKind !== null}
        canOptions={hasScriptOptions(current)}
        {historyOpen}
        reloadable={reloadable(current)}
        quick={quickReload(current)}
        {busy}
        {reloading}
        keySaveReload={settings.keySaveReload}
        ontoggleblocks={toggleBlocks}
        onform={formAtCursor}
        onpick={openPicker}
        onoptions={() => (scriptOptionsOpen = true)}
        onhistory={() => (historyOpen = !historyOpen)}
        onsave={save}
        onsavereload={(full) => saveAndReload(full)}
      />
    {/if}
    {#if colleagues.length > 0}
      <div class="presence" role="status">{t('presence.note', { names: colleagues.join(', ') })}</div>
    {/if}
    <div class="stage" bind:this={stageEl}>
    {#if showBlocks && current}
      {#key current}
        <BlockView
          bind:this={blockView}
          path={current}
          model={openFiles.get(current)!.model}
          ask={(message, value) => ask({ title: t('blocks.dialog.title'), message, value, confirmLabel: t('blocks.dialog.ok') })}
          pick={pickFor}
          recipeForm={openForm}
          onsave={save}
          onpickid={openPicker}
          onerror={showError}
        />
      {/key}
    {/if}
    <div class="editor" class:beside={showBlocks} bind:this={container}></div>
    {#if showBlocks && current}
      <div class="split-blocks">
        <Splitter
          direction="x"
          onstart={startDrag('blocks')}
          ondrag={(d) => setLayout('blocks', dragStart + (d / (stageEl?.clientWidth || 1)) * 100)}
          onreset={resetLayout('blocks')}
        />
      </div>
    {/if}
    {#if !current}
      <p class="placeholder">{t('editor.placeholder')}</p>
    {/if}
    {#if current && conflicts.has(current) && openFiles.has(current)}
      {@const path = current}
      {#key path}
        <ConflictPanel
          {path}
          model={openFiles.get(path)!.model}
          diskText={conflicts.get(path)!.diskText}
          onkeep={() => keepMine(path)}
          onload={() => loadDisk(path)}
          onclosefile={() => closeFile(path)}
          others={others[path] ?? []}
          onsave={() => keepMine(path)}
        />
      {/key}
    {:else if historyOpen && current && openFiles.has(current)}
      {#key current}
        <HistoryPanel
          path={current}
          model={openFiles.get(current)!.model}
          onrestore={restoreVersion}
          onsave={save}
          onclose={() => (historyOpen = false)}
          onerror={showError}
        />
      {/key}
    {/if}
    </div>
  </main>

  {#if problemsOpen}
    <div class="split-bottom problems-split">
      <Splitter direction="y" onstart={startDrag('problems')} ondrag={(d) => setLayout('problems', dragStart - d)} onreset={resetLayout('problems')} />
    </div>
    <ProblemsPanel problems={panelProblems} onjump={jumpTo} onclose={() => (problemsOpen = false)} />
  {/if}
  {#if consoleOpen}
    <div class="split-bottom console-split">
      <Splitter direction="y" onstart={startDrag('console')} ondrag={(d) => setLayout('console', dragStart - d)} onreset={resetLayout('console')} />
    </div>
    <ConsolePanel onclose={() => (consoleOpen = false)} onreloaded={() => loadProblems()} />
  {/if}

  <footer class:error={status?.error}>
    {#if status?.text}
      {#key status}
        <span class="status-msg"><span class="status-dot"></span>{status.text}</span>
      {/key}
    {/if}
  </footer>
</div>

{#if menu}
  <ContextMenu x={menu.x} y={menu.y} items={menu.items} onclose={() => (menu = null)} />
{/if}
{#if recipeForm}
  <RecipeForm request={recipeForm.request} catalog={recipeForm.catalog} pick={pickFor} />
{/if}
{#if smallFormRequest}
  <SmallForm request={smallFormRequest} pick={pickFor} />
{/if}
{#if ruleFormRequest}
  <RuleForm request={ruleFormRequest} pick={pickFor} />
{/if}
{#if spawnFormRequest}
  <SpawnForm request={spawnFormRequest} pick={pickFor} />
{/if}
{#if dropsFormRequest}
  <DropsForm request={dropsFormRequest} pick={pickFor} />
{/if}
{#if creativeForm}
  <CreativeForm request={creativeForm} pick={pickFor} />
{/if}
{#if viewerForm}
  <ViewerForm request={viewerForm} pick={pickFor} />
{/if}
{#if settingsOpen}
  <SettingsDialog onclose={() => (settingsOpen = false)} />
{/if}
{#if changePreview}
  <ChangePreview request={changePreview} />
{/if}
{#if lootForm}
  <LootForm request={lootForm} pick={pickFor} loadTable={getLootTable} onerror={showError} />
{/if}
{#if callForm}
  <CallForm request={callForm} pick={pickFor} />
{/if}
{#if builderForm}
  <BuilderForm request={builderForm.request} catalog={builderForm.catalog} pick={pickFor} />
{/if}
{#if textureEdit}
  <TextureEditor request={textureEdit} pick={pickFor} />
{/if}
{#if modifyForm}
  <ModifyForm request={modifyForm.request} catalog={modifyForm.catalog} pick={pickFor} />
{/if}
{#if tierFormRequest}
  <TierForm request={tierFormRequest} pick={pickFor} />
{/if}
{#if armorTierFormRequest}
  <ArmorTierForm request={armorTierFormRequest} pick={pickFor} />
{/if}
{#if oreForm}
  <OreForm request={oreForm} pick={pickFor} />
{/if}
{#if advancementForm}
  <AdvancementForm request={advancementForm} pick={pickFor} tree={chooseAdvancementInTree} />
{/if}
{#if advTree}
  <AdvancementTreeDialog onpick={advTree.resolve} onerror={showError} />
{/if}

{#if damageTypeForm}
  <DamageTypeForm request={damageTypeForm} />
{/if}
{#if biomeForm}
  <BiomeForm request={biomeForm} pick={pickFor} />
{/if}
{#if paintingForm}
  <PaintingForm request={paintingForm} pick={pickFor} />
{/if}
{#if soundForm}
  <SoundForm request={soundForm} />
{/if}
{#if trimForm}
  <TrimForm request={trimForm} pick={pickFor} />
{/if}
{#if debugLinesForm}
  <DebugLinesForm request={debugLinesForm} />
{/if}
{#if configForm}
  <ConfigForm request={configForm} pick={pickFor} />
{/if}
{#if teachForm}
  <TeachSchemaForm request={teachForm} />
{/if}
{#if langFormRequest}
  <LangForm request={langFormRequest} pick={pickFor} />
{/if}
<!-- A picker belongs to the page it was opened on; going to another page closes it. -->
<svelte:window
  onhashchange={() => {
    if (!pickerOpen || location.hash === pickerHash) return;
    pickerOpen = false;
    pickerResolve?.(null);
    pickerResolve = null;
  }}
/>
{#if pickerOpen}
  <Picker
    initial={pickerKind}
    registry={pickerRegistry}
    forField={pickerForField}
    onpick={(pick) => {
      pickerOpen = false;
      if (pickerResolve) {
        pickerResolve(pick);
        pickerResolve = null;
      } else if (editor) insertId(editor, pick);
    }}
    onclose={() => {
      pickerOpen = false;
      if (pickerResolve) {
        pickerResolve(null);
        pickerResolve = null;
      } else editor?.focus();
    }}
  />
{/if}
<ConnectionBanner state={connection} {retrying} onretry={() => void reconnect()} />
{#if searchOpen}
  <TaskSearch
    onclose={() => (searchOpen = false)}
    onstart={(id) => void startTask(id)}
    canWrite={(path) => canWrite(me, path)}
    {wikiAllowed}
    paths={filePaths}
    read={async (path) => openFiles.get(path)?.model.getValue() ?? (await readFile(path)).content}
    onopencard={(card) => void openPackCard(card)}
    onopenfile={(path) => void openRecent({ kind: 'file', path, at: Date.now() })}
  />
{/if}
{#if shareOpen}
  <ShareDialog
    paths={filePaths}
    read={async (path) => openFiles.get(path)?.model.getValue() ?? (await readFile(path)).content}
    canWrite={(path) => canWrite(me, path)}
    onapply={writeFilesTogether}
    onerror={showError}
    onclose={() => {
      shareOpen = false;
      void refreshFiles();
    }}
  />
{/if}

{#if activityOpen}
  <ActivityDialog
    onclose={() => (activityOpen = false)}
    onerror={showError}
    onhistory={(path) => {
      openEditor();
      void openFile(path).then(() => (historyOpen = true));
    }}
  />
{/if}

{#if gameFilesOpen}
  <GameFilesDialog onclose={() => (gameFilesOpen = false)} onerror={showError} />
{/if}

{#if scriptOptionsOpen && current && openFiles.get(current)}
  <ScriptOptions path={current} text={openFiles.get(current)!.model.getValue()} onapply={applyScriptOptions} onclose={() => (scriptOptionsOpen = false)} />
{/if}

{#if trashOpen}
  <TrashDialog onrestore={restoreTrashEntry} onclose={() => (trashOpen = false)} onerror={showError} />
{/if}
{#if dialog}
  {#key dialog}
    <Dialog request={dialog} />
  {/key}
{/if}

<style>
  .app {
    display: grid;
    grid-template-columns: var(--rail-w, 184px) var(--aside-w, 260px) minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr) auto auto auto;
    grid-template-areas:
      'rail header header'
      'rail aside main'
      'rail problems problems'
      'rail console console'
      'rail footer footer';
    transition: grid-template-columns var(--dur) var(--ease);
    height: 100vh;
    height: 100svh;
  }
  /* Drag handles: they sit on the edge between two panels and take no room themselves. */
  .split-aside {
    grid-area: aside;
    position: relative;
    pointer-events: none;
    z-index: 6;
  }
  .split-aside :global(.splitter) {
    left: 100%;
    pointer-events: auto;
  }
  .split-blocks {
    position: absolute;
    top: 0;
    bottom: 0;
    left: var(--blocks-w, 60%);
    width: 0;
    z-index: 6;
  }
  .split-bottom {
    position: relative;
    height: 0;
    z-index: 6;
  }
  .problems-split {
    grid-area: problems;
    align-self: start;
  }
  .console-split {
    grid-area: console;
    align-self: start;
  }
  /* Browsers fill the page under a slim header. */
  .tool-page > :global(:last-child) {
    flex: 1;
    min-height: 0;
  }
  .wiki-area {
    grid-area: 2 / 2 / 3 / 4;
    min-height: 0;
    min-width: 0;
    /* A page taller than its area scrolls here, never the whole window: the status bar stays at the bottom. */
    overflow-y: auto;
    /* The band on top and the page share the height: a page that scrolls on its own gets what is
       left, so there is never a second scrollbar beside its own. */
    display: flex;
    flex-direction: column;
    /* Every page rises in when it opens. */
    animation: rise-in var(--dur) var(--ease);
  }
  .wiki-area > :global(*) {
    width: 100%;
    box-sizing: border-box;
  }
  /* Kept in the page while the wiki is open, so open files and their undo history stay. */
  .hidden {
    display: none !important;
  }
  aside {
    grid-area: aside;
    overflow: auto;
    background: var(--bar);
    border-right: 1px solid var(--line);
  }
  .aside-title {
    flex: 1;
  }
  .aside-head {
    display: flex;
    gap: 2px;
    align-items: center;
    padding: 8px 8px 4px 12px;
    color: var(--text-muted);
    font-size: 13px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .empty {
    padding: 0 12px;
    color: var(--text-muted);
  }
  main {
    grid-area: main;
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }
  .presence {
    padding: 5px 14px;
    background: var(--warn-tint);
    border-bottom: 1px solid var(--warn);
    color: var(--text);
    font-size: 13px;
  }
  .stage {
    position: relative;
    flex: 1;
    min-height: 0;
  }
  .aside-switch {
    display: flex;
    gap: 2px;
    padding: 6px 8px 0;
  }
  .switch {
    flex: 1;
    padding: 3px 0;
    font-size: 13px;
    background: none;
    color: var(--text-muted);
    border-bottom: 2px solid transparent;
    border-radius: 0;
    transition:
      color var(--dur-fast) var(--ease),
      border-color var(--dur-fast) var(--ease);
  }
  .switch.on {
    color: var(--text);
    border-bottom-color: var(--brand);
  }
  .editor {
    position: absolute;
    inset: 0;
  }
  .editor.beside {
    left: var(--blocks-w, 60%);
    border-left: 1px solid var(--line);
  }
  .placeholder {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    margin: 0;
    color: var(--text-muted);
    pointer-events: none;
  }
  footer {
    grid-area: footer;
    min-height: 24px;
    padding: 4px 12px;
    font-size: 13px;
    background: var(--bar);
    border-top: 1px solid var(--line);
    color: var(--text-muted);
  }
  footer.error {
    color: var(--error);
  }
  .status-msg {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    animation: status-in var(--dur-slow) var(--ease);
  }
  .status-dot {
    width: 6px;
    height: 6px;
    background: var(--ok);
    box-shadow: 0 0 6px var(--ok);
  }
  footer.error .status-dot {
    background: var(--error);
    box-shadow: 0 0 6px var(--error);
  }
  @keyframes status-in {
    from {
      opacity: 0;
      transform: translateX(-8px);
    }
  }
  .no-access {
    max-width: 560px;
    margin: 48px auto;
    padding: 0 20px;
    text-align: center;
  }
  .no-access p {
    color: var(--text-muted);
  }
</style>
