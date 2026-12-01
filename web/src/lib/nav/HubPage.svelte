<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import { locale, t } from '../i18n.svelte';
  import { itemIcon } from '../icons';
  import { settings } from '../settings.svelte';
  import type { Meta } from '../wiki/data';
  import GeodeBand from '../ui/GeodeBand.svelte';
  import Icon from '../ui/Icon.svelte';
  import Logo from '../ui/Logo.svelte';
  import { marquee } from '../ui/marquee';
  import Pictogram, { type PictKind } from '../ui/Pictogram.svelte';
  import { geodeUrl, loadGeodeTextures } from '../ui/geode';
  import { scanPack, type PackCard, type PackSection } from '../pack/scan';
  import { packFocus } from '../pack/packFocus.svelte';
  import { recent, type RecentEntry } from './recent.svelte';
  import { ago, dayNumber, greetingPart, packStats } from './hubStats';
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
    /** All files under kubejs/, for "your pack in numbers". */
    paths?: string[];
    read?: (path: string) => Promise<string>;
    /** The player's name for the greeting; none = no greeting. */
    player?: string | null;
  }

  let {
    meta,
    recipeCount,
    problems,
    reloading,
    canReload,
    canWrite,
    wikiAllowed,
    onstart,
    onsearch,
    onreload,
    onopenrecent,
    onopenproblem,
    menu,
    offline = false,
    progress = 'idle',
    paths = [],
    read,
    player = null,
  }: Props = $props();

  // Your pack in numbers: the same scan as "My pack", run again when the files change.
  let cards = $state<PackCard[] | null>(null);
  $effect(() => {
    const list = paths;
    // Only a new file list starts a new scan; the reader is a fresh function on every redraw.
    const reader = untrack(() => read);
    if (!reader || list.length === 0) return;
    let live = true;
    scanPack(list, reader)
      .then((found) => live && (cards = found))
      .catch(() => {});
    return () => (live = false);
  });
  const stats = $derived(cards ? packStats(cards, paths) : null);

  const greeting = $derived(player ? t(`hub.greet.${greetingPart(new Date().getHours())}` as 'hub.greet.day', { name: player }) : null);

  /** Day N since the first visit in this browser, like the game's day counter. Just for fun. */
  const FIRST_VISIT = 'kjslab.firstVisit';
  function firstVisit(): number {
    try {
      const stored = Number(localStorage.getItem(FIRST_VISIT));
      if (stored > 0) return stored;
      const now = Date.now();
      localStorage.setItem(FIRST_VISIT, String(now));
      return now;
    } catch {
      return Date.now();
    }
  }
  const day = dayNumber(firstVisit(), Date.now());

  const TIP_COUNT = 8;
  let tip = $state(1 + Math.floor(Math.random() * TIP_COUNT));
  const nextTip = () => (tip = (tip % TIP_COUNT) + 1);

  let floorTexture = $state(false);
  $effect(() => {
    void loadGeodeTextures().then((ok) => (floorTexture = ok));
  });

  /** Numbers rise to their value once, quickly (at once for people who asked for less motion). */
  function countUp(node: HTMLElement, target: number) {
    let frame = 0;
    const run = (value: number) => {
      cancelAnimationFrame(frame);
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        node.textContent = value.toLocaleString();
        return;
      }
      const start = performance.now();
      frame = requestAnimationFrame(function step(now) {
        const p = Math.min(1, (now - start) / 900);
        node.textContent = Math.round(value * (1 - Math.pow(1 - p, 3))).toLocaleString();
        if (p < 1) frame = requestAnimationFrame(step);
      });
    };
    run(target);
    return { update: run, destroy: () => cancelAnimationFrame(frame) };
  }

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
  const continueList = $derived(recent.list.slice(0, 4));

  /** "2 hours ago" in the page's language. */
  function whenText(at: number): string {
    const { value, unit } = ago(at, Date.now());
    return new Intl.RelativeTimeFormat(locale.lang, { numeric: 'auto' }).format(-value, unit);
  }

  /** A number opens My pack showing only what it counts. */
  function openPack(section: PackSection) {
    packFocus.section = section;
    location.hash = '#/pack';
  }

  const statTiles = $derived([
    { key: 'objects', value: stats?.objects, icon: 'minecraft:emerald', hint: t('hub.stat.openPack'), open: () => openPack('objects') },
    { key: 'recipes', value: stats?.recipes, icon: 'minecraft:crafting_table', hint: t('hub.stat.openPack'), open: () => openPack('recipes') },
    { key: 'rules', value: stats?.rules, icon: 'minecraft:redstone', hint: t('hub.stat.openPack'), open: () => openPack('rules') },
    { key: 'scripts', value: stats?.scripts, icon: 'minecraft:paper', hint: t('hub.stat.openCode'), open: () => (location.hash = '#/') },
  ]);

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
    <div class="work">
      {#if greeting}<div class="greeting pixel">{greeting}</div>{/if}

      <button type="button" class="ask" onclick={onsearch}>
        <img class="px" src={itemIcon('minecraft:spyglass')} alt="" onerror={hideBroken} />
        <b>{t('start.title')}</b>
        <span class="hint" use:marquee><span>{t('nav.searchHint')}</span></span>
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
                <span class="title" use:marquee><span>{taskTitle(task.id)}</span></span>
                <span class="text" use:marquee><span>{taskHint(task.id)}</span></span>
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
                <span class="icon small"><Icon srcs={[itemIcon(entry.page.icon)]} kind={entry.pict} size={32} /></span>
                <span class="title" use:marquee><span>{pageTitle(entry.id)}</span></span>
              </span>
            {:else}
              <a class="tile" href={entry.page.hash} style:--i={quick.length + 1 + i}>
                <span class="icon small"><Icon srcs={[itemIcon(entry.page.icon)]} kind={entry.pict} size={32} /></span>
                <span class="title" use:marquee><span>{pageTitle(entry.id)}</span></span>
                {#if entry.id === 'recipes' && shownRecipes !== null}<span class="count">{shownRecipes.toLocaleString()}</span>{/if}
              </a>
            {/if}
          {/each}
        </div>
      </section>

      <footer>
        <a class="side-link" href="#/">
          <img class="px" src={itemIcon('minecraft:command_block')} alt="" onerror={hideBroken} />
          {pageTitle('editor')} <span aria-hidden="true">→</span>
        </a>
        <a class="basics" href="#/wiki/basics" class:off={!wikiAllowed}>{t('hub.newHere')} {t('hub.basics')} · {t('hub.basicsTime')}</a>
      </footer>
    </div>

    <!-- Your pack: the numbers (each one a door into My pack), where you left off, a tip. -->
    <aside class="mine">
      <div class="mine-head">
        <b class="pixel">{t('hub.yourPack')}</b>
        <span class="day" title={t('hub.dayHint')}>
          <img class="px" src={itemIcon('minecraft:clock')} alt="" onerror={hideBroken} />
          {t('hub.day', { n: String(day) })}
        </span>
      </div>

      <div class="numbers">
        {#each statTiles as stat, i (stat.key)}
          <button type="button" class="number" style:--i={i} disabled={stat.value === undefined} title={stat.hint} onclick={stat.open}>
            <img class="px" src={itemIcon(stat.icon)} alt="" onerror={hideBroken} />
            <b class="pixel">{#if stat.value === undefined}–{:else}<span use:countUp={stat.value}></span>{/if}</b>
            <span class="label" use:marquee><span>{t(`hub.stat.${stat.key}` as 'hub.stat.rules')}</span></span>
          </button>
        {/each}
      </div>

      {#if meta || recipeCount !== null}
        <div class="facts">
          {#if meta}<span>{t('hub.stat.modsLine', { count: String(meta.mods.length) })}</span>{/if}
          {#if recipeCount !== null}<span>{t('hub.stat.gameRecipesLine', { count: recipeCount.toLocaleString() })}</span>{/if}
        </div>
      {/if}

      {#if continueList.length > 0}
        <div class="recent-block">
          <div class="group-label">{t('hub.continue')}</div>
          <ol class="timeline">
            {#each continueList as entry (`${entry.kind}:${entry.path}:${entry.task ?? ''}`)}
              {@const task = entry.task ? allTasks.find((x) => x.id === entry.task?.split(':')[0]) : undefined}
              <li>
                <button type="button" class="recent" onclick={() => onopenrecent(entry)} title={entry.path}>
                  {#if task}<img class="px" src={itemIcon(task.icon)} alt="" onerror={hideBroken} />{:else}<span class="file-icon"><Pictogram kind="code" size={18} /></span>{/if}
                  <span class="recent-what" use:marquee><span>{task ? `${taskTitle(task.id)} · ${fileName(entry.path)}` : fileName(entry.path)}</span></span>
                  <em>{whenText(entry.at)}</em>
                </button>
              </li>
            {/each}
          </ol>
        </div>
      {/if}

      <button type="button" class="tip" onclick={nextTip} title={t('hub.tipNext')}>
        <span class="tip-head">
          <img class="px" src={itemIcon('minecraft:amethyst_shard')} alt="" onerror={hideBroken} />
          <b class="pixel">{t('hub.tipTitle')}</b>
          <span class="tip-next" aria-hidden="true">↻</span>
        </span>
        {#key tip}<span class="tip-text">{t(`hub.tip.${tip}` as 'hub.tip.1')}</span>{/key}
      </button>
    </aside>
  </div>

  <!-- The page stands on the geode's floor: calcite, then amethyst. -->
  <div class="floor" class:textured={floorTexture} style:--calcite={`url(${geodeUrl('calcite')})`} style:--amethyst={`url(${geodeUrl('amethyst_block')})`} aria-hidden="true">
    <div class="floor-calcite"></div>
    <div class="floor-amethyst"></div>
  </div>
</div>

<style>
  .hub {
    height: 100%;
    overflow: auto;
    display: flex;
    flex-direction: column;
  }

  /* The geode band keeps its height; the column grows so the floor sits at the bottom. */
  .hub > :global(:first-child) {
    flex-shrink: 0;
  }

  .pack {
    display: flex;
    align-items: flex-end;
    gap: 16px;
    flex-wrap: wrap;
    max-width: 1176px;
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

  /* Two columns: doing things on the left, your pack on the right. */
  .column {
    width: 100%;
    max-width: 1240px;
    box-sizing: border-box;
    flex: 1 0 auto;
    margin: 0 auto;
    padding: 30px 32px 56px;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 320px;
    gap: 40px;
    align-items: start;
  }

  .work {
    display: flex;
    flex-direction: column;
    gap: 36px;
    min-width: 0;
  }

  .group-label {
    margin: 0 0 12px;
  }

  .greeting {
    margin-bottom: -18px;
    font-size: 24px;
    text-shadow: 2px 2px 0 #000;
    animation: rise-in var(--dur-slow) var(--ease) both;
  }

  .ask {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    padding: 16px 18px;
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
    gap: 12px;
  }

  .look {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 12px;
  }

  .tile {
    position: relative;
    display: flex;
    align-items: center;
    gap: 14px;
    min-width: 0;
    padding: 18px 18px;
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

  /* Look things up: standing tiles, the picture above the word. */
  .look .tile {
    flex-direction: column;
    justify-content: center;
    gap: 10px;
    padding: 20px 10px 16px;
    text-align: center;
  }

  .look .count {
    margin: -6px 0 0;
  }

  .icon {
    width: 32px;
    height: 32px;
    flex-shrink: 0;
  }

  .icon.small {
    width: 32px;
    height: 32px;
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
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
    padding-top: 16px;
    border-top: 1px solid var(--line);
  }

  .side-link {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: var(--text-muted);
    font-size: 14px;
    text-decoration: none;
  }

  .side-link:hover {
    color: var(--brand);
  }

  .side-link img,
  .recent img,
  .file-icon {
    width: 18px;
    height: 18px;
    flex-shrink: 0;
  }

  .file-icon {
    display: grid;
    place-items: center;
  }

  .basics {
    color: var(--text-faint);
    font-size: 13px;
    text-decoration: none;
  }

  .basics:hover {
    color: var(--brand);
  }

  .basics.off {
    pointer-events: none;
    opacity: 0.45;
  }

  /* Your pack, beside the work: a panel that stays in view while the left side scrolls. */
  .mine {
    position: sticky;
    top: 20px;
    display: flex;
    flex-direction: column;
    gap: 22px;
    padding: 20px;
    background: var(--surface);
    animation: rise-in var(--dur-slow) var(--ease) both;
    animation-delay: 200ms;
  }

  .mine-head {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .mine-head b {
    font-size: 18px;
    text-shadow: 2px 2px 0 #000;
  }

  .day {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--text-muted);
    font-size: 13px;
    cursor: help;
  }

  .day img {
    width: 18px;
    height: 18px;
  }

  .numbers {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .number {
    display: grid;
    grid-template-columns: auto 1fr;
    grid-template-rows: auto auto;
    column-gap: 10px;
    align-items: center;
    padding: 12px;
    background: var(--surface-2);
    color: var(--text);
    font: inherit;
    font-weight: 400;
    text-align: left;
    border-radius: 0;
    box-shadow: none;
    animation: rise-in var(--dur-slow) var(--ease) both;
    animation-delay: calc(300ms + var(--i, 0) * 50ms);
    transition: background var(--dur-fast) var(--ease);
  }

  .number:hover:not(:disabled) {
    background: var(--brand-tint);
  }

  .number:active:not(:disabled) {
    transform: none;
    box-shadow: none;
  }

  .number:disabled {
    cursor: default;
  }

  .number img {
    grid-row: span 2;
    width: 26px;
    height: 26px;
  }

  .number:hover:not(:disabled) img {
    animation: item-hop 420ms var(--ease);
  }

  .number b {
    font-size: 24px;
    line-height: 1;
    text-shadow: 2px 2px 0 #000;
  }

  .number .label {
    color: var(--text-muted);
    font-size: 12.5px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .facts {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 14px;
    margin-top: -10px;
    color: var(--text-faint);
    font-size: 12.5px;
  }

  /* Where you left off, as a little timeline. */
  .timeline {
    list-style: none;
    margin: 0;
    padding: 0 0 0 12px;
    border-left: 2px solid var(--brand-strong);
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .recent {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 5px 0;
    background: none;
    color: var(--text);
    font: inherit;
    font-size: 13.5px;
    font-weight: 400;
    text-align: left;
    border-radius: 0;
    box-shadow: none;
  }

  .recent:hover:not(:disabled) {
    background: none;
    color: var(--brand);
  }

  .recent:active:not(:disabled) {
    transform: none;
    box-shadow: none;
  }

  .recent-what {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .recent em {
    font-style: normal;
    font-size: 12px;
    color: var(--text-faint);
    white-space: nowrap;
  }

  .tip {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 14px 16px;
    background: var(--brand-tint);
    border: none;
    border-left: 4px solid var(--brand);
    color: var(--text);
    font: inherit;
    font-weight: 400;
    text-align: left;
    border-radius: 0;
    box-shadow: none;
  }

  .tip:hover:not(:disabled) {
    background: var(--brand-tint-2);
  }

  .tip:active:not(:disabled) {
    transform: none;
    box-shadow: none;
  }

  .tip-head {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .tip-head img {
    width: 20px;
    height: 20px;
  }

  .tip-head b {
    font-size: 15px;
    color: var(--brand);
    text-shadow: 2px 2px 0 #000;
  }

  .tip-next {
    margin-left: auto;
    color: var(--text-faint);
    transition: transform var(--dur) var(--ease);
  }

  .tip:hover .tip-next {
    transform: rotate(180deg);
    color: var(--brand);
  }

  .tip-text {
    font-size: 14px;
    line-height: 1.5;
    animation: fade-in var(--dur) var(--ease);
  }

  /* The floor of the geode under the page: calcite, then amethyst blocks. */
  .floor {
    flex-shrink: 0;
    image-rendering: pixelated;
  }

  .floor-calcite {
    height: 10px;
    background: #d9d4cf;
  }

  .floor-amethyst {
    height: 32px;
    background: #8a5fd0;
    box-shadow: inset 0 6px 0 rgba(0, 0, 0, 0.25);
  }

  .floor.textured .floor-calcite {
    background: var(--calcite) 0 0 / 16px 16px;
  }

  .floor.textured .floor-amethyst {
    background: var(--amethyst) 0 0 / 32px 32px;
  }

  /* Narrower: your pack moves under the work. */
  @media (max-width: 1100px) {
    .column {
      grid-template-columns: 1fr;
    }

    .mine {
      position: static;
    }

    .numbers {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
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
    .look,
    .numbers {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .ask .hint {
      display: none;
    }
  }
</style>
