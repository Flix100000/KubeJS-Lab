<script lang="ts" module>
  /** The blocks of each file as last left, kept while the code they made is unchanged. */
  const layouts = new Map<string, { code: string; state: object }>();
</script>

<script lang="ts">
  import Loading from './ui/Loading.svelte';
  import { onDestroy, onMount } from 'svelte';
  import type { monaco } from './monaco';
  import type { Ask, BlockEditor } from './blocks/editor';
  import type { IdState } from './blocks/api';
  import { locale, t } from './i18n.svelte';
  import type { Pick, PickKind } from './Picker.svelte';
  import { scriptTypeOf } from './typings';

  interface Props {
    path: string;
    model: monaco.editor.ITextModel;
    ask: Ask;
    /** Opens the id picker for an id block. */
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
    /** Ctrl+S, also while the blocks have the focus. */
    onsave: () => void;
    /** Ctrl+Alt+I, like in the code. */
    onpickid: () => void;
    /** Opens the recipe form for a recipe block's code; resolves with the new code or null. */
    recipeForm: (code: string, receiver: string, target: string | null, eventName: string | null) => Promise<string | null>;
    onerror: (error: unknown) => void;
  }

  let { path, model, ask, pick, onsave, onpickid, recipeForm, onerror }: Props = $props();

  /** The picker tab for "insert id", or null if it would add a new id block. */
  export function idKind(): IdState | null {
    return blocks?.idKind() ?? null;
  }

  export function insertId(chosen: Pick) {
    blocks?.insertId(chosen);
  }

  function onkeydown(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === 's') {
      event.preventDefault();
      onsave();
    } else if ((event.ctrlKey || event.metaKey) && event.altKey && event.key.toLowerCase() === 'i') {
      event.preventDefault();
      onpickid();
    }
  }

  let host: HTMLDivElement;
  let blocks: BlockEditor | undefined;
  let loading = $state(true);
  let observer: ResizeObserver | undefined;
  let writing = false;
  let listener: monaco.IDisposable | undefined;

  onMount(async () => {
    try {
      const [{ createBlockEditor }, { loadApi }] = await Promise.all([import('./blocks/editor'), import('./blocks/api')]);
      // Scripts get the events and globals of their kind; other files only the language blocks.
      const type = scriptTypeOf(path);
      const api = type ? await loadApi(type, pick).catch(() => null) : null;
      if (api) api.recipeForm = recipeForm;
      if (!host) return;
      blocks = createBlockEditor(host, locale.lang, api, ask, write);
      const saved = layouts.get(path);
      const code = model.getValue();
      blocks.load(code, saved && saved.code === code ? saved.state : undefined);
      // Changes from elsewhere (disk reload, replace, history) rebuild the blocks.
      listener = model.onDidChangeContent(() => {
        if (!writing) blocks?.load(model.getValue());
      });
      // A hidden view (wiki open) has no size; resizing to nothing would move the canvas.
      observer = new ResizeObserver(() => {
        if (host.clientWidth > 0 && host.clientHeight > 0) blocks?.resize();
      });
      observer.observe(host);
    } catch (error) {
      onerror(error);
    } finally {
      loading = false;
    }
  });

  /** Puts the generated code into the file as one undoable edit. */
  function write(code: string) {
    if (model.isDisposed() || model.getValue() === code) return;
    writing = true;
    try {
      model.pushEditOperations([], [{ range: model.getFullModelRange(), text: code }], () => null);
      model.pushStackElement();
    } finally {
      writing = false;
    }
  }

  let shownLang = locale.lang;
  $effect(() => {
    const lang = locale.lang;
    if (blocks && lang !== shownLang) {
      shownLang = lang;
      blocks.relabel(lang);
    }
  });

  onDestroy(() => {
    observer?.disconnect();
    listener?.dispose();
    if (blocks) {
      if (!model.isDisposed()) layouts.set(path, { code: model.getValue(), state: blocks.state() });
      blocks.dispose();
    }
  });
</script>

<div class="blocks" bind:this={host} {onkeydown} role="presentation">
  {#if loading}<Loading text={t('blocks.loading')} />{/if}
</div>

<style>
  .blocks {
    position: absolute;
    inset: 0 calc(100% - var(--blocks-w, 60%)) 0 0;
    /* Blockly's toolbox has a high z-index; keep it below the app's dialogs and the picker. */
    isolation: isolate;
    z-index: 0;
  }
  /* Notes are yellow paper; the app's light text colour would vanish on them. */
  :global(.blocklyCommentText) {
    color: #1e1e1e;
  }
  /* Blockly's widgets live outside this component. */
  :global(.blocklyWidgetDiv .blocklyHtmlInput),
  :global(.blocklyHtmlTextAreaInput) {
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
  }
</style>
