<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '../i18n.svelte';
  import { itemIcon } from '../icons';
  import { settings } from '../settings.svelte';
  import type { Meta } from '../wiki/data';
  import GeodeBand from '../ui/GeodeBand.svelte';
  import Icon from '../ui/Icon.svelte';
  import Logo from '../ui/Logo.svelte';
  import Pictogram, { type PictKind } from '../ui/Pictogram.svelte';
  import { recent, type RecentEntry } from './recent.svelte';
  import { PAGES, pageTitle, START_GROUPS, taskHint, taskTitle, type PageLink, type StartTask } from './tasks';

  export interface HubProblem {
    severity: 'error' | 'warning';
    path: string | null;
    line: number;
    message: string;
  }

  interface Props {
    meta: Meta | null;
    recipeCount: number | null;
    problems: HubProblem[];
    reloading: boolean;
    canReload: boolean;
    canWrite: (path: string) => boolean;
    wikiAllowed: boolean;
    onstart: (task: string) => void;
    onsearch: () => void;
    onreload: () => void;
    onopenrecent: (entry: RecentEntry) => void;
    onopenproblem: (problem: HubProblem) => void;
    /** The game does not answer: the status says so instead of the last reload's result. */
    offline?: boolean;
    /** The last reload's outcome; the crystals flash with it. */
    progress?: 'idle' | 'running' | 'ok' | 'error';
    /** Console, language and settings (the ⋯ menu other pages have in their top bar). */
    menu?: Snippet;
  }

  let { meta, recipeCount, problems, reloading, canReload, canWrite, wikiAllowed, onstart, onsearch, onreload, onopenrecent, onopenproblem, menu, offline = false, progress = 'idle' }: Props = $props();

  const allTasks = START_GROUPS.flatMap((g) => g.tasks);
  const QUICK = ['item', 'block', 'recipe', 'ore', 'rule'];
  const quick = QUICK.map((id) => allTasks.find((task) => task.id === id)!).filter(Boolean);
  const allowed = (task: StartTask) => task.writes === null || canWrite(task.writes);

  /** The "look things up" row, in this order; each page once. */
  const LOOK: { id: PageLink['id']; pict: PictKind }[] = [
    { id: 'pack', pict: 'book' },
    { id: 'recipes', pict: 'recipe' },
    { id: 'tags', pict: 'tag' },
    { id: 'objects', pict: 'item' },
    { id: 'wiki', pict: 'book' },
  ];
  const look = LOOK.map((l) => ({ ...l, page: PAGES.find((p) => p.id === l.id)! }));

  const errors = $derived(problems.filter((p) => p.severity === 'error').length);
  const warnings = $derived(problems.length - errors);
  const title = $derived(settings.packName.trim() || 'KubeJS Lab');
  const continueList = $derived(recent.list.slice(0, 3));

  const fileName = (path: string) => path.split('/').pop() ?? path;
  const hideBroken = (e: Event) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden');

  /** The recipe count rises to its value once, quickly (none for people who asked for less motion). */
  let shownRecipes = $state<number | null>(null);
  $effect(() => {
    const target = recipeCount;
    if (target === null) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      shownRecipes = target;
      return;
    }
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const p = Math.min(1, (now - start) / 700);
      shownRecipes = Math.round(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  });
</script>

