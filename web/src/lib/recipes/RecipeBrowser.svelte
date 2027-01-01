<script lang="ts">
  // Every recipe the game has loaded: search them like JEI, see what an item is made from and used
  // in, find recipes that clash over the same inputs, and remove recipes by writing
  // `event.remove(...)` into a server script.
  import { itemIcon } from '../api';
  import { locale, t } from '../i18n.svelte';
  import { parseQuery } from '../pickerSearch';
  import { pageFocus } from '../nav/pageFocus.svelte';
  import { loadRecipeIds, loadRegistry, type RecipeEntry } from '../wiki/data';

  interface Props {
    /** Whether the player may write server scripts, to offer removing. */
    canRemove: boolean;
    /** Writes removals; resolves when the code is in a script. */
    /** Adds the removals to a script; resolves false when the player went back (the selection stays). */
    onremove: (lines: string[]) => Promise<boolean>;
    /** Opens a loaded recipe in the recipe form: to override it (same id) or as a new copy. */
    onedit: (id: string, mode: 'override' | 'copy') => void;
    /** Opens the recipe form for a new recipe. */
    onnew: () => void;
    onerror: (error: unknown) => void;
    /** A recipe type to filter by first, e.g. from a wiki link. */
    type?: string;
  }

  let { canRemove, onremove, onedit, onnew, onerror, type = '' }: Props = $props();

  let recipes = $state<RecipeEntry[]>([]);
  let names = $state(new Map<string, string>());
  let tags = $state(new Map<string, Set<string>>());
  let loading = $state(true);

  $effect(() => {
    Promise.all([loadRecipeIds(), loadRegistry('minecraft:item').catch(() => null)])
      .then(([list, items]) => {
        recipes = list;
        if (items) {
          names = new Map(items.entries.filter((e) => e.name).map((e) => [e.id, e.name!]));
          tags = new Map(items.tags.map((tag) => [tag.id, new Set(tag.values)]));
        }
      })
      .catch(onerror)
      .finally(() => (loading = false));
  });

  // Opened from the search: start with its word, or follow its item (see nav/pageFocus).
  let query = $state(pageFocus.recipeQuery);
  let serializer = $state('');
  // Follows the link it was opened with, also when the link changes while the browser is open.
  $effect(() => {
    serializer = type;
  });
  /** An item to follow: what makes it, or what uses it. */
  let focus = $state<{ item: string; as: 'output' | 'input' } | null>(pageFocus.recipeItem ? { item: pageFocus.recipeItem, as: pageFocus.recipeAs } : null);
  pageFocus.recipeItem = null;
  pageFocus.recipeAs = 'output';
  pageFocus.recipeQuery = '';
  let view = $state<'all' | 'clashes'>('all');
  let selected = $state(new Set<string>());
  let shown = $state(150);

  const namespace = (id: string) => (id.includes(':') ? id.split(':')[0] : 'minecraft');
  const nameOf = (id: string | null | undefined) => (id ? (names.get(id) ?? id) : '');

  const serializers = $derived.by(() => {
    const counts = new Map<string, number>();
    for (const r of recipes) if (r.serializer) counts.set(r.serializer, (counts.get(r.serializer) ?? 0) + 1);
    return [...counts].sort(([a], [b]) => a.localeCompare(b));
  });

  /** `/pattern/` searches recipe ids with a regular expression, as KubeJS' remove filters can. */
  const regex = $derived.by(() => {
    const m = query.trim().match(/^\/(.+)\/([i]?)$/);
    if (!m) return null;
    try {
      return new RegExp(m[1], m[2]);
    } catch {
      return null;
    }
  });
  const regexBad = $derived(/^\/.+\/[a-z]*$/.test(query.trim()) && regex === null);
  const parsed = $derived(parseQuery(regex ? '' : query));

  function matches(r: RecipeEntry): boolean {
    if (serializer && r.serializer !== serializer) return false;
    if (regex && !regex.test(r.id)) return false;
    if (focus?.as === 'output' && r.output !== focus.item) return false;
    if (focus?.as === 'input' && !(r.uses ?? []).includes(focus.item)) return false;
    // @mod: the recipe's own namespace or its result's.
    if (parsed.mods.length && !parsed.mods.some((m) => namespace(r.id).startsWith(m) || (r.output && namespace(r.output).startsWith(m)))) return false;
    // #tag: the result is in the tag.
    for (const tagQuery of parsed.tags) {
      let found = false;
      for (const [tag, members] of tags) {
        if (tag.startsWith(tagQuery) && r.output && members.has(r.output)) {
          found = true;
          break;
        }
      }
      if (!found) return false;
    }
    if (parsed.words.length) {
      const text = `${r.id} ${r.output ?? ''} ${nameOf(r.output)} ${r.serializer ?? ''}`.toLowerCase();
      if (!parsed.words.every((w) => text.includes(w))) return false;
    }
    return true;
  }

  const filtered = $derived(recipes.filter(matches));

  /** Recipe types where the player picks the result, so the same inputs for many results are meant. */
  const CHOOSER_TYPES = new Set(['minecraft:stonecutting']);

  /** Recipes of one kind with the same inputs: with different results they fight over the craft. */
  const clashes = $derived.by(() => {
    const groups = new Map<string, RecipeEntry[]>();
    for (const r of filtered) {
      const inputs = (r.inputs ?? []).filter((x) => x !== null);
      if (!r.serializer || inputs.length === 0 || CHOOSER_TYPES.has(r.type ?? '')) continue;
      // Shaped recipes clash on the same layout; the others on the same set of inputs.
      const key = `${r.type}|${r.width ? `${r.width}:${(r.inputs ?? []).join(',')}` : [...inputs].sort().join(',')}`;
      groups.set(key, [...(groups.get(key) ?? []), r]);
    }
    return [...groups.values()].filter((g) => g.length > 1);
  });

  const visible = $derived(view === 'clashes' ? clashes.flat() : filtered);

  /** The current filter as a KubeJS recipe filter, if it can be written as one (no free words). */
  const filterCode = $derived.by(() => {
    if (parsed.words.length || parsed.tags.length || parsed.mods.length > 1) return null;
    const parts: string[] = [];
    if (regex) parts.push(`id: ${regex.toString()}`);
    if (focus) parts.push(`${focus.as}: '${focus.item}'`);
    if (serializer) parts.push(`type: '${serializer}'`);
    if (parsed.mods.length === 1) {
      // A mod filter must name a whole namespace, not the start of one.
      const mod = parsed.mods[0];
      if (!recipes.some((r) => namespace(r.id) === mod)) return null;
      parts.push(`mod: '${mod}'`);
    }
    return parts.length ? `event.remove({ ${parts.join(', ')} })` : null;
  });

  function toggle(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    selected = next;
  }
  function selectAllShown() {
    selected = new Set([...selected, ...visible.map((r) => r.id)]);
  }
  async function removeSelected() {
    if (await onremove([...selected].sort().map((id) => `event.remove({ id: '${id}' })`))) selected = new Set();
  }

  function follow(item: string | null | undefined, as: 'output' | 'input') {
    if (!item) return;
    focus = { item, as };
    view = 'all';
    shown = 150;
  }

  /** The grid a shaped recipe is drawn in, or the inputs in a row. */
  function slots(r: RecipeEntry): { width: number; items: (string | null)[] } {
    const items = r.inputs ?? [];
    return { width: r.width && r.width > 0 ? r.width : Math.min(items.length, 9) || 1, items };
  }
  const label = (id?: string) => (id ? id.replace(/^minecraft:/, '') : '');
  const count = (n: number) => n.toLocaleString(locale.lang === 'de' ? 'de-DE' : 'en-US');
