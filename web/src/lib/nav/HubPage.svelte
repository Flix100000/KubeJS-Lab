<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '../i18n.svelte';
  import { itemIcon } from '../icons';
  import { settings } from '../settings.svelte';
  import type { Meta } from '../wiki/data';
  import GeodeBand from '../ui/GeodeBand.svelte';
  import Logo from '../ui/Logo.svelte';
  import Pictogram from '../ui/Pictogram.svelte';
  import MenuRow from '../ui/MenuRow.svelte';
  import { recent, type RecentEntry } from './recent.svelte';
  import { pageText, pageTitle, START_GROUPS, taskTitle, type StartTask } from './tasks';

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
    /** Console, language and settings (the ⋯ menu other pages have in their top bar). */
    menu?: Snippet;
  }

  let { meta, recipeCount, problems, reloading, canReload, canWrite, wikiAllowed, onstart, onsearch, onreload, onopenrecent, onopenproblem, menu, offline = false }: Props = $props();

  const allTasks = START_GROUPS.flatMap((g) => g.tasks);
  const QUICK = ['item', 'block', 'recipe', 'rule', 'ore'];
  const quick = QUICK.map((id) => allTasks.find((task) => task.id === id)!).filter(Boolean);
  const allowed = (task: StartTask) => task.writes === null || canWrite(task.writes);

  const errors = $derived(problems.filter((p) => p.severity === 'error').length);
  const warnings = $derived(problems.length - errors);
  const title = $derived(settings.packName.trim() || 'KubeJS Lab');
  const noWiki = $derived(wikiAllowed ? undefined : t('nav.noWiki'));

  const fileName = (path: string) => path.split('/').pop() ?? path;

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
  <GeodeBand variant="hub">
    <div class="pack">
      <Logo size={64} alive />
      <div>
        {#if settings.packName.trim()}<div class="kicker pixel">KubeJS <b>Lab</b></div>{/if}
        <h1 class="pixel">{title}</h1>
      </div>
      {#if meta}
        <span class="versions">{t('hub.versionLine', { mc: meta.minecraft, mods: String(meta.mods.length), kubejs: meta.kubejs })}</span>
      {/if}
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

  <div class="columns">
    <div class="left">
      <button type="button" class="ask" onclick={onsearch}>
        <img class="px" src={itemIcon('minecraft:spyglass')} alt="" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')} />
        <b>{t('start.title')}</b>
        <span class="hint">{t('nav.searchHint')}</span>
        <kbd>Ctrl K</kbd>
      </button>

      <MenuRow featured icon="minecraft:emerald" title={pageTitle('build')} text={pageText('build')} href="#/build" index={0} />
      <div class="quick">
        {#each quick as task, i (task.id)}
          <button type="button" class="pick" disabled={!allowed(task)} title={allowed(task) ? '' : t('start.noPermission')} style:--i={i} onclick={() => onstart(task.id)}>
            <img class="px" src={itemIcon(task.icon)} alt="" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')} />
            {taskTitle(task.id)}
          </button>
        {/each}
        <a class="pick more" href="#/build">{t('hub.quickAll')}</a>
      </div>

      <div class="group-label">{t('hub.groupLookUp')}</div>
      <div class="rows">
        <MenuRow icon="minecraft:writable_book" pict="book" title={pageTitle('pack')} text={pageText('pack')} href="#/pack" index={1} />
        <MenuRow
          icon="minecraft:knowledge_book"
          pict="recipe"
          title={pageTitle('recipes')}
          text={pageText('recipes')}
          count={shownRecipes === null ? undefined : shownRecipes.toLocaleString()}
          href="#/recipes"
          disabled={!wikiAllowed}
          reason={noWiki}
          index={2}
        />
        <MenuRow icon="minecraft:name_tag" pict="tag" title={pageTitle('tags')} text={pageText('tags')} href="#/tags" disabled={!wikiAllowed} reason={noWiki} index={3} />
        <MenuRow icon="minecraft:book" title={pageTitle('objects')} text={pageText('objects')} href="#/objects" disabled={!wikiAllowed} reason={noWiki} index={4} />
        <MenuRow icon="minecraft:bookshelf" pict="book" title={pageTitle('wiki')} text={pageText('wiki')} href="#/wiki" disabled={!wikiAllowed} reason={noWiki} index={5} />
      </div>

      <div class="group-label">{t('hub.groupPros')}</div>
      <div class="rows">
        <MenuRow icon="minecraft:command_block" pict="code" title={pageTitle('editor')} text={pageText('editor')} href="#/" index={6} />
      </div>
    </div>

    <div class="right">
      {#if recent.list.length > 0}
        <div class="group-label">{t('hub.continue')}</div>
        <div class="card">
          {#each recent.list as entry (`${entry.kind}:${entry.path}:${entry.task ?? ''}`)}
            {@const task = entry.task ? allTasks.find((x) => x.id === entry.task?.split(":")[0]) : undefined}
            <button type="button" class="line" onclick={() => onopenrecent(entry)}>
              {#if task}<img class="px" src={itemIcon(task.icon)} alt="" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')} />{:else}<span class="file-icon"><Pictogram kind="code" size={20} /></span>{/if}
              <span class="what">{task ? `${taskTitle(task.id)} · ${fileName(entry.path)}` : entry.path}</span>
              <em>{entry.kind === 'form' ? t('hub.continue.form') : t('hub.continue.file')}</em>
            </button>
          {/each}
        </div>
      {/if}

      <div class="group-label">{t('hub.notes')}</div>
      <div class="card">
        {#if problems.length === 0}
          <div class="line static"><span class="dot ok"></span>{t('hub.notesOk')}</div>
        {:else}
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
          {#if problems.length > 3}<div class="line static more-line">{t('hub.notesMore', { count: String(problems.length - 3) })}</div>{/if}
        {/if}
      </div>

      <div class="group-label">{t('hub.newHere')}</div>
      <div class="card">
        <a class="line" href="#/wiki/basics" class:off={!wikiAllowed}>
          <img class="px" src={itemIcon('minecraft:book')} alt="" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')} />
          <span class="what">{t('hub.basics')}</span>
          <em>{t('hub.basicsTime')}</em>
        </a>
      </div>
    </div>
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
    color: var(--text-muted);
    font-size: 14px;
    padding-bottom: 4px;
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

  .columns {
    display: grid;
    grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
    gap: 40px;
    max-width: 1320px;
    margin: 0 auto;
    padding: 18px 28px 40px;
  }

  .ask {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    margin-bottom: 18px;
    padding: 12px 14px;
    background: var(--bg-sunken);
    border: 2px solid var(--line-strong);
    color: var(--text-faint);
    font-weight: 400;
    text-align: left;
    box-shadow: none;
    border-radius: var(--radius);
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

  .quick {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 6px 0 4px;
  }

  .pick {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 5px 10px 5px 6px;
    background: var(--surface);
    color: var(--text);
    font-size: 14px;
    font-weight: 500;
    text-decoration: none;
    border-radius: 0;
    box-shadow: none;
    animation: rise-in var(--dur-slow) var(--ease) both;
    animation-delay: calc(60ms + var(--i, 5) * 30ms);
  }

  .pick:hover:not(:disabled) {
    background: var(--brand-tint);
  }

  .pick img {
    width: 18px;
    height: 18px;
  }

  .pick.more {
    color: var(--text-muted);
  }

  .group-label {
    margin: 20px 0 6px;
  }

  .right > .group-label:first-child {
    margin-top: 0;
  }

  .rows {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .card {
    background: var(--surface);
    padding: 2px 14px;
    animation: rise-in var(--dur-slow) var(--ease) both;
    animation-delay: 120ms;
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
    text-decoration: none;
    border-radius: 0;
    box-shadow: none;
    border-bottom: 1px solid var(--line);
  }

  .card > .line:last-child {
    border-bottom: none;
  }

  button.line:hover:not(:disabled),
  a.line:hover {
    background: none;
    color: var(--brand);
  }

  .line.static {
    color: var(--text-muted);
  }

  .line.off {
    pointer-events: none;
    opacity: 0.45;
  }

  .line img,
  .file-icon {
    width: 20px;
    height: 20px;
    flex-shrink: 0;
  }

  .file-icon {
    display: grid;
    place-items: center;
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

  .dot.ok {
    background: var(--ok);
  }

  .dot.warn {
    background: var(--warn);
  }

  .dot.error {
    background: var(--error);
  }

  .more-line {
    font-size: 13px;
  }

  @media (max-width: 900px) {
    .columns {
      grid-template-columns: 1fr;
      padding: 16px;
    }

    .status {
      margin-left: 0;
    }
  }
</style>
