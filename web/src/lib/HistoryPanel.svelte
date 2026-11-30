<script lang="ts">
  import { onMount } from 'svelte';
  import { listVersions, readVersion, type Version } from './api';
  import DiffView from './DiffView.svelte';
  import { formatTime, t } from './i18n.svelte';
  import type { monaco } from './monaco';

  interface Props {
    path: string;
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
  let selectedText = $state('');
  let busy = $state(false);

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
    let text = '';
    if (version) {
      try {
        text = await readVersion(path, version.id);
      } catch (error) {
        onerror(error);
      }
    }
    if (selected === version) selectedText = text; // Unless another one was picked meanwhile.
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

  onMount(loadVersions);
</script>

<section class="diff-panel">
  <div class="diff-bar">
    <span class="diff-title">{t('history.title', { path })}</span>
    <span class="diff-hint">{t('history.hint')}</span>
    <button onclick={restore} disabled={!selected || busy}>{t('history.restore')}</button>
    <button class="quiet" onclick={onclose}>{t('history.close')}</button>
  </div>
  <div class="diff-body">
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
    <DiffView original={selectedText} {path} {model} {onsave} />
  </div>
</section>

<style>
  .versions {
    width: 220px;
    flex: none;
    margin: 0;
    padding: 4px 0;
    list-style: none;
    overflow: auto;
    background: var(--bar);
    border-right: 1px solid var(--line);
  }
  .empty {
    padding: 4px 12px;
    color: var(--text-muted);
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
      transition: background var(--dur-fast) var(--ease), box-shadow var(--dur-fast) var(--ease), transform var(--dur-fast) var(--ease);
  }
  .version:hover:not(:disabled) {
    background: var(--surface-2);
  }
  .version.selected {
    background: var(--brand-tint);
    box-shadow: inset 3px 0 0 var(--brand);
    color: var(--text);
  }
  .size {
    color: var(--text-muted);
    font-size: 12px;
  }
</style>
