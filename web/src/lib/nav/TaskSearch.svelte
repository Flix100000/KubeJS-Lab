<script lang="ts">
  import { t } from '../i18n.svelte';
  import { itemIcon } from '../icons';
  import Overlay from '../ui/Overlay.svelte';
  import { PAGES, pageText, pageTitle, searchTasks, taskHint, taskTitle, type PageLink, type StartTask } from './tasks';

  interface Props {
    onclose: () => void;
    onstart: (task: string) => void;
    canWrite: (path: string) => boolean;
    wikiAllowed: boolean;
  }

  let { onclose, onstart, canWrite, wikiAllowed }: Props = $props();

  let query = $state('');
  let active = $state(0);
  let input: HTMLInputElement | undefined = $state();
  let list: HTMLDivElement | undefined = $state();

  $effect(() => {
    input?.focus();
  });

  type Hit = { kind: 'task'; task: StartTask; enabled: boolean } | { kind: 'page'; page: PageLink; enabled: boolean };

  const words = $derived(query.toLowerCase().split(/\s+/).filter(Boolean));
  const pages = $derived(
    PAGES.filter((p) => words.every((w) => `${pageTitle(p.id)} ${pageText(p.id)}`.toLowerCase().includes(w))).map(
      (page): Hit => ({ kind: 'page', page, enabled: !page.wiki || wikiAllowed }),
    ),
  );
  // Without a query the list shows the pages and the first tasks, so it is a menu too.
  const tasks = $derived(
    searchTasks(query)
      .slice(0, words.length ? 40 : 8)
      .map((task): Hit => ({ kind: 'task', task, enabled: task.writes === null || canWrite(task.writes) })),
  );
  const hits = $derived([...tasks, ...pages]);

  $effect(() => {
    void query;
    active = 0;
  });

  function open(hit: Hit | undefined) {
    if (!hit || !hit.enabled) return;
    onclose();
    if (hit.kind === 'task') onstart(hit.task.id);
    else location.hash = hit.page.hash;
  }

  function keys(event: KeyboardEvent) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      active = (active + step + hits.length) % Math.max(hits.length, 1);
      list?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter') {
      event.preventDefault();
      open(hits[active]);
    }
  }
</script>

<Overlay label={t('nav.search')} {onclose} size="wide">
  <div class="search">
    <input bind:this={input} bind:value={query} onkeydown={keys} placeholder={t('nav.searchHint')} spellcheck="false" aria-label={t('nav.search')} />
    <div class="list" bind:this={list} role="listbox" aria-label={t('nav.search')}>
      {#snippet row(hit: Hit, i: number)}
        {@const title = hit.kind === 'task' ? taskTitle(hit.task.id) : pageTitle(hit.page.id)}
        {@const text = hit.kind === 'task' ? taskHint(hit.task.id) : pageText(hit.page.id)}
        {@const icon = hit.kind === 'task' ? hit.task.icon : hit.page.icon}
        <button
          type="button"
          class="hit"
          class:active={i === active}
          data-i={i}
          role="option"
          aria-selected={i === active}
          disabled={!hit.enabled}
          title={hit.enabled ? '' : hit.kind === 'task' ? t('start.noPermission') : t('nav.noWiki')}
          onmouseenter={() => (active = i)}
          onclick={() => open(hit)}
        >
          <img class="px" src={itemIcon(icon)} alt="" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')} />
          <span class="title">{title}</span>
          <span class="text">{text}</span>
        </button>
      {/snippet}
      {#if tasks.length}
        <div class="group-label">{t('nav.tasks')}</div>
        {#each tasks as hit, i (hit.kind === 'task' ? hit.task.id : i)}{@render row(hit, i)}{/each}
      {/if}
      {#if pages.length}
        <div class="group-label">{t('nav.pages')}</div>
        {#each pages as hit, i (hit.kind === 'page' ? hit.page.id : i)}{@render row(hit, tasks.length + i)}{/each}
      {/if}
      {#if hits.length === 0}<p class="nothing">{t('nav.nothing')}</p>{/if}
    </div>
    <div class="keys">{t('nav.keys')}</div>
  </div>
</Overlay>

<style>
  .search {
    display: flex;
    flex-direction: column;
    max-height: min(620px, calc(100vh - 48px));
  }

  input {
    margin: 14px 14px 8px;
    padding: 10px 12px !important;
    font-size: 16px !important;
  }

  .list {
    overflow: auto;
    padding: 0 8px 8px;
  }

  .group-label {
    padding: 10px 8px 4px;
  }

  .hit {
    display: grid;
    grid-template-columns: 24px minmax(120px, auto) 1fr;
    align-items: center;
    gap: 12px;
    width: 100%;
    padding: 7px 10px;
    background: none;
    color: var(--text);
    font-weight: 400;
    text-align: left;
    box-shadow: none;
    border-radius: 0;
    border-left: 3px solid transparent;
  }

  .hit.active:not(:disabled) {
    background: var(--brand-tint);
    border-left-color: var(--brand);
  }

  .hit:hover:not(:disabled) {
    background: var(--brand-tint);
  }

  .hit img {
    width: 24px;
    height: 24px;
  }

  .title {
    font-weight: 600;
    white-space: nowrap;
  }

  .text {
    color: var(--text-muted);
    font-size: 12.5px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .nothing {
    padding: 16px 10px;
    color: var(--text-muted);
    margin: 0;
  }

  .keys {
    padding: 8px 16px;
    border-top: 1px solid var(--line);
    background: var(--bar);
    color: var(--text-faint);
    font: 11.5px var(--font-mono);
  }
</style>
