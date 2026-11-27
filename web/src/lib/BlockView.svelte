<script lang="ts" module>
  /** The blocks of each file as last left, kept while the code they made is unchanged. */
  const layouts = new Map<string, { code: string; state: object }>();
</script>

<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import type { monaco } from './monaco';
  import type { Ask, BlockEditor } from './blocks/editor';
  import { locale, t } from './i18n.svelte';

  interface Props {
    path: string;
    model: monaco.editor.ITextModel;
    ask: Ask;
    /** Ctrl+S, also while the blocks have the focus. */
    onsave: () => void;
    onerror: (error: unknown) => void;
  }

  let { path, model, ask, onsave, onerror }: Props = $props();

  function onkeydown(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === 's') {
      event.preventDefault();
      onsave();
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
      const { createBlockEditor } = await import('./blocks/editor');
      if (!host) return;
      blocks = createBlockEditor(host, locale.lang, ask, write);
      const saved = layouts.get(path);
      const code = model.getValue();
      blocks.load(code, saved && saved.code === code ? saved.state : undefined);
      // Changes from elsewhere (disk reload, replace, history) rebuild the blocks.
      listener = model.onDidChangeContent(() => {
        if (!writing) blocks?.load(model.getValue());
      });
      observer = new ResizeObserver(() => blocks?.resize());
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
  {#if loading}<p class="loading">{t('blocks.loading')}</p>{/if}
</div>

<style>
  .blocks {
    position: absolute;
    inset: 0 40% 0 0;
  }
  .loading {
    margin: 0;
    padding: 16px;
    color: var(--muted);
  }
  /* Blockly's widgets live outside this component. */
  :global(.blocklyWidgetDiv .blocklyHtmlInput),
  :global(.blocklyHtmlTextAreaInput) {
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
  }
</style>
