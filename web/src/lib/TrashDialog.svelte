<script lang="ts">
  import EmptyState from './ui/EmptyState.svelte';
  import { onMount } from 'svelte';
  import { listTrash, type TrashEntry } from './api';
  import { formatTime, t } from './i18n.svelte';

  interface Props {
    onrestore: (entry: TrashEntry) => void;
    onclose: () => void;
    onerror: (error: unknown) => void;
  }

  let { onrestore, onclose, onerror }: Props = $props();

  let entries = $state<TrashEntry[]>([]);
  let loaded = $state(false);

  onMount(async () => {
    try {
      entries = await listTrash();
      loaded = true;
    } catch (error) {
      onerror(error);
      onclose();
    }
  });
</script>

<!-- Escape closes it even before anything inside has the focus. -->
<svelte:window onkeydown={(e) => e.key === 'Escape' && onclose()} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="backdrop" onmousedown={onclose}>
  <div
    class="dialog"
    role="dialog"
    tabindex="-1"
    aria-modal="true"
    aria-label={t('trash.title')}
    onmousedown={(event) => event.stopPropagation()}
  >
    <div class="head">
      <h2>{t('trash.title')}</h2>
      <!-- svelte-ignore a11y_autofocus -->
      <button class="quiet" onclick={onclose} autofocus>{t('history.close')}</button>
    </div>
    {#if loaded && entries.length === 0}
      <EmptyState icon="minecraft:composter" title={t('trash.empty')} />
    {/if}
    <ul>
      {#each entries as entry (entry.id)}
        <li>
          <div class="info">
            <span class="path">{entry.path}{entry.dir ? '/' : ''}</span>
            <span class="time">{t('trash.deletedAt', { time: formatTime(entry.time) })}</span>
          </div>
          <button onclick={() => onrestore(entry)}>{t('trash.restore')}</button>
        </li>
      {/each}
    </ul>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(8, 6, 12, 0.62);
    display: grid;
    place-items: start center;
    padding-top: 10vh;
    z-index: 20;
  }
  .dialog {
    width: min(560px, calc(100vw - 32px));
    max-height: 70vh;
    display: flex;
    flex-direction: column;
    background: var(--bar);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 16px;
    box-shadow:
      0 -3px 0 var(--brand-strong),
      var(--shadow-pop);
  }
  .head {
    display: flex;
    align-items: center;
    margin-bottom: 8px;
  }
  h2 {
    flex: 1;
    margin: 0;
    font-size: 15px;
    font-weight: 600;
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
    overflow: auto;
  }
  li {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 6px 0;
    border-top: 1px solid var(--line);
  }
  .info {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .path {
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .time {
    color: var(--text-muted);
    font-size: 12px;
  }
</style>