</script>

<div class="browser">
  <div class="bar">
    <input class="search" class:bad={regexBad} title={t('browser.searchHint')} bind:value={query} oninput={() => (shown = 150)} placeholder={t('browser.search')} spellcheck="false" />
    <select bind:value={serializer} aria-label={t('browser.type')}>
      <option value="">{t('browser.allTypes')}</option>
      {#each serializers as [id, n] (id)}<option value={id}>{label(id)} ({n})</option>{/each}
    </select>
    <span class="switch">
      <button type="button" class:on={view === 'all'} onclick={() => (view = 'all')}>{t('browser.all')}</button>
      <button type="button" class:on={view === 'clashes'} onclick={() => (view = 'clashes')} title={t('browser.clashesHint')}>
        {t('browser.clashes')}{clashes.length ? ` (${clashes.length})` : ''}
      </button>
    </span>
  </div>

  {#if focus}
    <div class="focus">
      <img src={itemIcon(focus.item)} alt="" />
      <span>{focus.as === 'output' ? t('browser.madeBy', { item: nameOf(focus.item) }) : t('browser.usedIn', { item: nameOf(focus.item) })}</span>
      <code>{focus.item}</code>
      <button type="button" class="quiet small" onclick={() => follow(focus?.item, focus?.as === 'output' ? 'input' : 'output')}>
        {focus.as === 'output' ? t('browser.showUsedIn') : t('browser.showMadeBy')}
      </button>
      <button type="button" class="quiet small" onclick={() => (focus = null)} aria-label={t('browser.clearFocus')}>×</button>
    </div>
  {/if}

  <div class="actions">
    <span class="muted">
      {loading ? t('blocks.loading') : view === 'clashes' ? t('browser.clashCount', { groups: count(clashes.length) }) : t('browser.count', { shown: count(filtered.length), total: count(recipes.length) })}
    </span>
    <span class="grow"></span>
    {#if canRemove}
      <button type="button" class="small" onclick={onnew}>+ {t('browser.newRecipe')}</button>
      {#if filterCode}
        <button type="button" class="quiet small" onclick={() => onremove([filterCode!])} title={filterCode}>{t('browser.removeFilter')}</button>
      {/if}
      <button type="button" class="quiet small" onclick={selectAllShown} disabled={visible.length === 0}>{t('browser.selectShown')}</button>
      {#if selected.size}
        <button type="button" class="quiet small" onclick={() => (selected = new Set())}>{t('browser.clearSelection')}</button>
        <button type="button" class="small danger" onclick={removeSelected}>{t('browser.removeSelected', { count: String(selected.size) })}</button>
      {/if}
    {/if}
  </div>
  <p class="hint">{t('browser.hint')}</p>

  <ul class="list">
    {#each visible.slice(0, shown) as r, i (`${r.id}#${i}`)}
      {@const grid = slots(r)}
      <li class="lift" class:selected={selected.has(r.id)}>
        {#if canRemove}
          <input type="checkbox" checked={selected.has(r.id)} onchange={() => toggle(r.id)} aria-label={r.id} />
        {/if}
        <span class="inputs" style:grid-template-columns={`repeat(${grid.width}, 26px)`}>
          {#each grid.items as item, s (s)}
            <button
              type="button"
              class="slot"
              title={item ? `${nameOf(item)} (${item}) – ${t('browser.slotHint')}` : ''}
              disabled={!item}
              onclick={() => follow(item, 'output')}
              oncontextmenu={(e) => {
                e.preventDefault();
                follow(item, 'input');
              }}
            >
              {#if item}<img src={itemIcon(item)} alt="" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')} />{/if}
            </button>
          {/each}
        </span>
        <span class="arrow">→</span>
        <button
          type="button"
          class="slot out"
          title={r.output ? `${nameOf(r.output)} (${r.output}) – ${t('browser.slotHint')}` : ''}
          disabled={!r.output}
          onclick={() => follow(r.output, 'output')}
          oncontextmenu={(e) => {
            e.preventDefault();
            follow(r.output, 'input');
          }}
        >
          {#if r.output}<img src={itemIcon(r.output)} alt="" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')} />{/if}
          {#if r.count && r.count > 1}<span class="count">{r.count}</span>{/if}
        </button>
        <span class="info">
          <span class="name">{r.output ? nameOf(r.output) : t('browser.special')}</span>
          <code class="id">{r.id}</code>
        </span>
        <span class="type">{label(r.serializer)}</span>
        {#if canRemove}
          <span class="row-actions">
            <button type="button" class="quiet small" onclick={() => onedit(r.id, 'override')} title={t('browser.override')} aria-label={t('browser.override')}>✎</button>
            <button type="button" class="quiet small" onclick={() => onedit(r.id, 'copy')} title={t('browser.copy')} aria-label={t('browser.copy')}>⧉</button>
          </span>
        {/if}
      </li>
    {/each}
  </ul>
  {#if visible.length > shown}
    <button type="button" class="quiet more" onclick={() => (shown += 300)}>{t('browser.more', { count: count(visible.length - shown) })}</button>
  {/if}
</div>

<style>
  .search.bad {
    border-color: var(--error);
  }
  .row-actions {
    display: flex;
    gap: 2px;
    flex: none;
  }
  .browser {
    display: flex;
    flex-direction: column;
    gap: 8px;
    height: 100%;
    min-height: 0;
    padding: 12px 16px;
    box-sizing: border-box;
  }
  .bar,
  .actions,
  .focus {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .search {
    flex: 1;
    min-width: 220px;
    font-family: var(--font-mono);
  }
  select {
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 5px 8px;
  }
  .search {
    font-family: var(--font-mono);
  }
  .switch {
    display: flex;
    gap: 2px;
  }
  .switch button {
    background: none;
    color: var(--text-muted);
    border: 1px solid var(--line);
  }
  .switch button.on {
    color: var(--text);
    border-color: var(--brand);
  }
  .focus {
    padding: 6px 8px;
    background: var(--bar);
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  .focus img {
    width: 20px;
    height: 20px;
    image-rendering: pixelated;
  }
  .grow {
    flex: 1;
  }
  .muted,
  .hint {
    color: var(--text-muted);
    font-size: 13px;
  }
  .hint {
    margin: 0;
  }
  .small {
    padding: 3px 10px;
  }
  .danger {
    background: var(--danger);
  }
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
    overflow: auto;
    min-height: 0;
    flex: 1;
    border-top: 1px solid var(--line);
  }
  .list li {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 4px;
    border-bottom: 1px solid var(--line);
  }
  .list li.selected {
    background: var(--brand-tint);
  }
  .inputs {
    display: grid;
    gap: 2px;
    /* Room for a 3×3 grid, so arrows and results line up from row to row. */
    min-width: 82px;
    justify-content: end;
  }
  .slot {
    position: relative;
    width: 28px;
    height: 28px;
    padding: 0;
    display: grid;
    place-items: center;
    background: var(--slot);
    border-radius: 0;
    box-shadow:
      inset 2px 2px 0 var(--slot-dark),
      inset -2px -2px 0 var(--slot-light);
  }
  .slot:hover:not(:disabled) {
    background: var(--slot-hover);
  }
  .slot:disabled {
    opacity: 1;
    cursor: default;
  }
  .slot img {
    width: 20px;
    height: 20px;
    image-rendering: pixelated;
    transition: transform var(--dur-fast) var(--ease);
  }
  .slot.out {
    width: 36px;
    height: 36px;
  }
  .slot:hover:not(:disabled) img {
    transform: translateY(-2px);
  }
  .slot.out img {
    width: 26px;
    height: 26px;
  }
  .count {
    position: absolute;
    right: 2px;
    bottom: -1px;
    font: 600 13px var(--font-pixel);
    color: #fff;
    text-shadow: 1px 1px 0 #3f3f3f;
  }
  .arrow {
    color: var(--text-muted);
  }
  .info {
    display: flex;
    flex-direction: column;
    min-width: 0;
    flex: 1;
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .id {
    color: var(--text-muted);
    font-size: 12px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .type {
    color: var(--text-muted);
    font-size: 12px;
    white-space: nowrap;
  }
  .more {
    align-self: center;
  }
  /* A phone: the name goes under the pictures, the type is left to the filter above. */
  @media (max-width: 640px) {
    .list li {
      flex-wrap: wrap;
    }
    .inputs {
      min-width: 0;
    }
    .info {
      order: 1;
      flex: 1 0 100%;
    }
    .type {
      display: none;
    }
    .row-actions {
      margin-left: auto;
    }
  }
</style>
