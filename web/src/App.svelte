<script lang="ts">
  import { onMount } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import { ApiError, hasToken, listFiles, readFile, reload, writeFile, type FileEntry } from './lib/api';
  import FileTree from './lib/FileTree.svelte';
  import { locale, t, toggleLang } from './lib/i18n.svelte';
  import { languageFor, monaco } from './lib/monaco';
  import { buildTree } from './lib/tree';

  interface OpenFile {
    model: monaco.editor.ITextModel;
    savedVersion: number;
  }

  let entries = $state<FileEntry[]>([]);
  let current = $state<string | null>(null);
  let status = $state<{ error: boolean; text: string } | null>(null);
  let busy = $state(false);
  const dirty = new SvelteSet<string>();
  const openFiles = new Map<string, OpenFile>();

  let container: HTMLDivElement;
  let editor: monaco.editor.IStandaloneCodeEditor | undefined;

  const tree = $derived(buildTree(entries));

  function showError(error: unknown) {
    let text: string;
    if (error instanceof ApiError && error.status === 401) text = t('error.unauthorized');
    else if (error instanceof TypeError) text = t('error.offline');
    else text = t('error.generic', { message: error instanceof Error ? error.message : String(error) });
    status = { error: true, text };
  }

  async function refreshFiles() {
    try {
      entries = await listFiles();
    } catch (error) {
      showError(error);
    }
  }

  async function openFile(path: string) {
    if (!editor) return;
    try {
      let file = openFiles.get(path);
      if (!file) {
        const content = await readFile(path);
        const model = monaco.editor.createModel(content, languageFor(path), monaco.Uri.parse(`file:///${path}`));
        file = { model, savedVersion: model.getAlternativeVersionId() };
        const opened = file;
        // Undo back to the saved text clears the marker again, which a plain "changed" flag would not.
        model.onDidChangeContent(() => {
          if (model.getAlternativeVersionId() === opened.savedVersion) dirty.delete(path);
          else dirty.add(path);
        });
        openFiles.set(path, file);
      }
      editor.setModel(file.model);
      editor.focus();
      current = path;
    } catch (error) {
      showError(error);
    }
  }

  async function save() {
    const path = current;
    const file = path ? openFiles.get(path) : undefined;
    if (!path || !file || busy) return;
    busy = true;
    try {
      const version = file.model.getAlternativeVersionId();
      await writeFile(path, file.model.getValue());
      file.savedVersion = version;
      if (file.model.getAlternativeVersionId() === version) dirty.delete(path);
      status = { error: false, text: t('status.saved', { path }) };
    } catch (error) {
      showError(error);
    } finally {
      busy = false;
    }
  }

  async function reloadScripts() {
    try {
      await reload();
      status = { error: false, text: t('status.reloading') };
    } catch (error) {
      showError(error);
    }
  }

  onMount(() => {
    editor = monaco.editor.create(container, {
      model: null,
      theme: 'vs-dark',
      automaticLayout: true,
      minimap: { enabled: false },
      fontSize: 14,
      tabSize: 2,
    });
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, save);

    const warnUnsaved = (event: BeforeUnloadEvent) => {
      if (dirty.size > 0) event.preventDefault();
    };
    window.addEventListener('beforeunload', warnUnsaved);

    if (hasToken()) refreshFiles();
    else status = { error: true, text: t('error.noToken') };

    return () => {
      window.removeEventListener('beforeunload', warnUnsaved);
      editor?.dispose();
    };
  });

  $effect(() => {
    document.documentElement.lang = locale.lang;
  });
</script>

<div class="app">
  <header>
    <span class="brand">KubeJS Editor</span>
    <span class="path">
      {current ?? ''}
      {#if current && dirty.has(current)}<span class="unsaved">({t('status.unsaved')})</span>{/if}
    </span>
    <button onclick={save} disabled={!current || busy || !dirty.has(current)} title="Ctrl+S">{t('action.save')}</button>
    <button onclick={reloadScripts}>{t('action.reload')}</button>
    <button class="quiet" onclick={toggleLang}>{t('lang.switch')}</button>
  </header>

  <aside>
    <div class="aside-head">
      <span>{t('files.title')}</span>
      <button class="icon" onclick={refreshFiles} title={t('action.refresh')} aria-label={t('action.refresh')}>⟳</button>
    </div>
    {#if entries.length === 0 && hasToken()}
      <p class="empty">{t('files.empty')}</p>
    {:else}
      <FileTree nodes={tree} selected={current} {dirty} onopen={openFile} />
    {/if}
  </aside>

  <main>
    <div class="editor" bind:this={container}></div>
    {#if !current}
      <p class="placeholder">{t('editor.placeholder')}</p>
    {/if}
  </main>

  <footer class:error={status?.error}>{status?.text ?? ''}</footer>
</div>

<style>
  .app {
    display: grid;
    grid-template-columns: 260px 1fr;
    grid-template-rows: auto 1fr auto;
    grid-template-areas:
      'header header'
      'aside main'
      'footer footer';
    height: 100vh;
  }
  header {
    grid-area: header;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    background: var(--panel);
    border-bottom: 1px solid var(--border);
  }
  .brand {
    font-weight: 600;
    margin-right: 12px;
  }
  .path {
    flex: 1;
    color: var(--muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .unsaved {
    margin-left: 6px;
    color: var(--accent);
  }
  aside {
    grid-area: aside;
    overflow: auto;
    background: var(--panel);
    border-right: 1px solid var(--border);
  }
  .aside-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 8px 8px 4px 12px;
    color: var(--muted);
    font-size: 12px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .empty {
    padding: 0 12px;
    color: var(--muted);
  }
  main {
    grid-area: main;
    position: relative;
    min-width: 0;
  }
  .editor {
    position: absolute;
    inset: 0;
  }
  .placeholder {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    margin: 0;
    color: var(--muted);
    pointer-events: none;
  }
  footer {
    grid-area: footer;
    min-height: 24px;
    padding: 4px 12px;
    font-size: 12px;
    background: var(--panel);
    border-top: 1px solid var(--border);
    color: var(--muted);
  }
  footer.error {
    color: var(--error);
  }
</style>
