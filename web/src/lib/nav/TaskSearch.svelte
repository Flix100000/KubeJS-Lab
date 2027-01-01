<script lang="ts">
  // The search for everything (Ctrl K): tasks and pages, what the pack already has, the game's
  // items and tags, the pack's files and the wiki, in groups. A click goes straight to the thing.
  import { untrack } from 'svelte';
  import { t } from '../i18n.svelte';
  import { itemIcon } from '../icons';
  import Overlay from '../ui/Overlay.svelte';
  import Pictogram from '../ui/Pictogram.svelte';
  import { marquee } from '../ui/marquee';
  import { ensurePackScan, packScan } from '../pack/packScan.svelte';
  import { packFocus } from '../pack/packFocus.svelte';
  import type { PackCard } from '../pack/scan';
  import { loadEvents, loadRegistry, type RegistryContents } from '../wiki/data';
  import { wikiQuery } from '../wiki/query.svelte';
  import { eventHits, goalHits, searchWiki, type WikiHit } from '../wiki/search';
  import { wikiHref } from '../wiki/route.svelte';
  import { rank } from './everything';
  import { pageFocus } from './pageFocus.svelte';
  import { PAGES, pageText, pageTitle, searchTasks, taskHint, taskTitle, type PageLink, type StartTask } from './tasks';

  interface Props {
    onclose: () => void;
    onstart: (task: string) => void;
    canWrite: (path: string) => boolean;
    wikiAllowed: boolean;
    /** All files under kubejs/. */
    paths?: string[];
    read?: (path: string) => Promise<string>;
    onopencard?: (card: PackCard) => void;
    onopenfile?: (path: string) => void;
  }

  let { onclose, onstart, canWrite, wikiAllowed, paths = [], read, onopencard, onopenfile }: Props = $props();

  let query = $state('');
  let active = $state(0);
  let input: HTMLInputElement | undefined = $state();
  let list: HTMLDivElement | undefined = $state();
  /** Groups opened past their first few hits with "show all". */
  let expanded = $state(new Set<Group>());

  $effect(() => {
    input?.focus();
  });

  // The game's items and tags and the wiki's events load the first time the search opens.
  let items = $state<RegistryContents | null>(null);
  let wikiHits = $state<WikiHit[]>([]);
  $effect(() => {
    if (!wikiAllowed) return;
    loadRegistry('minecraft:item')
      .then((c) => (items = c))
      .catch(() => {});
    loadEvents()
      .then((groups) => (wikiHits = eventHits(groups)))
      .catch(() => {});
  });
  $effect(() => {
    const list = paths;
    const reader = untrack(() => read);
    if (reader) ensurePackScan(list, reader);
  });

  type Group = 'tasks' | 'pages' | 'pack' | 'items' | 'tags' | 'files' | 'wiki';
  type Hit =
    | { kind: 'task'; task: StartTask; enabled: boolean }
    | { kind: 'page'; page: PageLink; enabled: boolean }
    | { kind: 'card'; card: PackCard; enabled: true }
    | { kind: 'item'; id: string; name: string; enabled: true }
    | { kind: 'tag'; id: string; size: number; enabled: true }
    | { kind: 'file'; path: string; enabled: true }
    | { kind: 'wiki'; hit: WikiHit; enabled: true }
    | { kind: 'more'; group: Group; total: number; enabled: true };

  const FEW = 5;
  const words = $derived(query.toLowerCase().split(/\s+/).filter(Boolean));
  const limit = (group: Group) => (expanded.has(group) ? 60 : FEW);

  const fileName = (path: string) => path.split('/').pop() ?? path;
  const kindLabel = (card: PackCard) =>
    card.kind.startsWith('reg:') ? t('pack.kind.created', { registry: card.kind.slice(4) }) : t(`pack.kind.${card.kind}` as 'pack.kind.rule');

  /** Each group with its hits and how many matched in all; empty groups are left out. */
  const groups = $derived.by(() => {
    const out: { group: Group; hits: Hit[]; total: number }[] = [];
    const add = (group: Group, hits: Hit[], total = hits.length) => {
      if (hits.length) out.push({ group, hits, total });
    };

    const taskList = searchTasks(query);
    // Without a query the list shows the first tasks and the pages, so it is a menu too.
    const taskLimit = words.length ? limit('tasks') : 8;
    add(
      'tasks',
      taskList.slice(0, taskLimit).map((task): Hit => ({ kind: 'task', task, enabled: task.writes === null || canWrite(task.writes) })),
      words.length ? taskList.length : Math.min(taskList.length, 8),
    );
    add(
      'pages',
      PAGES.filter((p) => words.every((w) => `${pageTitle(p.id)} ${pageText(p.id)}`.toLowerCase().includes(w))).map(
        (page): Hit => ({ kind: 'page', page, enabled: !page.wiki || wikiAllowed }),
      ),
    );
    if (!words.length) return out;

    const cards = rank(
      query,
      (packScan.cards ?? []).map((card) => ({ value: card, name: `${card.title} ${card.detail ?? ''}`, id: `${kindLabel(card)} ${card.path}` })),
      limit('pack'),
    );
    add('pack', cards.hits.map((card): Hit => ({ kind: 'card', card, enabled: true })), cards.total);

    if (items) {
      const found = rank(query, items.entries.map((e) => ({ value: e, name: e.name ?? '', id: e.id })), limit('items'));
      add('items', found.hits.map((e): Hit => ({ kind: 'item', id: e.id, name: e.name ?? e.id, enabled: true })), found.total);
      const tags = rank(query, items.tags.map((tag) => ({ value: tag, name: `#${tag.id}`, id: tag.id })), limit('tags'));
      add('tags', tags.hits.map((tag): Hit => ({ kind: 'tag', id: tag.id, size: tag.values.length, enabled: true })), tags.total);
    }

    const files = rank(query, paths.map((path) => ({ value: path, name: fileName(path), id: path })), limit('files'));
    add('files', files.hits.map((path): Hit => ({ kind: 'file', path, enabled: true })), files.total);

    if (wikiAllowed) {
      const found = [...goalHits(query).filter((h) => h.kind === 'goal'), ...searchWiki(query, wikiHits, () => true)];
      add('wiki', found.slice(0, limit('wiki')).map((hit): Hit => ({ kind: 'wiki', hit, enabled: true })), found.length);
    }
    return out;
  });

  /** The rows in order, a "show all" row after every group that has more. */
  const rows = $derived(
    groups.flatMap(({ group, hits, total }) => {
      const more: Hit[] = total > hits.length && words.length ? [{ kind: 'more', group, total, enabled: true }] : [];
      return [{ label: group, hits: [...hits, ...more] }];
    }),
  );
  const flat = $derived(rows.flatMap((r) => r.hits));

  $effect(() => {
    void query;
    active = 0;
    expanded = new Set();
  });

  /** "Show all": the pages that can search open with the word typed in; the rest grow in place. */
  function showAll(group: Group) {
    const text = query.trim();
    if (group === 'items') {
      pageFocus.recipeQuery = text;
      return go('#/recipes');
    }
    if (group === 'tags') {
      pageFocus.tagQuery = text;
      return go('#/tags');
    }
    if (group === 'pack') {
      packFocus.query = text;
      return go('#/pack');
    }
    if (group === 'wiki') {
      wikiQuery.text = text;
      return go(wikiHref('home'));
    }
    expanded = new Set([...expanded, group]);
  }

  function go(hash: string) {
    onclose();
    location.hash = hash;
  }

  function open(hit: Hit | undefined) {
    if (!hit || !hit.enabled) return;
    if (hit.kind === 'more') return showAll(hit.group);
    onclose();
    if (hit.kind === 'task') onstart(hit.task.id);
    else if (hit.kind === 'page') location.hash = hit.page.hash;
    else if (hit.kind === 'card') onopencard?.(hit.card);
    else if (hit.kind === 'file') onopenfile?.(hit.path);
    else if (hit.kind === 'wiki') location.hash = hit.hit.href;
    else if (hit.kind === 'item') {
      pageFocus.recipeItem = hit.id;
      location.hash = '#/recipes';
    } else if (hit.kind === 'tag') {
      pageFocus.tag = hit.id;
      location.hash = '#/tags';
    }
  }

  function keys(event: KeyboardEvent) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      active = (active + step + flat.length) % Math.max(flat.length, 1);
      list?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter') {
      event.preventDefault();
      open(flat[active]);
    }
  }

  const GROUP_LABEL: Record<Group, () => string> = {
    tasks: () => t('nav.tasks'),
    pages: () => t('nav.pages'),
    pack: () => t('nav.group.pack'),
    items: () => t('nav.group.items'),
    tags: () => t('nav.group.tags'),
    files: () => t('nav.group.files'),
    wiki: () => t('nav.group.wiki'),
  };

  function words3(hit: Hit): { title: string; text: string; icon?: string } {
    switch (hit.kind) {
      case 'task':
        return { title: taskTitle(hit.task.id), text: taskHint(hit.task.id), icon: hit.task.icon };
      case 'page':
        return { title: pageTitle(hit.page.id), text: pageText(hit.page.id), icon: hit.page.icon };
      case 'card':
        return { title: hit.card.title || fileName(hit.card.path), text: `${kindLabel(hit.card)} · ${fileName(hit.card.path)}`, icon: hit.card.icon };
      case 'item':
        return { title: hit.name, text: `${hit.id} · ${t('nav.itemHint')}`, icon: hit.id };
      case 'tag':
        return { title: `#${hit.id}`, text: t('nav.tagHint', { count: String(hit.size) }), icon: 'minecraft:name_tag' };
      case 'file':
        return { title: fileName(hit.path), text: hit.path };
      case 'wiki':
        return { title: hit.hit.label, text: hit.hit.detail, icon: hit.hit.icon ?? 'minecraft:bookshelf' };
      case 'more':
        return { title: t('nav.showAll', { count: String(hit.total) }), text: '' };
    }
  }

  function indexOf(hit: Hit): number {
    return flat.indexOf(hit);
  }
