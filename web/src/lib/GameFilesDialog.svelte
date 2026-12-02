<script lang="ts">
  // The game's own configs and logs, read only: to look something up (a mod's setting, the last
  // lines of latest.log) without a second editor. Nothing here can be changed.
  import { onMount } from 'svelte';
  import EmptyState from './ui/EmptyState.svelte';
  import Loading from './ui/Loading.svelte';
  import Overlay from './ui/Overlay.svelte';
  import { listGameFiles, readGameFile, type GameFileEntry } from './api';
  import { formatTime, t } from './i18n.svelte';

  interface Props {
    onclose: () => void;
    onerror: (error: unknown) => void;
  }

  let { onclose, onerror }: Props = $props();

  let files = $state<GameFileEntry[] | null>(null);
  let filter = $state('');
  let current = $state<string | null>(null);
  let text = $state('');
  let cut = $state(false);
  let loading = $state(false);
  let viewer: HTMLPreElement | undefined = $state();

  onMount(async () => {
    try {
      files = await listGameFiles();
      // A log is what people come for first.
      const latest = files.find((f) => f.path === 'logs/latest.log');
      if (latest) void open(latest.path);
    } catch (error) {
      onerror(error);
      onclose();
    }
  });

  const shown = $derived((files ?? []).filter((f) => f.path.toLowerCase().includes(filter.trim().toLowerCase())));

  async function open(path: string) {
    current = path;
    loading = true;
    try {
      const result = await readGameFile(path);
      if (current !== path) return;
      text = result.text;
      cut = result.cut;
      // A log is read from its end.
      queueMicrotask(() => {
        if (viewer) viewer.scrollTop = path.endsWith('.log') ? viewer.scrollHeight : 0;
      });
    } catch (error) {
      onerror(error);
    } finally {
      loading = false;
    }
  }

  const size = (bytes: number) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : bytes >= 1024 ? `${Math.round(bytes / 1024)} KB` : `${bytes} B`);
</script>

<Overlay label={t('gamefiles.title')} {onclose} size="full">
  <div class="head">
    <h2 class="pixel">{t('gamefiles.title')}</h2>
    <p>{t('gamefiles.hint')}</p>
  </div>
  {#if files === null}
    <Loading />
  {:else if files.length === 0}
    <EmptyState icon="minecraft:book" title={t('gamefiles.empty')} />
  {:else}
    <div class="body">
      <div class="list">
        <input type="search" bind:value={filter} placeholder={t('gamefiles.filter')} spellcheck="false" aria-label={t('gamefiles.filter')} />
        <ul>
          {#each shown as file (file.path)}
            <li>
              <button type="button" class:on={current === file.path} onclick={() => open(file.path)} title={`${file.path} · ${size(file.size)} · ${formatTime(file.modified)}`}>
                <span class="path">{file.path}</span>
                <span class="meta">{size(file.size)}</span>
              </button>
            </li>
          {/each}
        </ul>
      </div>
      <div class="view">
        {#if current}
          <div class="bar">
            <code>{current}</code>
            {#if cut}<span class="note">{t('gamefiles.cut')}</span>{/if}
            <button type="button" class="quiet small" onclick={() => current && open(current)} disabled={loading}>{t('gamefiles.reread')}</button>
          </div>
          <pre bind:this={viewer} class="text">{text}</pre>
        {:else}
          <p class="note pad">{t('gamefiles.pick')}</p>
        {/if}
      </div>
    </div>
  {/if}
</Overlay>

<style>
  .head h2 {
    margin: 0;
  }
  .head p {
    margin: 2px 0 10px;
    color: var(--text-muted);
    font-size: 13px;
  }
  .body {
    display: grid;
    grid-template-columns: minmax(220px, 320px) minmax(0, 1fr);
    gap: 12px;
    height: min(70vh, 720px);
  }
  .list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-height: 0;
  }
  .list ul {
    margin: 0;
    padding: 0;
    list-style: none;
    overflow: auto;
    flex: 1;
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  .list button {
    width: 100%;
    display: flex;
    justify-content: space-between;
    gap: 8px;
    text-align: left;
    background: none;
    border: none;
    border-bottom: 1px solid var(--line);
    padding: 5px 8px;
    border-radius: 0;
    font-size: 13px;
    cursor: pointer;
    color: var(--text);
  }
  .list button:hover,
  .list button.on {
    background: var(--hover, rgba(150, 100, 220, 0.14));
  }
  .list button.on {
    box-shadow: inset 3px 0 0 var(--brand);
  }
  .path {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .meta {
    color: var(--text-muted);
    flex: none;
  }
  .view {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  .bar {
    display: flex;
    gap: 10px;
    align-items: center;
    padding: 6px 10px;
    border-bottom: 1px solid var(--line);
  }
  .bar code {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .text {
    flex: 1;
    margin: 0;
    padding: 10px;
    overflow: auto;
    font: 12.5px/1.45 'IBM Plex Mono', Consolas, monospace;
    white-space: pre;
    tab-size: 4;
  }
  .note {
    color: var(--text-muted);
    font-size: 13px;
  }
  .pad {
    padding: 14px;
  }
</style>
