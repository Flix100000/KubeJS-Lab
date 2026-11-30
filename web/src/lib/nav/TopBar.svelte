<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '../i18n.svelte';
  import GeodeBand from '../ui/GeodeBand.svelte';

  export interface Crumb {
    label: string;
    href?: string;
  }

  interface Props {
    crumbs: Crumb[];
    /** The reload state; the amethyst strip on top shows it. */
    progress: 'idle' | 'running' | 'ok' | 'error';
    onsearch: () => void;
    /** What this page needs on the right (save, reload, problems …). */
    actions?: Snippet;
    /** The ⋯ menu. */
    menu: Snippet;
  }

  let { crumbs, progress, onsearch, actions, menu }: Props = $props();
</script>

<header class="top">
  <GeodeBand variant="strip" {progress} />
  <div class="bar">
    <a class="home" href="#/start" title={t('nav.mainMenu')}>
      <span class="name pixel">KubeJS <b>Lab</b></span>
      <span class="sep">·</span>
      <span>{t('nav.mainMenu')}</span>
    </a>
    <nav class="crumbs" aria-label="breadcrumb">
      {#each crumbs as crumb, i (i)}
        <span class="slash">/</span>
        {#if crumb.href && i < crumbs.length - 1}
          <a href={crumb.href}>{crumb.label}</a>
        {:else}
          <span class="here" class:last={i === crumbs.length - 1}>{crumb.label}</span>
        {/if}
      {/each}
    </nav>
    <button type="button" class="quiet find" onclick={onsearch} title="Ctrl+K">
      <span>⌕ {t('nav.search')}</span>
      <kbd>Ctrl K</kbd>
    </button>
    {#if actions}<div class="actions">{@render actions()}</div>{/if}
    {@render menu()}
  </div>
</header>

<style>
  .top {
    grid-area: header;
    display: flex;
    flex-direction: column;
    background: var(--bar);
    border-bottom: 1px solid var(--line);
    min-width: 0;
  }

  .bar {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px 8px;
    padding: 7px 12px;
    min-width: 0;
  }

  .home {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 4px 10px;
    background: var(--surface);
    color: var(--text);
    text-decoration: none;
    font-weight: 600;
    white-space: nowrap;
    transition: background var(--dur-fast) var(--ease);
  }

  .home:hover {
    background: var(--brand-tint);
  }

  .name {
    font-size: 15px;
  }

  .name b {
    color: var(--brand);
  }

  .sep,
  .slash {
    color: var(--text-faint);
  }

  .crumbs {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 160px;
    flex: 1 1 160px;
    overflow: hidden;
    white-space: nowrap;
  }

  .crumbs a {
    color: var(--text-muted);
    text-decoration: none;
  }

  .crumbs a:hover {
    color: var(--text);
  }

  .here {
    color: var(--text-muted);
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .here.last {
    color: var(--text);
    font-weight: 600;
  }

  .find {
    display: flex;
    align-items: center;
    gap: 8px;
    white-space: nowrap;
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  .actions :global(button) {
    white-space: nowrap;
  }

  @media (max-width: 1100px) {
    .find kbd {
      display: none;
    }
  }
</style>