</script>

<Overlay label={t('nav.search')} {onclose} size="wide">
  <div class="search">
    <input bind:this={input} bind:value={query} onkeydown={keys} placeholder={t('nav.searchHint')} spellcheck="false" aria-label={t('nav.search')} />
    <div class="list" bind:this={list} role="listbox" aria-label={t('nav.search')}>
      {#each rows as row (row.label)}
        <div class="group-label">{GROUP_LABEL[row.label]()}</div>
        {#each row.hits as hit (hit)}
          {@const i = indexOf(hit)}
          {@const w = words3(hit)}
          <button
            type="button"
            class="hit lift"
            class:more={hit.kind === 'more'}
            class:active={i === active}
            data-i={i}
            role="option"
            aria-selected={i === active}
            disabled={!hit.enabled}
            title={hit.enabled ? '' : hit.kind === 'task' ? t('start.noPermission') : t('nav.noWiki')}
            onmouseenter={() => (active = i)}
            onclick={() => open(hit)}
          >
            {#if hit.kind === 'more'}
              <span class="arrow" aria-hidden="true">↓</span>
            {:else if w.icon}
              <img class="px" src={itemIcon(w.icon)} alt="" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')} />
            {:else}
              <span class="pict"><Pictogram kind="code" size={20} /></span>
            {/if}
            <span class="title" use:marquee><span>{w.title}</span></span>
            <span class="text" use:marquee><span>{w.text}</span></span>
          </button>
        {/each}
      {/each}
      {#if flat.length === 0}<p class="nothing">{t('nav.nothing')}</p>{/if}
    </div>
    <div class="keys">{t('nav.keys')}</div>
  </div>
</Overlay>

<style>
  .search {
    display: flex;
    flex-direction: column;
    max-height: min(680px, calc(100vh - 48px));
    max-height: min(680px, calc(100svh - 48px));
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
    padding: 12px 8px 4px;
  }

  .hit {
    display: grid;
    grid-template-columns: 24px minmax(120px, max-content) minmax(0, 1fr);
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

  .hit img,
  .pict {
    width: 24px;
    height: 24px;
  }

  .pict {
    display: grid;
    place-items: center;
  }

  .title {
    font-weight: 600;
    max-width: 340px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .text {
    color: var(--text-muted);
    font-size: 13.5px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .hit.more .title {
    color: var(--brand);
    font-weight: 500;
  }

  .arrow {
    color: var(--brand);
    text-align: center;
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
    font: 12.5px var(--font-mono);
  }
</style>
