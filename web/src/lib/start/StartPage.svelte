<script lang="ts">
  import { itemIcon } from '../api';
  import { t } from '../i18n.svelte';
  import { START_GROUPS, type StartTask } from '../nav/tasks';

  interface Props {
    /** Starts a task: opens the right file and form, or the right page. */
    onstart: (id: string) => void;
    canWrite: (path: string) => boolean;
  }
  let { onstart, canWrite }: Props = $props();

  let filter = $state('');
  const words = $derived(filter.toLowerCase().split(/\s+/).filter(Boolean));
  const matches = (task: StartTask) => {
    const text = `${t(`start.task.${task.id}` as 'start.task.item')} ${t(`start.hint.${task.id}` as 'start.hint.item')}`.toLowerCase();
    return words.every((w) => text.includes(w));
  };
  const groups = $derived(START_GROUPS.map((g) => ({ ...g, tasks: g.tasks.filter(matches) })).filter((g) => g.tasks.length));
</script>

<div class="start">
  <header>
    <h1>{t('start.title')}</h1>
    <p class="intro">{t('start.intro')}</p>
    <!-- svelte-ignore a11y_autofocus -->
    <input class="search" bind:value={filter} placeholder={t('start.search')} spellcheck="false" autofocus />
  </header>

  {#each groups as group (group.id)}
    <section>
      <h2>{t(`start.group.${group.id}` as 'start.group.objects')}</h2>
      <div class="tiles">
        {#each group.tasks as task (task.id)}
          {@const allowed = task.writes === null || canWrite(task.writes)}
          <button type="button" class="tile" disabled={!allowed} title={allowed ? '' : t('start.noPermission')} onclick={() => onstart(task.id)}>
            <!-- An icon the server cannot draw (no flat texture) stays an empty square. -->
            <img src={itemIcon(task.icon)} alt="" width="32" height="32" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')} />
            <span class="text">
              <span class="name">{t(`start.task.${task.id}` as 'start.task.item')}</span>
              <span class="hint">{t(`start.hint.${task.id}` as 'start.hint.item')}</span>
            </span>
          </button>
        {/each}
      </div>
    </section>
  {/each}
  {#if groups.length === 0}<p class="intro">{t('start.nothing')}</p>{/if}
</div>

<style>
  .start {
    max-width: 1100px;
    margin: 0 auto;
    padding: 24px 24px 48px;
    display: flex;
    flex-direction: column;
    gap: 22px;
  }
  header {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  h1 {
    margin: 0;
    font-size: 22px;
    font-weight: 600;
  }
  .intro {
    margin: 0;
    color: var(--muted);
  }
  .search {
    max-width: 420px;
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 7px 10px;
  }
  h2 {
    margin: 0 0 8px;
    font-size: 13px;
    font-weight: 600;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: 8px;
  }
  .tile {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 12px;
    text-align: left;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 8px;
    color: var(--text);
    cursor: pointer;
  }
  .tile:hover:not(:disabled) {
    border-color: var(--accent);
    background: var(--hover);
  }
  .tile:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .tile img {
    image-rendering: pixelated;
    flex: none;
  }
  .text {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .name {
    font-weight: 600;
  }
  .hint {
    font-size: 12px;
    color: var(--muted);
  }
</style>
