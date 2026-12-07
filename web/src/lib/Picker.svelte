<script lang="ts" module>
  import type { IdKind } from './context';

  export type PickKind = 'item' | 'block' | 'fluid' | 'entity' | 'tag' | 'mod' | 'recipe' | 'loot' | 'advancement' | 'other';

  /**
   * What the picker hands back. The prefix is how KubeJS writes it in a string: # for a tag, @ for
   * every item of a mod.
   */
  export interface Pick {
    id: string;
    prefix: '' | '#' | '@';
  }

  /** The tab to open on for what the cursor's spot expects. */
  export function pickKindFor(kind: IdKind | null): PickKind {
    if (kind === null || kind === 'ingredient') return 'item';
    return kind.startsWith('registry:') ? 'other' : (kind as PickKind);
  }

  const REGISTRY: Record<'item' | 'block' | 'fluid' | 'entity', string> = {
    item: 'minecraft:item',
    block: 'minecraft:block',
    fluid: 'minecraft:fluid',
    entity: 'minecraft:entity_type',
  };
</script>

<script lang="ts">
  import Icon from './ui/Icon.svelte';
  import { pictFor, type PictKind } from './ui/Pictogram.svelte';
  import { blockIcon, entityIcon } from './icons';
  import Loading from './ui/Loading.svelte';
  import { itemIcon } from './api';
  import { t } from './i18n.svelte';
  import { matches as matchesQuery, parseQuery, relevance, type Searchable } from './pickerSearch';
  import { loadDataIds, loadRecipeIds, loadRegistries, loadRegistry, type RegistryInfo, type StateProperty } from './wiki/data';

  interface Props {
    initial?: PickKind;
    /** The registry the "other" and "tag" tabs start on, e.g. minecraft:enchantment. */
    registry?: string;
    onpick: (pick: Pick) => void;
    onclose: () => void;
    /** Picking fills a form field (not the code at the cursor): the hint says so. */
    forField?: boolean;
  }

  let { initial = 'item', registry, onpick, onclose, forField = false }: Props = $props();

  interface Row extends Searchable {
    id: string;
    name?: string;
    icon?: string;
    detail?: string;
    /** For recipes: one picture per ingredient, to show what it is made of. */
    inputs?: (string | undefined)[];
    /** For blocks: the state properties, for `minecraft:oak_log[axis=y]`. */
    states?: StateProperty[];
  }

  const namespace = (id: string) => (id.includes(':') ? id.split(':')[0] : 'minecraft');
  function row(id: string, extra: Partial<Row> = {}): Row {
    return {
      id,
      mods: [namespace(id)],
      members: [id],
      text: `${id} ${extra.name ?? ''}`.toLowerCase(),
      ...extra,
    };
  }

  const LIMIT = 300;
  const KINDS: PickKind[] = ['item', 'block', 'fluid', 'entity', 'tag', 'mod', 'recipe', 'loot', 'advancement', 'other'];

  // The dialog is mounted fresh each time, so the starting tab is read once on purpose.
  // svelte-ignore state_referenced_locally
  let kind = $state<PickKind>(initial);

  /** What a row shows: blocks as the game draws them, mobs as 3D models, else the row's item. */
  function rowPictures(row: { id: string; icon?: string }): (string | undefined)[] {
    const item = row.icon ? itemIcon(row.icon) : undefined;
    if (kind === 'block') return [blockIcon(row.id), item];
    if (kind === 'entity') return [entityIcon(row.id), item];
    return [item];
  }
  // svelte-ignore state_referenced_locally
  let tagRegistry = $state(registry ?? 'minecraft:item');
  // svelte-ignore state_referenced_locally
  let otherRegistry = $state(registry ?? 'minecraft:mob_effect');
  /** The pictogram of the open tab, for rows the game has no picture for. */
  const rowPict = $derived<PictKind>(kind === 'other' ? pictFor(otherRegistry) : kind === 'tag' ? 'tag' : kind);
  let registries = $state<RegistryInfo[]>([]);
  let query = $state('');
  let rows = $state<Row[]>([]);
  /** Tag → members of the registry the rows come from, for #tag in the search. */
  let tagIndex = $state(new Map<string, Set<string>>());
  let modFilter = $state('');
  let loading = $state(false);
  let failed = $state(false);
  let active = $state(0);
  let input: HTMLInputElement | undefined = $state();
  let list: HTMLUListElement | undefined = $state();

  loadRegistries()
    .then((all) => (registries = all))
    .catch(() => {});
  const withTags = $derived(registries.filter((r) => r.tags > 0));
  const prefix = $derived<Pick['prefix']>(kind === 'tag' ? '#' : kind === 'mod' ? '@' : '');

  // Each list is loaded when first shown; the dump cache keeps it for the next time.
  $effect(() => {
    const current = kind;
    const tags = tagRegistry;
    const other = otherRegistry;
    loading = true;
    failed = false;
    load(current, tags, other)
      .then((result) => {
        if (current === kind && tags === tagRegistry && other === otherRegistry) {
          rows = result.rows;
          tagIndex = result.tags;
        }
      })
      .catch(() => (failed = true))
      .finally(() => (loading = false));
  });

  const indexOf = (contents: { tags: { id: string; values: string[] }[] }) =>
    new Map(contents.tags.map((tag) => [tag.id, new Set(tag.values)]));

  async function load(which: PickKind, tags: string, other: string): Promise<{ rows: Row[]; tags: Map<string, Set<string>> }> {
    const none = new Map<string, Set<string>>();
    if (which === 'recipe') return recipeRows();
    if (which === 'loot') return { rows: (await loadDataIds()).lootTables.map((id) => row(id)), tags: none };
    if (which === 'advancement') return { rows: (await loadDataIds()).advancements.map((id) => row(id)), tags: none };
    if (which === 'mod') return { rows: await modRows(), tags: none };
    if (which === 'tag') {
      const contents = await loadRegistry(tags);
      const icons = new Map(contents.entries.map((e) => [e.id, e.icon]));
      return {
        rows: contents.tags.map((tag) =>
          row(tag.id, {
            detail: t('picker.size', { count: String(tag.values.length) }),
            // The first member with a picture stands for the tag.
            icon: tag.values.map((v) => icons.get(v)).find((icon) => icon),
            // Its members count for #tag and @mod in the search.
            members: [...tag.values],
            mods: [namespace(tag.id), ...new Set(tag.values.map(namespace))],
          }),
        ),
        tags: indexOf(contents),
      };
    }
    const contents = await loadRegistry(which === 'other' ? other : REGISTRY[which]);
    return { rows: contents.entries.map((e) => row(e.id, { name: e.name, icon: e.icon, states: e.states })), tags: indexOf(contents) };
  }

  /** Recipes show what they make and from what, and are found by their result too. */
  async function recipeRows(): Promise<{ rows: Row[]; tags: Map<string, Set<string>> }> {
    const [recipes, items] = await Promise.all([loadRecipeIds(), loadRegistry('minecraft:item')]);
    const byId = new Map(items.entries.map((e) => [e.id, e]));
    const result = recipes.map((r) => {
      const output = r.output ? byId.get(r.output) : undefined;
      const amount = r.count && r.count > 1 ? `${r.count}× ` : '';
      const name = output ? `${amount}${output.name ?? output.id}` : undefined;
      return row(r.id, {
        name,
        icon: output?.icon,
        detail: r.type?.replace(/^minecraft:/, ''),
        inputs: (r.inputs ?? []).map((input) => (input ? byId.get(input)?.icon : undefined)),
        mods: [namespace(r.id), ...(r.output ? [namespace(r.output)] : [])],
        members: r.output ? [r.output] : [],
        text: `${r.id} ${r.output ?? ''} ${name ?? ''}`.toLowerCase(),
      });
    });
    return { rows: result, tags: indexOf(items) };
  }

  /** Every mod with items, for '@mod': all items of that mod in one ingredient. */
  async function modRows(): Promise<Row[]> {
    const items = await loadRegistry('minecraft:item');
    const mods = new Map<string, { count: number; icon?: string }>();
    for (const entry of items.entries) {
      const mod = entry.id.split(':')[0];
      const known = mods.get(mod) ?? { count: 0, icon: entry.icon };
      known.count++;
      mods.set(mod, known);
    }
    return [...mods.entries()].map(([id, m]) =>
      row(id, { icon: m.icon, detail: t('picker.size', { count: String(m.count) }), mods: [id] }),
    );
  }

  /** Mods in the current list, for the filter dropdown, with how many rows each has. */
  const mods = $derived.by(() => {
    const counts = new Map<string, number>();
    for (const r of rows) counts.set(r.mods[0], (counts.get(r.mods[0]) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  });

  const matches = $derived.by(() => {
    const parsed = parseQuery(query);
    if (modFilter) parsed.mods.push(modFilter);
    if (parsed.mods.length === 0 && parsed.tags.length === 0 && parsed.words.length === 0) return rows;
    const found = rows.filter((r) => matchesQuery(r, parsed, tagIndex));
    if (parsed.words.length === 0) return found;
    // Best fits first; a stable sort keeps the list's order among equals.
    return found
      .map((row, index) => ({ row, index, rank: relevance(row.id, row.name, parsed.words) }))
      .sort((a, b) => a.rank - b.rank || a.index - b.index)
      .map((entry) => entry.row);
  });
  /** How many rows are listed; grows with "show more", back to LIMIT on a new search. */
  let limit = $state(LIMIT);
  const shown = $derived(matches.slice(0, limit));

  $effect(() => {
    // A new search or list starts at the top.
    void query;
    void kind;
    void tagRegistry;
    void otherRegistry;
    void modFilter;
    active = 0;
    limit = LIMIT;
  });

  $effect(() => {
    input?.focus();
  });

  function choose(row: Row | undefined) {
    if (row) onpick({ id: row.id, prefix });
  }

  /** The block whose state is being chosen, and the values set so far (unset ones are not written). */
  let stateOf = $state<Row | null>(null);
  let stateValues = $state<Record<string, string>>({});
  let stateDialog: HTMLDivElement | undefined = $state();
  const canChooseState = (r: Row | undefined) => kind === 'block' && !!r?.states?.length;
  function openState(r: Row | undefined) {
    if (!r || !canChooseState(r)) return;
    stateOf = r;
    stateValues = {};
    queueMicrotask(() => stateDialog?.querySelector<HTMLElement>('.properties button, .properties select')?.focus());
  }
  function closeState() {
    stateOf = null;
    queueMicrotask(() => input?.focus());
  }
  const stateText = $derived.by(() => {
    if (!stateOf) return '';
    const set = (stateOf.states ?? []).filter((p) => stateValues[p.name]).map((p) => `${p.name}=${stateValues[p.name]}`);
    return set.length ? `${stateOf.id}[${set.join(',')}]` : stateOf.id;
  });
  function toggleValue(property: string, value: string) {
    stateValues[property] = stateValues[property] === value ? '' : value;
  }
  const insertState = () => onpick({ id: stateText, prefix: '' });

  function keydown(event: KeyboardEvent) {
    if (stateOf) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeState();
      } else if (event.key === 'Enter' && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault();
        insertState();
      }
      return;
    }
    if (event.key === 'ArrowRight' && event.target === input && input?.selectionStart === query.length && canChooseState(shown[active])) {
      event.preventDefault();
      openState(shown[active]);
    } else if (event.key === 'Escape') {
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
    } else if (event.key === 'Enter' && event.target === input) {
      event.preventDefault();
      choose(shown[active]);
    }
  }

  function scrollToActive() {
    queueMicrotask(() => list?.children[active]?.scrollIntoView({ block: 'nearest' }));
  }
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
    {#if kind === 'tag' || kind === 'other'}
      <label class="registry">
        {kind === 'tag' ? t('picker.tagOf') : t('picker.registry')}
        {#if kind === 'tag'}
          <select bind:value={tagRegistry}>
            {#each withTags as r (r.name)}<option value={r.name}>{r.name} ({r.tags})</option>{/each}
          </select>
        {:else}
          <select bind:value={otherRegistry}>
            {#each registries as r (r.name)}<option value={r.name}>{r.name} ({r.entries})</option>{/each}
          </select>
        {/if}
      </label>
    {/if}
    {#if kind === 'mod'}
      <p class="muted top">{t('picker.modHint')}</p>
    {/if}
    <div class="searchbar">
      <input bind:this={input} bind:value={query} class="search" placeholder={t('picker.search')} spellcheck="false" autocomplete="off" />
      {#if kind !== 'mod'}
        <select class="modfilter" bind:value={modFilter} aria-label={t('picker.modFilter')}>
          <option value="">{t('picker.allMods')}</option>
          {#each mods as [mod, count] (mod)}<option value={mod}>{mod} ({count})</option>{/each}
        </select>
      {/if}
    </div>

    {#if stateOf}
      <div class="state" bind:this={stateDialog}>
        <div class="state-head">
          <button type="button" class="quiet small" onclick={closeState}>← {t('picker.state.back')}</button>
          {#if stateOf.icon}<img src={itemIcon(stateOf.icon)} alt="" width="32" height="32" />{/if}
          <span class="id">{stateOf.id}</span>
          {#if stateOf.name}<span class="name">{stateOf.name}</span>{/if}
        </div>
        <div class="properties">
          {#each stateOf.states ?? [] as property (property.name)}
            <div class="property">
              <span class="pname">{property.name}</span>
              {#if property.values.length <= 6}
                <span class="values">
                  {#each property.values as value (value)}
                    <button type="button" class="value" class:on={stateValues[property.name] === value} class:default={value === property.defaultValue} aria-pressed={stateValues[property.name] === value} onclick={() => toggleValue(property.name, value)}>{value}</button>
                  {/each}
                </span>
              {:else}
                <select class="state-select" bind:value={stateValues[property.name]} aria-label={property.name}>
                  <option value="">{t('picker.state.unset')}</option>
                  {#each property.values as value (value)}<option {value}>{value}</option>{/each}
                </select>
              {/if}
              <span class="muted inline">{t('picker.state.default', { value: property.defaultValue })}</span>
            </div>
          {/each}
        </div>
        <pre class="state-preview">{stateText}</pre>
        <div class="state-buttons">
          <button type="button" onclick={insertState}>{t('picker.state.insert')}</button>
        </div>
      </div>
      <p class="hint">{t('picker.state.hint')}</p>
    {:else if loading && rows.length === 0}
      <Loading text={t('picker.loading')} />
    {:else if failed}
      <p class="muted">{t('picker.failed')}</p>
    {:else}
      <ul bind:this={list} class="rows" role="listbox" aria-label={t('picker.title')}>
        {#each shown as row, i (row.id)}
          <li role="option" aria-selected={i === active} class="option">
            <button class="row" class:active={i === active} onclick={() => choose(row)} onmousemove={() => (active = i)}>
              <span class="item-slot">
                <Icon srcs={rowPictures(row)} kind={rowPict} size={24} lazy />
              </span>
              <span class="id">{prefix}{row.id}</span>
              {#if row.name}<span class="name">{row.name}</span>{/if}
              {#if row.inputs && row.inputs.length > 0}
                <span class="inputs" aria-hidden="true">
                  {#each row.inputs.slice(0, 9) as input, n (n)}
                    {#if input}<img src={itemIcon(input)} alt="" width="16" height="16" loading="lazy" />{:else}<span class="slot"></span>{/if}
                  {/each}
                </span>
              {/if}
              {#if row.detail}<span class="detail">{row.detail}</span>{/if}
            </button>
            {#if canChooseState(row)}
              <button type="button" class="state-open" class:active={i === active} title={t('picker.state.open', { count: String(row.states?.length ?? 0) })} aria-label={t('picker.state.open', { count: String(row.states?.length ?? 0) })} onclick={() => openState(row)} onmousemove={() => (active = i)}>[{row.states?.length}]</button>
            {/if}
          </li>
        {:else}
          <li class="muted">{t('picker.none')}</li>
        {/each}
      </ul>
      {#if matches.length > limit}
        <p class="more">
          <span class="muted">{t('picker.more', { count: String(matches.length - limit) })}</span>
          <button type="button" class="quiet small" onclick={() => (limit += LIMIT)}>{t('picker.showMore', { count: String(Math.min(LIMIT, matches.length - limit)) })}</button>
          <button type="button" class="quiet small" onclick={() => (limit = matches.length)}>{t('picker.showAll', { count: String(matches.length) })}</button>
        </p>
      {/if}
      <p class="hint">{forField ? t('picker.hintField') : t('picker.hint')}{kind === 'block' ? ` ${t('picker.state.hintList')}` : ''}</p>
    {/if}
  </div>
</div>

<style>
  .more {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    margin: 6px 0 0;
  }
  .item-slot {
    width: 32px;
    height: 32px;
    flex: none;
    display: grid;
    place-items: center;
    background: var(--slot);
    box-shadow:
      inset 2px 2px 0 var(--slot-dark),
      inset -2px -2px 0 var(--slot-light);
  }
  .item-slot :global(img) {
    width: 24px;
    height: 24px;
    image-rendering: pixelated;
    transition: transform var(--dur-fast) var(--ease);
  }
  .row.active .item-slot :global(img) {
    transform: translateY(-2px);
  }

  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(8, 6, 12, 0.62);
    display: grid;
    place-items: start center;
    padding-top: 8vh;
    z-index: 30;
  }
  .picker {
    width: min(760px, calc(100vw - 32px));
    max-height: 80vh;
    display: flex;
    flex-direction: column;
    background: var(--bg);
    border: 1px solid var(--line-strong);
    padding: 14px 16px 10px;
    box-shadow:
      0 -3px 0 var(--brand-strong),
      var(--shadow-pop);
    animation: pop-in var(--dur) var(--ease);
  }
  .kinds {
    display: flex;
    flex-wrap: wrap;
    gap: 2px;
    margin-bottom: 10px;
    border-bottom: 1px solid var(--line);
  }
  .kind {
    background: none;
    color: var(--text-muted);
    font-weight: 500;
    border-radius: 0;
    box-shadow: inset 0 -2px 0 transparent;
    padding: 6px 12px;
  }
  .kind.on {
    color: var(--text);
    background: var(--brand-tint);
    box-shadow: inset 0 -2px 0 var(--brand);
  }
  .registry {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
    color: var(--text-muted);
    font-size: 13px;
  }
  select {
    flex: 1;
  }
  .searchbar {
    display: flex;
    gap: 6px;
    margin-bottom: 8px;
  }
  .searchbar .search {
    flex: 1;
    margin-bottom: 0;
  }
  .modfilter {
    flex: 0 0 auto;
    max-width: 40%;
  }
  .inputs {
    display: flex;
    gap: 1px;
    flex: none;
  }
  .inputs img,
  .slot {
    width: 16px;
    height: 16px;
  }
  .search {
    box-sizing: border-box;
    width: 100%;
    padding: 8px 10px !important;
    margin-bottom: 8px;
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
    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    padding: 4px 8px;
    background: none;
    color: var(--text);
    font-weight: 400;
    border-radius: 0;
    box-shadow: none;
    text-align: left;
  }
  .option {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .state-open {
    flex: none;
    padding: 2px 6px;
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    font-size: 12px;
    background: none;
    color: var(--text-muted);
    border: 1px solid var(--line);
  }
  .state-open.active,
  .state-open:hover {
    color: var(--text);
    border-color: var(--brand);
  }
  .state {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-height: 0;
    overflow: auto;
  }
  .state-head {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .small {
    padding: 2px 8px;
  }
  .properties {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .property {
    display: grid;
    grid-template-columns: 120px 1fr auto;
    align-items: center;
    gap: 8px;
  }
  .pname {
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    font-weight: 600;
  }
  .values {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .value {
    padding: 2px 8px;
    background: none;
    color: var(--text-muted);
    border: 1px solid var(--line);
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    font-size: 13px;
  }
  .value.default {
    border-style: dashed;
  }
  .value.on {
    color: var(--text);
    border: 1px solid var(--brand);
    background: var(--brand-tint);
  }
  .state-select {
    flex: none;
    justify-self: start;
    min-width: 120px;
  }
  .muted.inline {
    margin: 0;
  }
  .state-preview {
    margin: 0;
    padding: 8px;
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    font-size: 13px;
    white-space: pre-wrap;
    word-break: break-all;
  }
  .state-buttons {
    display: flex;
    justify-content: flex-end;
  }
  .row.active {
    background: var(--brand-tint);
    box-shadow: inset 3px 0 0 var(--brand);
  }
  .id {
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    font-size: 13px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .name,
  .detail {
    color: var(--text-muted);
    font-size: 13px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .detail {
    margin-left: auto;
  }
  .muted,
  .hint {
    color: var(--text-muted);
    font-size: 13px;
    margin: 6px 0 0;
  }
  .muted.top {
    margin: 0 0 8px;
  }
</style>
