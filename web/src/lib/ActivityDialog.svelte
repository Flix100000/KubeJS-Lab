<script lang="ts">
  // What was done through the editor, newest first: who changed, moved or deleted which file, who
  // reloaded. A change can be taken back from the file's history.
  import { onMount } from 'svelte';
  import EmptyState from './ui/EmptyState.svelte';
  import Loading from './ui/Loading.svelte';
  import Overlay from './ui/Overlay.svelte';
  import { getAudit, type AuditEntry } from './api';
  import { t } from './i18n.svelte';

  interface Props {
    onclose: () => void;
    onerror: (error: unknown) => void;
    /** Opens a file with its history, to look at or restore an older version. */
    onhistory: (path: string) => void;
  }

  let { onclose, onerror, onhistory }: Props = $props();

  let entries = $state<AuditEntry[] | null>(null);
  let filter = $state('');

  async function load() {
    try {
      entries = (await getAudit(500)).reverse();
    } catch (error) {
      onerror(error);
      onclose();
    }
  }
  onMount(() => void load());

  /** Actions that changed a file; the detail starts with its path. */
  const CHANGES = new Set(['write', 'create', 'move', 'delete', 'restore', 'replace', 'folder']);
  const pathOf = (entry: AuditEntry) => (CHANGES.has(entry.action) && entry.detail && !entry.detail.startsWith('(') ? entry.detail.split(' ->')[0].trim() : null);

  const shown = $derived(
    (entries ?? []).filter((e) => `${e.who} ${e.action} ${e.detail}`.toLowerCase().includes(filter.trim().toLowerCase())),
  );
  const label = (action: string) => {
    const key = `activity.action.${action.replace(/ /g, '_')}`;
    const text = t(key as 'activity.action.write');
    return text === key ? action : text;
  };
</script>

<Overlay label={t('activity.title')} {onclose} size="wide">
  <div class="head">
    <h2 class="pixel">{t('activity.title')}</h2>
    <p>{t('activity.hint')}</p>
  </div>
  {#if entries === null}
    <Loading />
  {:else if entries.length === 0}
    <EmptyState icon="minecraft:book" title={t('activity.empty')} />
  {:else}
    <input type="search" bind:value={filter} placeholder={t('activity.filter')} spellcheck="false" aria-label={t('activity.filter')} />
    <ul>
      {#each shown as entry, i (`${entry.time}-${i}`)}
        <li>
          <span class="time">{entry.time}</span>
          <span class="who">{entry.who}</span>
          <span class="action" class:denied={entry.action === 'denied'}>{label(entry.action)}</span>
          <span class="detail" title={entry.detail}>{entry.detail}</span>
          {#if pathOf(entry)}
            <button type="button" class="quiet small" onclick={() => (onhistory(pathOf(entry)!), onclose())}>{t('activity.history')}</button>
          {/if}
        </li>
      {/each}
    </ul>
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
  input {
    width: 100%;
    margin-bottom: 8px;
    box-sizing: border-box;
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
    max-height: 60vh;
    overflow: auto;
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  li {
    display: grid;
    grid-template-columns: 9.5em 8em 8em minmax(0, 1fr) auto;
    gap: 10px;
    align-items: center;
    padding: 5px 10px;
    border-top: 1px solid var(--line);
    font-size: 13px;
  }
  li:first-child {
    border-top: none;
  }
  .time,
  .detail {
    color: var(--text-muted);
  }
  .time {
    font-family: var(--font-mono, ui-monospace, Consolas, monospace);
    font-size: 12px;
  }
  .who {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .detail {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--font-mono, ui-monospace, Consolas, monospace);
  }
  .denied {
    color: var(--error, #e5484d);
  }
</style>
