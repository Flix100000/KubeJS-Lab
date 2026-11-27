<script lang="ts" module>
  export type PickKind = 'item' | 'block' | 'fluid' | 'entity' | 'tag' | 'recipe';

  /** What the picker hands back: the id, and whether it is a tag (written with #). */
  export interface Pick {
    id: string;
    tag: boolean;
  }

  /** Which picker kind names the members of a tag registry. */
  const REGISTRY_KIND: Record<string, 'item' | 'block' | 'fluid' | 'entity'> = {
    'minecraft:item': 'item',
    'minecraft:block': 'block',
    'minecraft:fluid': 'fluid',
    'minecraft:entity_type': 'entity',
  };
</script>

<script lang="ts">
  import { itemIcon } from './api';
  import { t } from './i18n.svelte';
  import { loadRecipeIds, loadRegistry } from './wiki/data';

  interface Props {
    onpick: (pick: Pick) => void;
    onclose: () => void;
  }

  let { onpick, onclose }: Props = $props();

  interface Row {
    id: string;
    name?: string;
    icon?: string;
    detail?: string;
  }

  const REGISTRY: Record<Exclude<PickKind, 'tag' | 'recipe'>, string> = {
    item: 'minecraft:item',
    block: 'minecraft:block',
    fluid: 'minecraft:fluid',
    entity: 'minecraft:entity_type',
  };
  /** Tags of these registries, the ones scripts use most. */
  const TAG_REGISTRIES = ['minecraft:item', 'minecraft:block', 'minecraft:fluid', 'minecraft:entity_type'];
  const LIMIT = 300;

  let kind = $state<PickKind>('item');
  let tagRegistry = $state('minecraft:item');
  let query = $state('');
  let rows = $state<Row[]>([]);
  let loading = $state(false);
  let failed = $state(false);
  let active = $state(0);
  let input: HTMLInputElement | undefined = $state();
  let list: HTMLUListElement | undefined = $state();

  // Each kind is loaded when first shown; the dump cache keeps it for the next time.
  $effect(() => {
    const current = kind;
    const tags = tagRegistry;
    loading = true;
    failed = false;
    load(current, tags)
      .then((result) => {
        if (current === kind && tags === tagRegistry) rows = result;
      })
      .catch(() => (failed = true))
      .finally(() => (loading = false));
  });

  async function load(which: PickKind, tags: string): Promise<Row[]> {
    if (which === 'recipe') {
      return (await loadRecipeIds()).map((r) => ({ id: r.id, detail: r.type }));
    }
    if (which === 'tag') {
      const contents = await loadRegistry(tags);
      const icons = new Map(contents.entries.map((e) => [e.id, e.icon]));
      return contents.tags.map((tag) => ({
        id: tag.id,
        detail: t('picker.tagSize', { count: String(tag.values.length) }),
        // The first member with a picture stands for the tag.
        icon: tag.values.map((v) => icons.get(v)).find((icon) => icon),
      }));
    }
    const contents = await loadRegistry(REGISTRY[which]);
    return contents.entries.map((e) => ({ id: e.id, name: e.name, icon: e.icon }));
  }

  const matches = $derived.by(() => {
    const q = query.trim().toLowerCase().replace(/^#/, '');
    if (!q) return rows;
    const words = q.split(/\s+/);
    return rows.filter((row) => {
      const text = `${row.id} ${row.name ?? ''}`.toLowerCase();
      return words.every((word) => text.includes(word));
    });
  });
  const shown = $derived(matches.slice(0, LIMIT));

  $effect(() => {
    // A new search or kind starts at the top.
    void query;
    void kind;
    active = 0;
  });

  $effect(() => {
    input?.focus();
  });

  function choose(row: Row | undefined) {
    if (row) onpick({ id: row.id, tag: kind === 'tag' });
  }

  function keydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onclose();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      active = Math.min(active + 1, shown.length - 1);
      scrollToActive();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      active = Math.max(active - 1, 0);
      scrollToActive();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      choose(shown[active]);
    }
  }

  function scrollToActive() {
    queueMicrotask(() => list?.children[active]?.scrollIntoView({ block: 'nearest' }));
  }

  const KINDS: PickKind[] = ['item', 'block', 'fluid', 'entity', 'tag', 'recipe'];
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="backdrop" onmousedown={onclose}>
  <div class="picker" role="dialog" aria-modal="true" aria-label={t('picker.title')} tabindex="-1" onmousedown={(e) => e.stopPropagation()} onkeydown={keydown}>
    <div class="kinds" role="tablist">
      {#each KINDS as k (k)}
        <button role="tab" class="kind" class:on={kind === k} aria-selected={kind === k} onclick={() => ((kind = k), input?.focus())}>
          {t(`picker.kind.${k}` as const)}
        </button>
      {/each}
    </div>
    {#if kind === 'tag'}
      <div class="kinds sub" role="group" aria-label={t('picker.tagOf')}>
        {#each TAG_REGISTRIES as registry (registry)}
          <button class="kind small" class:on={tagRegistry === registry} onclick={() => ((tagRegistry = registry), input?.focus())}>
            {t(`picker.kind.${REGISTRY_KIND[registry]}` as const)}
          </button>
        {/each}
      </div>
    {/if}
    <input bind:this={input} bind:value={query} class="search" placeholder={t('picker.search')} spellcheck="false" autocomplete="off" />

    {#if loading && rows.length === 0}
      <p class="muted">{t('picker.loading')}</p>
    {:else if failed}
      <p class="muted">{t('picker.failed')}</p>
    {:else}
      <ul bind:this={list} class="rows" role="listbox" aria-label={t('picker.title')}>
        {#each shown as row, i (row.id)}
          <li role="option" aria-selected={i === active}>
            <button class="row" class:active={i === active} onclick={() => choose(row)} onmousemove={() => (active = i)}>
              {#if row.icon}
                <img src={itemIcon(row.icon)} alt="" width="32" height="32" loading="lazy" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')} />
              {:else}
                <span class="noicon"></span>
              {/if}
              <span class="id">{kind === 'tag' ? '#' : ''}{row.id}</span>
              {#if row.name}<span class="name">{row.name}</span>{/if}
              {#if row.detail}<span class="detail">{row.detail}</span>{/if}
            </button>
          </li>
        {:else}
          <li class="muted">{t('picker.none')}</li>
        {/each}
      </ul>
      {#if matches.length > LIMIT}
        <p class="muted">{t('picker.more', { count: String(matches.length - LIMIT) })}</p>
      {/if}
    {/if}
    <p class="hint">{t('picker.hint')}</p>
  </div>
</div>


<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.45);
    display: grid;
    place-items: start center;
    padding-top: 8vh;
    z-index: 30;
  }
  .picker {
    width: min(640px, calc(100vw - 32px));
    max-height: 78vh;
    display: flex;
    flex-direction: column;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 12px;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
  }
  .kinds {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-bottom: 8px;
  }
  .kinds.sub {
    margin-top: -4px;
  }
  .kind {
    background: none;
    color: var(--muted);
    border: 1px solid var(--border);
  }
  .kind.small {
    font-size: 12px;
    padding: 2px 8px;
  }
  .kind.on {
    color: var(--text);
    border-color: var(--accent);
    background: #0e639c55;
  }
  .search {
    box-sizing: border-box;
    width: 100%;
    padding: 6px 8px;
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 4px;
    margin-bottom: 8px;
  }
  .search:focus {
    outline: 1px solid var(--accent);
  }
  .rows {
    flex: 1;
    min-height: 0;
    overflow: auto;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 2px 6px;
    background: none;
    border-radius: 4px;
    text-align: left;
  }
  .row.active {
    background: var(--selected);
  }
  .row img,
  .noicon {
    width: 32px;
    height: 32px;
    flex: none;
  }
  .id {
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    font-size: 12px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .name,
  .detail {
    color: var(--muted);
    font-size: 12px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .detail {
    margin-left: auto;
  }
  .muted,
  .hint {
    color: var(--muted);
    font-size: 12px;
    margin: 6px 0 0;
  }
</style>