<div class="hub">
  <GeodeBand variant="hub" {progress}>
    <div class="pack">
      <Logo size={64} alive />
      <div class="name">
        {#if settings.packName.trim()}<div class="kicker pixel">KubeJS <b>Lab</b></div>{/if}
        <h1 class="pixel">{title}</h1>
        {#if meta}
          <span class="versions">{t('hub.versionLine', { mc: meta.minecraft, mods: String(meta.mods.length), kubejs: meta.kubejs })}</span>
        {/if}
      </div>
      <div class="status">
        {#if offline}
          <span class="chip error">{t('conn.offline.title')}</span>
        {:else}
          <span class="chip" class:ok={problems.length === 0} class:warn={errors === 0 && warnings > 0} class:error={errors > 0}>
            {problems.length === 0 ? t('hub.statusOk') : t('hub.statusProblems', { errors: String(errors), warnings: String(warnings) })}
          </span>
        {/if}
        <button class="secondary" onclick={onreload} disabled={reloading || !canReload}>⟳ {reloading ? t('action.reloading') : t('hub.reload')}</button>
        {#if menu}<span class="menu">{@render menu()}</span>{/if}
      </div>
    </div>
  </GeodeBand>

  <div class="column">
    <button type="button" class="ask" onclick={onsearch}>
      <img class="px" src={itemIcon('minecraft:spyglass')} alt="" onerror={hideBroken} />
      <b>{t('start.title')}</b>
      <span class="hint">{t('nav.searchHint')}</span>
      <kbd>Ctrl K</kbd>
    </button>

    {#if problems.length > 0 && !offline}
      <section class="problems">
        <div class="group-label">{t('hub.notes')}</div>
        <div class="card">
          {#each problems.slice(0, 3) as problem, i (i)}
            <button type="button" class="line" onclick={() => onopenproblem(problem)}>
              <span class="dot" class:error={problem.severity === 'error'} class:warn={problem.severity === 'warning'}></span>
              <span class="what">
                {#if problem.path}<span class="mono where">{fileName(problem.path)}{problem.line > 0 ? `:${problem.line}` : ''}</span>{/if}
                {problem.message}
              </span>
              <em>{t('hub.notesOpen')}</em>
            </button>
          {/each}
          {#if problems.length > 3}<div class="line static">{t('hub.notesMore', { count: String(problems.length - 3) })}</div>{/if}
        </div>
      </section>
    {/if}

    <section>
      <div class="group-label">{t('hub.groupBuild')}</div>
      <div class="build">
        {#each quick as task, i (task.id)}
          <button type="button" class="tile main" disabled={!allowed(task)} title={allowed(task) ? undefined : t('start.noPermission')} style:--i={i} onclick={() => onstart(task.id)}>
            <span class="icon"><Icon srcs={[itemIcon(task.icon)]} kind="item" size={32} /></span>
            <span class="words">
              <span class="title">{taskTitle(task.id)}</span>
              <span class="text">{taskHint(task.id)}</span>
            </span>
          </button>
        {/each}
        <a class="tile main all" href="#/build" style:--i={quick.length}>
          <span class="title">{t('hub.allTasks')}</span>
          <span class="arrow" aria-hidden="true">→</span>
        </a>
      </div>
    </section>

    <section>
      <div class="group-label">{t('hub.groupLookUp')}</div>
      <div class="look">
        {#each look as entry, i (entry.id)}
          {@const off = entry.page.wiki && !wikiAllowed}
          {#if off}
            <span class="tile off" title={t('nav.noWiki')} style:--i={quick.length + 1 + i}>
              <span class="icon small"><Icon srcs={[itemIcon(entry.page.icon)]} kind={entry.pict} size={24} /></span>
              <span class="title">{pageTitle(entry.id)}</span>
            </span>
          {:else}
            <a class="tile" href={entry.page.hash} style:--i={quick.length + 1 + i}>
              <span class="icon small"><Icon srcs={[itemIcon(entry.page.icon)]} kind={entry.pict} size={24} /></span>
              <span class="title">{pageTitle(entry.id)}</span>
              {#if entry.id === 'recipes' && shownRecipes !== null}<span class="count">{shownRecipes.toLocaleString()}</span>{/if}
            </a>
          {/if}
        {/each}
      </div>
    </section>

    <footer>
      <div class="continue">
        {#if continueList.length > 0}
          <span class="group-label inline">{t('hub.continue')}</span>
          {#each continueList as entry (`${entry.kind}:${entry.path}:${entry.task ?? ''}`)}
            {@const task = entry.task ? allTasks.find((x) => x.id === entry.task?.split(':')[0]) : undefined}
            <button type="button" class="recent" onclick={() => onopenrecent(entry)} title={entry.path}>
              {#if task}<img class="px" src={itemIcon(task.icon)} alt="" onerror={hideBroken} />{:else}<span class="file-icon"><Pictogram kind="code" size={18} /></span>{/if}
              <span>{task ? `${taskTitle(task.id)} · ${fileName(entry.path)}` : fileName(entry.path)}</span>
            </button>
          {/each}
        {/if}
      </div>
      <a class="side-link" href="#/">
        <img class="px" src={itemIcon('minecraft:command_block')} alt="" onerror={hideBroken} />
        {pageTitle('editor')} <span aria-hidden="true">→</span>
      </a>
    </footer>

    <a class="basics" href="#/wiki/basics" class:off={!wikiAllowed}>{t('hub.newHere')} {t('hub.basics')} · {t('hub.basicsTime')}</a>
  </div>
</div>

<style>
  .hub {
    height: 100%;
    overflow: auto;
  }

  .pack {
    display: flex;
    align-items: flex-end;
    gap: 16px;
    flex-wrap: wrap;
    max-width: 820px;
    margin: 0 auto;
  }

  .name {
    min-width: 0;
  }

  .kicker {
    font-size: 15px;
    color: var(--text-muted);
    text-shadow: 2px 2px 0 #000;
    margin-bottom: 4px;
  }

  .kicker b {
    color: var(--brand);
  }

  h1 {
    margin: 0;
    font-size: 36px;
    line-height: 1;
    text-shadow: 3px 3px 0 #000;
    animation: rise-in var(--dur-slow) var(--ease);
  }

  .versions {
    display: block;
    margin-top: 6px;
    color: var(--text-muted);
    font-size: 14px;
  }

  .status {
    margin-left: auto;
    display: flex;
    gap: 8px;
    align-items: center;
  }

  .menu :global(button.icon) {
    background: var(--surface-2);
    color: var(--text);
    padding: 5px 10px;
  }

  /* One calm column: search, build, look things up, then where you left off. */
  .column {
    max-width: 820px;
    margin: 0 auto;
    padding: 22px 28px 40px;
    display: flex;
    flex-direction: column;
    gap: 22px;
  }

  .group-label {
    margin: 0 0 8px;
  }

  .ask {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    padding: 13px 16px;
    background: var(--bg-sunken);
    border: 2px solid var(--line-strong);
    color: var(--text-faint);
    font-weight: 400;
    text-align: left;
    box-shadow: none;
    border-radius: var(--radius);
    animation: rise-in var(--dur-slow) var(--ease) both;
  }

  .ask:hover:not(:disabled) {
    background: var(--bg-sunken);
    border-color: var(--brand);
  }

  .ask img {
    width: 22px;
    height: 22px;
  }

  .ask b {
    color: var(--text);
    font-weight: 600;
    white-space: nowrap;
  }

  .ask .hint {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ask kbd {
    margin-left: auto;
  }

  .build {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }

  .look {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 8px;
  }

  .tile {
    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
    padding: 12px 14px;
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-weight: 400;
    text-align: left;
    text-decoration: none;
    border-radius: 0;
    box-shadow: none;
    overflow: hidden;
    animation: rise-in var(--dur-slow) var(--ease) both;
    animation-delay: calc(60ms + var(--i, 0) * 35ms);
    transition: background var(--dur-fast) var(--ease);
  }

  /* The purple bar of the menu rows, along the bottom edge of a tile. */
  .tile::after {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 3px;
    background: var(--brand);
    transform: scaleX(0);
    transform-origin: left;
    transition: transform var(--dur) var(--ease);
  }

  .tile:hover:not(:disabled):not(.off)::after {
    transform: none;
  }

  .tile:hover:not(:disabled):not(.off) {
    background: var(--surface-2);
  }

  .tile:active:not(:disabled) {
    transform: none;
    box-shadow: none;
  }

  .tile.main {
    background: var(--brand-tint);
  }

  .tile.main:hover:not(:disabled) {
    background: var(--brand-tint-2);
  }

  .tile:disabled,
  .tile.off {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .look .tile {
    padding: 10px 12px;
    gap: 10px;
  }

  .icon {
    width: 32px;
    height: 32px;
    flex-shrink: 0;
  }

  .icon.small {
    width: 24px;
    height: 24px;
  }

  /* A little hop, like an item lying on the ground. */
  .tile:hover:not(:disabled):not(.off) .icon {
    animation: item-hop 420ms var(--ease);
  }

  .words {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .title {
    font-weight: 600;
    font-size: 15px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .text {
    color: var(--text-muted);
    font-size: 13px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .tile.all {
    justify-content: space-between;
  }

  .tile.all .title {
    color: var(--brand);
  }

  .arrow {
    color: var(--brand);
    transition: transform var(--dur) var(--ease);
  }

  .tile.all:hover .arrow {
    transform: translateX(4px);
  }

  .count {
    margin-left: auto;
    font: 12.5px var(--font-mono);
    color: var(--text-faint);
  }

  .card {
    background: var(--surface);
    padding: 2px 14px;
  }

  .line {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 8px 0;
    background: none;
    color: var(--text);
    font-size: 14px;
    font-weight: 400;
    text-align: left;
    border-radius: 0;
    box-shadow: none;
    border-bottom: 1px solid var(--line);
  }

  .card > .line:last-child {
    border-bottom: none;
  }

  button.line:hover:not(:disabled) {
    background: none;
    color: var(--brand);
  }

  .line.static {
    color: var(--text-muted);
    font-size: 13px;
  }

  .what {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .where {
    color: var(--text-muted);
    margin-right: 6px;
  }

  .line em {
    font: normal 12.5px var(--font-mono);
    color: var(--text-faint);
  }

  .dot {
    width: 8px;
    height: 8px;
    flex-shrink: 0;
    background: var(--text-faint);
  }

  .dot.warn {
    background: var(--warn);
  }

  .dot.error {
    background: var(--error);
  }

  footer {
    display: flex;
    align-items: center;
    gap: 16px;
    flex-wrap: wrap;
    padding-top: 14px;
    border-top: 1px solid var(--line);
  }

  .continue {
    display: flex;
    align-items: center;
    gap: 6px 14px;
    flex-wrap: wrap;
    min-width: 0;
    flex: 1;
  }

  .group-label.inline {
    margin: 0;
  }

  .recent,
  .side-link {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 2px 0;
    background: none;
    color: var(--text);
    font-size: 14px;
    font-weight: 400;
    text-decoration: none;
    border-radius: 0;
    box-shadow: none;
    max-width: 260px;
  }

  .recent span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .recent:hover:not(:disabled),
  .side-link:hover {
    background: none;
    color: var(--brand);
  }

  .recent img,
  .side-link img,
  .file-icon {
    width: 18px;
    height: 18px;
    flex-shrink: 0;
  }

  .file-icon {
    display: grid;
    place-items: center;
  }

  .side-link {
    margin-left: auto;
    color: var(--text-muted);
  }

  .basics {
    align-self: center;
    color: var(--text-faint);
    font-size: 13px;
    text-decoration: none;
    margin-top: -6px;
  }

  .basics:hover {
    color: var(--brand);
  }

  .basics.off {
    pointer-events: none;
    opacity: 0.45;
  }

  @media (max-width: 900px) {
    .look {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }

    .status {
      margin-left: 0;
    }
  }

  @media (max-width: 640px) {
    .column {
      padding: 16px;
    }

    .build,
    .look {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .ask .hint {
      display: none;
    }
  }
</style>
