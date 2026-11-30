<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '../i18n.svelte';
  import GeodeBand from '../ui/GeodeBand.svelte';
  import Logo from '../ui/Logo.svelte';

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
    <span class="history">
      <button type="button" class="icon step" onclick={() => history.back()} title={`${t('nav.back')} (Alt ←)`} aria-label={t('nav.back')}>
        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="2" /></svg>
      </button>
      <button type="button" class="icon step" onclick={() => history.forward()} title={`${t('nav.forward')} (Alt →)`} aria-label={t('nav.forward')}>
        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" /></svg>
      </button>
    </span>
    <a class="home" href="#/start" title={t('nav.mainMenu')}>
      <Logo size={20} />
      <span class="name pixel">KubeJS <b>Lab</b></span>
      <span class="sep">·</span>
      <span class="menu-word">{t('nav.mainMenu')}</span>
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
    <button type="button" class="find" onclick={onsearch} title="Ctrl+K">
      <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="2" /><path d="m10.5 10.5 3.5 3.5" stroke="currentColor" stroke-width="2" /></svg>
      <span class="find-text">{t('nav.searchShort')}</span>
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
    gap: 6px;
    padding: 6px 10px;
    min-width: 0;
    height: 44px;
    box-sizing: border-box;
  }

  .history {
    display: flex;
    gap: 1px;
  }

  .step {
    width: 28px;
    height: 28px;
    padding: 0;
    display: grid;
    place-items: center;
  }

  .step:hover:not(:disabled) svg {
    color: var(--brand);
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

  /* The search looks like a field, so it reads as "type here", not as one more button. */
  .find {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 180px;
    height: 30px;
    padding: 0 6px 0 10px;
    background: var(--bg-sunken);
    color: var(--text-faint);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    font-weight: 400;
    box-shadow: none;
    white-space: nowrap;
    transition:
      border-color var(--dur-fast) var(--ease),
      color var(--dur-fast) var(--ease);
  }

  .find:hover:not(:disabled) {
    background: var(--bg-sunken);
    border-color: var(--brand);
    color: var(--text-muted);
  }

  .find kbd {
    margin-left: auto;
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: nowrap;
    min-width: 0;
  }

  .actions :global(button) {
    white-space: nowrap;
  }

  @media (max-width: 1000px) {
    .sep,
    .menu-word {
      display: none;
    }
  }

  @media (max-width: 1100px) {
    .find {
      min-width: 0;
    }

    .find kbd,
    .find-text {
      display: none;
    }
  }
</style>
