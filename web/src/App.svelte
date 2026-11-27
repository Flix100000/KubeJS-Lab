<script lang="ts">
  import { onMount } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import {
    ApiError,
    createFile,
    createFolder,
    deleteEntry,
    hasToken,
    listFiles,
    move,
    readFile,
    reload,
    restoreFromTrash,
    writeFile,
    type FileEntry,
    type TrashEntry,
    type Version,
  } from './lib/api';
  import ContextMenu, { type MenuItem } from './lib/ContextMenu.svelte';
  import Dialog, { type DialogRequest } from './lib/Dialog.svelte';
  import FileTree from './lib/FileTree.svelte';
  import HistoryPanel from './lib/HistoryPanel.svelte';
  import TrashDialog from './lib/TrashDialog.svelte';
  import { formatTime, locale, t, toggleLang } from './lib/i18n.svelte';
  import { languageFor, monaco } from './lib/monaco';
  import { buildTree, isEditable, type TreeNode } from './lib/tree';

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

  let dialog = $state<DialogRequest | null>(null);
  let menu = $state<{ x: number; y: number; items: MenuItem[] } | null>(null);
  let historyOpen = $state(false);
  let trashOpen = $state(false);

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

  function closeFile(path: string) {
    openFiles.get(path)?.model.dispose();
    openFiles.delete(path);
    dirty.delete(path);
    if (current === path) {
      editor?.setModel(null);
      current = null;
    }
  }

  async function newFile(folder: string) {
    let name = await ask({
      title: t('dialog.newFile.title', { folder: folderLabel(folder) }),
      message: t('dialog.newFile.hint'),
      value: '',
      confirmLabel: t('dialog.create'),
    });
    if (!name) return;
    if (!/\.[^/]+$/.test(name)) name += '.js';
    const path = join(folder, name);
    try {
      await createFile(path);
      await refreshFiles();
      status = { error: false, text: t('status.created', { path }) };
      await openFile(path);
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
    if (folder !== null) {
      items.push({ label: t('menu.newFile'), action: () => newFile(folder) });
      items.push({ label: t('menu.newFolder'), action: () => newFolder(folder) });
    }
    if (node) {
      // Only editable files can be renamed: the server keeps every file openable.
      if (node.dir || isEditable(node.path)) items.push({ label: t('menu.rename'), action: () => rename(node) });
      items.push({ label: t('menu.delete'), action: () => remove(node), danger: true });
    }
    menu = { x: event.clientX, y: event.clientY, items };
  }

  /** Where the toolbar buttons create things: next to the open file, or at the top. */
  const targetFolder = () => (current ? parentOf(current) : '');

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

  /** Resolves true once the current file is saved. */
  async function save(): Promise<boolean> {
    const path = current;
    const file = path ? openFiles.get(path) : undefined;
    if (!path || !file || busy) return false;
    busy = true;
    try {
      const version = file.model.getAlternativeVersionId();
      await writeFile(path, file.model.getValue());
      file.savedVersion = version;
      if (file.model.getAlternativeVersionId() === version) dirty.delete(path);
      status = { error: false, text: t('status.saved', { path }) };
      return true;
    } catch (error) {
      showError(error);
      return false;
    } finally {
      busy = false;
    }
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
    <button class:active={historyOpen} onclick={() => (historyOpen = !historyOpen)} disabled={!current}>{t('action.history')}</button>
    <button onclick={reloadScripts}>{t('action.reload')}</button>
    <button class="quiet" onclick={toggleLang}>{t('lang.switch')}</button>
  </header>

  <aside
    oncontextmenu={(event) => {
      event.preventDefault();
      openMenu(null, event);
    }}
  >
    <div class="aside-head">
      <span class="aside-title">{t('files.title')}</span>
      <button class="icon" onclick={() => newFile(targetFolder())} title={t('action.newFile')} aria-label={t('action.newFile')}>+</button>
      <button class="icon" onclick={() => newFolder(targetFolder())} title={t('action.newFolder')} aria-label={t('action.newFolder')}>⊞</button>
      <button class="icon" onclick={refreshFiles} title={t('action.refresh')} aria-label={t('action.refresh')}>⟳</button>
      <button class="icon" onclick={() => (trashOpen = true)} title={t('action.trash')} aria-label={t('action.trash')}>🗑</button>
    </div>
    {#if entries.length === 0 && hasToken()}
      <p class="empty">{t('files.empty')}</p>
    {:else}
      <FileTree nodes={tree} selected={current} {dirty} onopen={openFile} oncontext={openMenu} />
    {/if}
  </aside>

  <main>
    <div class="editor" bind:this={container}></div>
    {#if !current}
      <p class="placeholder">{t('editor.placeholder')}</p>
    {/if}
    {#if historyOpen && current && openFiles.has(current)}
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
  </main>

  <footer class:error={status?.error}>{status?.text ?? ''}</footer>
</div>

{#if menu}
  <ContextMenu x={menu.x} y={menu.y} items={menu.items} onclose={() => (menu = null)} />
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
  header button.active {
    background: #1177bb;
    outline: 1px solid var(--accent);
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
  .aside-title {
    flex: 1;
  }
  .aside-head {
    display: flex;
    gap: 2px;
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
