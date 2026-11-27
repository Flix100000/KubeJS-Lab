<script lang="ts">
  import { onMount } from 'svelte';
  import { listVersions, readVersion, type Version } from './api';
  import { formatTime, t } from './i18n.svelte';
  import { languageFor, monaco } from './monaco';

  interface Props {
    path: string;
    /** The open file's own model: it is the right side of the diff and stays editable there. */
    model: monaco.editor.ITextModel;
    /** Asks for confirmation and saves; resolves true if the version was restored. */
    onrestore: (text: string, version: Version) => Promise<boolean>;
    onsave: () => void;
    onclose: () => void;
    onerror: (error: unknown) => void;
  }

  let { path, model, onrestore, onsave, onclose, onerror }: Props = $props();

  let versions = $state<Version[]>([]);
  let loaded = $state(false);
  let selected = $state<Version | null>(null);
  let selectedText = '';
  let busy = $state(false);

  let container: HTMLDivElement;
  let diff: monaco.editor.IStandaloneDiffEditor | undefined;
  let original: monaco.editor.ITextModel | undefined;

  async function loadVersions() {
    try {
      versions = await listVersions(path);
      loaded = true;
      await select(versions[0] ?? null);
    } catch (error) {
      onerror(error);
    }
  }

  async function select(version: Version | null) {
    selected = version;
    if (!diff) return;
    const text = version ? await readVersion(path, version.id).catch((error) => (onerror(error), '')) : '';
    if (selected !== version) return; // Another version was picked while this one loaded.
    selectedText = text;
    const previous = original;
    original = monaco.editor.createModel(text, languageFor(path));
    diff.setModel({ original, modified: model });
    previous?.dispose();
  }

  async function restore() {
    if (!selected || busy) return;
    busy = true;
    try {
      if (await onrestore(selectedText, selected)) await loadVersions();
    } finally {
      busy = false;
    }
  }

  onMount(() => {
    diff = monaco.editor.createDiffEditor(container, {
      theme: 'vs-dark',
      automaticLayout: true,
      originalEditable: false,
      minimap: { enabled: false },
      fontSize: 14,
    });
    diff.getModifiedEditor().addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, onsave);
    loadVersions();
    return () => {
      // The diff editor never owns the file's model, only the version shown on the left.
      diff?.setModel(null);
      diff?.dispose();
      original?.dispose();
    };
  });
</script>

<section class="history">
  <div class="bar">
    <span class="title">{t('history.title', { path })}</span>
    <span class="hint">{t('history.hint')}</span>
    <button onclick={restore} disabled={!selected || busy}>{t('history.restore')}</button>
    <button class="quiet" onclick={onclose}>{t('history.close')}</button>
  </div>
  <div class="body">
    <ul class="versions">
      {#if loaded && versions.length === 0}
        <li class="empty">{t('history.empty')}</li>
      {/if}
      {#each versions as version (version.id)}
        <li>
          <button class="version" class:selected={selected?.id === version.id} onclick={() => select(version)}>
            <span>{formatTime(version.time)}</span>
            <span class="size">{t('history.size', { size: String(version.size) })}</span>
          </button>
        </li>
      {/each}
    </ul>
    <div class="diff" bind:this={container}></div>
  </div>
</section>

<style>
  .history {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    background: var(--bg);
    z-index: 5;
  }
  .bar {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 12px;
    background: var(--panel);
    border-bottom: 1px solid var(--border);
  }
  .title {
    font-weight: 600;
    white-space: nowrap;
  }
  .hint {
    flex: 1;
    color: var(--muted);
    font-size: 12px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .body {
    flex: 1;
    display: flex;
    min-height: 0;
  }
  .versions {
    width: 220px;
    flex: none;
    margin: 0;
    padding: 4px 0;
    list-style: none;
    overflow: auto;
    background: var(--panel);
    border-right: 1px solid var(--border);
  }
  .empty {
    padding: 4px 12px;
    color: var(--muted);
  }
  .version {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    width: 100%;
    padding: 4px 12px;
    background: none;
    border-radius: 0;
    text-align: left;
  }
  .version:hover:not(:disabled) {
    background: var(--hover);
  }
  .version.selected {
    background: var(--selected);
  }
  .size {
    color: var(--muted);
    font-size: 11px;
  }
  .diff {
    flex: 1;
    min-width: 0;
  }
</style>
