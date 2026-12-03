<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '../i18n.svelte';
  import { itemIcon } from '../icons';
  import Logo from '../ui/Logo.svelte';
  import { RAIL_GROUPS, RAIL_HREFS, RAIL_ICONS, type RailId } from './rail';

  interface Props {
    active: RailId;
    /** Only icons (chosen by the player, or a narrow window). */
    collapsed: boolean;
    /** No switch when the window is too narrow for names anyway. */
    ontoggle?: () => void;
    /** Reload status, problems and the menu: the same at the bottom of every page. */
    status?: Snippet;
  }

  let { active, collapsed, ontoggle, status }: Props = $props();

  const label = (id: RailId) => t(`rail.${id}` as 'rail.start');

  // The marker glides to the active entry instead of jumping.
  let entriesEl: HTMLDivElement | undefined = $state();
  let marker = $state<{ top: number; height: number } | null>(null);
  $effect(() => {
    void active;
    void collapsed;
    const el = entriesEl?.querySelector<HTMLElement>('.entry.on');
    marker = el ? { top: el.offsetTop, height: el.offsetHeight } : null;
  });
</script>

<nav class="rail" class:collapsed aria-label={t('rail.label')}>
  <a class="logo" href="#/start" title="KubeJS Lab">
    <Logo size={22} />
    <span class="name pixel">KubeJS <b>Lab</b></span>
  </a>
  <div class="entries" bind:this={entriesEl}>
    {#if marker}<span class="marker" style:top={`${marker.top}px`} style:height={`${marker.height}px`} aria-hidden="true"></span>{/if}
    {#each RAIL_GROUPS as group (group.group)}
      {#if group.group !== 'main'}
        <div class="group">{t(`rail.group.${group.group}` as 'rail.group.build')}</div>
      {/if}
      {#each group.items as id (id)}
        <a class="entry" class:on={active === id} href={RAIL_HREFS[id]} title={collapsed ? label(id) : undefined} aria-current={active === id ? 'page' : undefined}>
          <img class="px" src={itemIcon(RAIL_ICONS[id])} alt="" width="16" height="16" />
          <span class="text">{label(id)}</span>
        </a>
      {/each}
    {/each}
  </div>
  <div class="foot">
    {#if status}{@render status()}{/if}
    {#if ontoggle}
    <button type="button" class="fold quiet" onclick={ontoggle} title={collapsed ? t('rail.expand') : t('rail.collapse')} aria-label={collapsed ? t('rail.expand') : t('rail.collapse')}>
      <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" class:flip={collapsed}><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="2" /></svg>
    </button>
    {/if}
  </div>
</nav>

<style>
  .rail {
    grid-area: rail;
    display: flex;
    flex-direction: column;
    min-height: 0;
    background: var(--bar);
    border-right: 1px solid var(--line);
    padding: 10px 8px 8px;
    box-sizing: border-box;
    /* The ⋯ menu opens over the page; the entries scroll on their own. */
    position: relative;
    z-index: 15;
  }

  .logo {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 2px 6px 12px;
    color: var(--text);
    text-decoration: none;
    white-space: nowrap;
  }

  .name {
    font-size: 15px;
  }

  .name b {
    color: var(--brand);
  }

  .entries {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .group {
    padding: 12px 8px 3px;
    font-size: 11px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--text-faint);
    white-space: nowrap;
  }

  .entry {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 8px;
    border-radius: var(--radius-lg, 6px);
    color: var(--text-muted);
    text-decoration: none;
    white-space: nowrap;
    transition:
      background var(--dur-fast) var(--ease),
      color var(--dur-fast) var(--ease);
  }

  .entry:hover {
    color: var(--text);
    background: var(--surface);
  }

  .entry.on {
    color: var(--text);
  }

  .entry.on:hover {
    background: none;
  }

  .entry {
    position: relative;
    z-index: 1;
  }

  .entry img {
    flex-shrink: 0;
    transition: transform var(--dur) cubic-bezier(0.3, 1.6, 0.5, 1);
  }

  /* Icons lift a little under the pointer, like an item picked up. */
  .entry:hover img {
    transform: translateY(-2px) scale(1.1);
  }

  .marker {
    position: absolute;
    left: 0;
    right: 0;
    border-radius: var(--radius-lg, 6px);
    background: var(--brand-tint);
    transition:
      top var(--dur-slow) var(--ease),
      height var(--dur-slow) var(--ease);
  }

  .marker::before {
    content: '';
    position: absolute;
    left: 0;
    top: 7px;
    bottom: 7px;
    width: 3px;
    border-radius: 2px;
    background: var(--brand);
    box-shadow: 0 0 8px var(--brand);
  }

  @media (prefers-reduced-motion: reduce) {
    .marker,
    .entry img {
      transition: none;
    }

    .entry:hover img {
      transform: none;
    }
  }

  .foot {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-top: 8px;
    border-top: 1px solid var(--line);
  }

  /* Shares the last line with settings and the ⋯ menu (they sit on the right). */
  .foot:has(:global(.menu)) .fold {
    margin-top: -30px;
  }

  .fold {
    align-self: flex-start;
    width: 28px;
    height: 24px;
    padding: 0;
    display: grid;
    place-items: center;
  }

  .flip {
    transform: scaleX(-1);
  }

  .collapsed .name,
  .collapsed .text,
  .collapsed .group {
    display: none;
  }

  .collapsed .group + .entry,
  .collapsed .group {
    margin-top: 0;
  }

  .collapsed .entry {
    justify-content: center;
    padding: 8px 0;
  }

  .collapsed .logo {
    justify-content: center;
    padding: 2px 0 12px;
  }

  .collapsed .fold {
    align-self: center;
    margin-top: 0 !important;
  }
</style>
