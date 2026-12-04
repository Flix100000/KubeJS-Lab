<script lang="ts">
  // One item, block or entity: what it is, which recipes make and use it, which tags it is in, and
  // the ways to change it. Opened from the game (the inspector key looks at what the player holds
  // or points at) or from a link; everything here is an entry point into the tools that exist.
  import { onMount } from 'svelte';
  import EmptyState from '../ui/EmptyState.svelte';
  import Icon from '../ui/Icon.svelte';
  import Loading from '../ui/Loading.svelte';
  import PageHeader from '../ui/PageHeader.svelte';
  import { blockIcon, entityIcon, itemIcon, spawnEggIcon } from '../icons';
  import { t } from '../i18n.svelte';
  import { loadLootSources, loadMeta, loadRecipeIds, loadRegistry, type RecipeEntry } from '../wiki/data';
  import { buildTree, findLoop, indexByOutput, pathKey, rawTotals, type TreeNode } from './recipeTree';

  interface Props {
    /** The registry id, e.g. `minecraft:stone`; a block state or a count prefix is ignored. */
    id: string;
    canEdit: boolean;
    onrecipes: (id: string, as: 'output' | 'input') => void;
    ontag: (tag: string) => void;
    /** Opens the form that changes this item or block. */
    onchange: (kind: 'item' | 'block', id: string) => void;
    onobjects: (id: string) => void;
    /** Opens a loot table in the loot form. */
    onloot: (table: string) => void;
    onwiki: (registry: string) => void;
    onerror: (error: unknown) => void;
  }

  let { id: rawId, canEdit, onrecipes, ontag, onchange, onobjects, onloot, onwiki, onerror }: Props = $props();

  const id = $derived(rawId.replace(/\[.*$/, '').replace(/^\d+x\s+/, '').replace(/^#/, ''));

  interface Info {
    isItem: boolean;
    isBlock: boolean;
    isEntity: boolean;
    name: string;
    modName: string;
    itemTags: string[];
    blockTags: string[];
    madeBy: RecipeEntry[];
    usedIn: RecipeEntry[];
  }

  let info = $state<Info | null>(null);
  let missing = $state(false);
  /** Every recipe by what it makes, and the readable item names: for the tree. */
  let byOutput = $state<Map<string, RecipeEntry[]> | null>(null);
  let names = $state<Map<string, string>>(new Map());
  let showTree = $state(false);
  /** Which recipe the player chose for an item of the tree, by the path to it. */
  let choice = $state<Map<string, string>>(new Map());
  const tree = $derived(showTree && byOutput ? buildTree(id, 1, byOutput, choice) : null);
  const totals = $derived(tree ? rawTotals(tree) : []);
  const loop = $derived(tree ? findLoop(tree) : null);
  const nameOf = (item: string) => names.get(item) ?? item;
  const typeName = (r: RecipeEntry) => (r.serializer ?? r.type ?? '').replace(/^minecraft:/, '');
  /** The loot tables that can give it, read after the page shows (it takes the server a moment). */
  let drops = $state<{ table: string; via: string }[] | null>(null);
  let dropsFailed = $state(false);

  /** Where a table is used, from its path: blocks/…, entities/…, chests/… */
  function tableKind(table: string): 'block' | 'entity' | 'chest' | 'other' {
    const path = table.includes(':') ? table.slice(table.indexOf(':') + 1) : table;
    if (path.startsWith('blocks/')) return 'block';
    if (path.startsWith('entities/')) return 'entity';
    if (path.startsWith('chests/')) return 'chest';
    return 'other';
  }
  const KIND_ORDER = { block: 0, entity: 1, chest: 2, other: 3 } as const;

  async function load(target: string) {
    info = null;
    missing = false;
    try {
      const [items, blocks, entities, recipes, meta] = await Promise.all([
        loadRegistry('minecraft:item'),
        loadRegistry('minecraft:block'),
        loadRegistry('minecraft:entity_type'),
        loadRecipeIds().catch(() => [] as RecipeEntry[]),
        loadMeta().catch(() => null),
      ]);
      const item = items.entries.find((e) => e.id === target);
      const block = blocks.entries.find((e) => e.id === target);
      const entity = entities.entries.find((e) => e.id === target);
      if (!item && !block && !entity) {
        missing = true;
        return;
      }
      const namespace = target.includes(':') ? target.split(':')[0] : 'minecraft';
      byOutput = indexByOutput(recipes);
      names = new Map(items.entries.map((e) => [e.id, e.name ?? e.id]));
      info = {
        isItem: !!item,
        isBlock: !!block,
        isEntity: !!entity,
        name: (item ?? block ?? entity)?.name ?? target,
        modName: meta?.mods.find((m) => m.id === namespace)?.name ?? namespace,
        itemTags: items.tags.filter((tag) => tag.values.includes(target)).map((tag) => tag.id),
        blockTags: blocks.tags.filter((tag) => tag.values.includes(target)).map((tag) => tag.id),
        madeBy: recipes.filter((r) => r.output === target),
        usedIn: recipes.filter((r) => (r.uses ?? []).includes(target)),
      };
    } catch (error) {
      onerror(error);
      missing = true;
    }
  }

  // Mounted fresh for each id (the caller keys it), so it loads once.
  onMount(() => {
    void load(id);
    loadLootSources(id)
      .then((list) => (drops = [...list].sort((a, b) => KIND_ORDER[tableKind(a.table)] - KIND_ORDER[tableKind(b.table)] || a.table.localeCompare(b.table))))
      .catch(() => (dropsFailed = true));
  });

  const icons = $derived(info?.isEntity && !info.isItem && !info.isBlock ? [entityIcon(id), spawnEggIcon(id)] : info?.isBlock && !info.isItem ? [blockIcon(id), itemIcon(id)] : [itemIcon(id)]);
  const sample = (list: RecipeEntry[]) => list.slice(0, 6);
</script>

<div class="scroll">
<div class="page">
  {#if missing}
    <PageHeader icon="minecraft:barrier" title={t('inspect.title')} text={id} />
    <EmptyState icon="minecraft:barrier" title={t('inspect.missing', { id })} />
  {:else if !info}
    <Loading />
  {:else}
    <header class="head">
      <Icon srcs={icons} kind="item" size={64} />
      <div class="words">
        <h1 class="pixel">{info.name}</h1>
        <p><code>{id}</code> · {info.modName}</p>
        <p class="kinds">
          {#if info.isItem}<span class="chip">{t('inspect.item')}</span>{/if}
          {#if info.isBlock}<span class="chip">{t('inspect.block')}</span>{/if}
          {#if info.isEntity}<span class="chip">{t('inspect.entity')}</span>{/if}
        </p>
      </div>
    </header>

    {#if info.isItem || info.isBlock}
      <h2>{t('inspect.recipes')}</h2>
      <div class="cards">
        <section class="card">
          <h3>{t('inspect.madeBy', { count: String(info.madeBy.length) })}</h3>
          {#each sample(info.madeBy) as r (r.id)}<div class="row"><code>{r.id}</code><span class="muted">{r.type ?? ''}</span></div>{/each}
          {#if info.madeBy.length > 6}<p class="muted">{t('inspect.more', { count: String(info.madeBy.length - 6) })}</p>{/if}
          <button type="button" class="secondary" disabled={info.madeBy.length === 0} onclick={() => onrecipes(id, 'output')}>{t('inspect.showRecipes')}</button>
        </section>
        <section class="card">
          <h3>{t('inspect.usedIn', { count: String(info.usedIn.length) })}</h3>
          {#each sample(info.usedIn) as r (r.id)}<div class="row"><code>{r.id}</code><span class="muted">{r.type ?? ''}</span></div>{/each}
          {#if info.usedIn.length > 6}<p class="muted">{t('inspect.more', { count: String(info.usedIn.length - 6) })}</p>{/if}
          <button type="button" class="secondary" disabled={info.usedIn.length === 0} onclick={() => onrecipes(id, 'input')}>{t('inspect.showRecipes')}</button>
        </section>
      </div>
    {/if}

    {#if info.isItem && info.madeBy.length > 0}
      <h2>{t('inspect.tree')}</h2>
      {#if !showTree}
        <p><button type="button" class="secondary" onclick={() => (showTree = true)}>{t('inspect.treeShow')}</button></p>
      {:else if tree}
        {#if loop}<p class="warn">{t('inspect.loop', { chain: loop.map(nameOf).join(' → ') })}</p>{/if}
        <ul class="tree">{@render branch(tree, [])}</ul>
        <p class="muted">{t('inspect.raw')}</p>
        <p class="chips">
          {#each totals as [item, count] (item)}<span class="chip"><img src={itemIcon(item)} alt="" /> {count}× {nameOf(item)}</span>{/each}
        </p>
      {/if}
    {/if}

    {#if info.isItem}
      <h2>{t('inspect.drops')}</h2>
      {#if dropsFailed}
        <p class="muted">{t('inspect.dropsFailed')}</p>
      {:else if drops === null}
        <Loading />
      {:else if drops.length === 0}
        <p class="muted">{t('inspect.dropsNone')}</p>
      {:else}
        <div class="card">
          {#each drops.slice(0, 40) as source (source.table)}
            <div class="row">
              <span class="grow"><span class="chip small">{t(`inspect.kind.${tableKind(source.table)}` as 'inspect.kind.block')}</span> <code>{source.table}</code>{source.via !== 'item' ? ` · ${source.via}` : ''}</span>
              <button type="button" class="quiet small" disabled={!canEdit} onclick={() => onloot(source.table)}>{t('inspect.openTable')}</button>
            </div>
          {/each}
          {#if drops.length > 40}<p class="muted">{t('inspect.more', { count: String(drops.length - 40) })}</p>{/if}
        </div>
      {/if}
    {/if}

    {#if info.itemTags.length > 0 || info.blockTags.length > 0}
      <h2>{t('inspect.tags')}</h2>
      <p class="chips">
        {#each info.itemTags as tag (tag)}<button type="button" class="chip action" onclick={() => ontag(tag)}>#{tag}</button>{/each}
        {#each info.blockTags as tag (`b:${tag}`)}<span class="chip">#{tag} · {t('inspect.block')}</span>{/each}
      </p>
    {/if}

    <h2>{t('inspect.actions')}</h2>
    <p class="actions">
      {#if info.isItem}<button type="button" onclick={() => onchange('item', id)} disabled={!canEdit}>{t('inspect.changeItem')}</button>{/if}
      {#if info.isBlock}<button type="button" onclick={() => onchange('block', id)} disabled={!canEdit}>{t('inspect.changeBlock')}</button>{/if}
      {#if info.isItem || info.isBlock}<button type="button" class="secondary" onclick={() => onobjects(id)}>{t('inspect.rename')}</button>{/if}
      <button type="button" class="secondary" onclick={() => onwiki(info!.isItem ? 'minecraft:item' : info!.isBlock ? 'minecraft:block' : 'minecraft:entity_type')}>{t('inspect.wiki')}</button>
    </p>
  {/if}
</div>
</div>

{#snippet branch(node: TreeNode, path: string[])}
  <li>
    <span class="amount">{node.amount}×</span>
    <img src={itemIcon(node.item)} alt="" />
    <button type="button" class="link" onclick={() => (location.hash = `#/inspect/${encodeURIComponent(node.item)}`)}>{nameOf(node.item)}</button>
    {#if node.loop}
      <span class="chip warnchip">{t('inspect.loopMark')}</span>
    {:else if node.alternatives.length > 1 || (!node.recipe && node.alternatives.length > 0)}
      <!-- A raw material that also has recipes (they only go around) can still be switched to one. -->
      <select
        aria-label={t('inspect.chooseRecipe')}
        value={node.recipe?.id ?? ''}
        onchange={(e) => (choice = new Map(choice).set(pathKey([...path, node.item]), e.currentTarget.value))}
      >
        {#if !node.recipe}<option value="">{t('inspect.rawMark')}</option>{/if}
        {#each node.alternatives as r (r.id)}<option value={r.id}>{typeName(r)}: {r.id}</option>{/each}
      </select>
      {#if node.cut}<span class="muted">…</span>{/if}
    {:else if node.recipe}
      <span class="muted">{typeName(node.recipe)}</span>
      {#if node.cut}<span class="muted">…</span>{/if}
    {:else}
      <span class="chip">{t('inspect.rawMark')}</span>
    {/if}
    {#if node.children.length > 0}
      <ul>
        {#each node.children as child, i (`${child.item}-${i}`)}{@render branch(child, [...path, node.item])}{/each}
      </ul>
    {/if}
  </li>
{/snippet}

<style>
  .tree,
  .tree ul {
    list-style: none;
    margin: 0;
    padding-left: 18px;
  }
  .tree {
    padding-left: 0;
  }
  .tree li {
    padding: 2px 0;
    border-left: 1px solid var(--line);
    padding-left: 10px;
    margin-left: 2px;
  }
  .tree img,
  .chip img {
    width: 18px;
    height: 18px;
    vertical-align: middle;
    image-rendering: pixelated;
  }
  .amount {
    font-family: var(--font-mono, ui-monospace, Consolas, monospace);
    color: var(--text-muted);
    margin-right: 4px;
  }
  .link {
    background: none;
    border: none;
    padding: 0;
    color: var(--text);
    font-weight: 600;
    cursor: pointer;
  }
  .link:hover {
    text-decoration: underline;
  }
  .tree select {
    max-width: 320px;
    font-size: 12px;
  }
  .warn {
    color: var(--warn, #e5a032);
  }
  .warnchip {
    border-color: var(--warn, #e5a032);
  }
  /* The page scrolls inside its area, so the status bar below stays at the bottom. */
  .scroll {
    height: 100%;
    overflow-y: auto;
  }
  .page {
    max-width: 920px;
    margin: 0 auto;
    padding: 24px 20px 40px;
  }
  .head {
    display: flex;
    gap: 18px;
    align-items: center;
    margin-bottom: 8px;
  }
  .words h1 {
    margin: 0;
    font-size: 26px;
  }
  .words p {
    margin: 4px 0 0;
    color: var(--text-muted);
  }
  h2 {
    margin: 26px 0 8px;
    font: 500 12px/1.4 var(--font-mono);
    text-transform: uppercase;
    letter-spacing: 0.12em;
    color: var(--text-faint);
  }
  h3 {
    margin: 0 0 8px;
    font-size: 15px;
  }
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
    gap: 12px;
  }
  .card {
    background: var(--panel, var(--bar));
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 14px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .card button {
    margin-top: 8px;
    align-self: flex-start;
  }
  .row {
    display: flex;
    gap: 10px;
    justify-content: space-between;
    font-size: 13px;
  }
  .row code {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .muted {
    color: var(--text-muted);
    font-size: 13px;
  }
  .grow {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .chip.small {
    font-size: 11px;
    padding: 0 7px;
  }
  .row {
    align-items: center;
  }
  .chips,
  .kinds {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .chip {
    padding: 2px 9px;
    border: 1px solid var(--line);
    border-radius: 999px;
    font-size: 13px;
    background: var(--bar);
    color: var(--text);
  }
  .chip.action {
    cursor: pointer;
  }
  .chip.action:hover {
    border-color: var(--brand);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
</style>
