<script lang="ts">
  import { t } from '../../i18n.svelte';
  import { loadRecipeIds, type RecipeEntry, type RecipeType } from '../data';
  import Breadcrumb from '../Breadcrumb.svelte';
  import { modParts, type PackData } from '../modParts';
  import { recipesHref, wikiHref } from '../route.svelte';

  interface Props extends PackData {
    id: string;
    /** Teaches KubeJS a recipe type it has no fields for; absent when the player may not write data. */
    onteach?: (type: string) => void;
  }

  let { id, meta, groups, namespaces, classIndex, builders, onteach }: Props = $props();

  const allTypes = $derived(namespaces.flatMap((ns) => ns.types));
  const nameOf = (modId: string) => meta?.mods.find((m) => m.id === modId)?.name ?? modId;
  const mod = $derived(meta?.mods.find((m) => m.id === id));
  const parts = $derived(modParts(id, { meta, groups, namespaces, classIndex, builders }));
  const empty = $derived(
    !parts.groups.length && !parts.bindings.length && !parts.ownRecipes.length && !parts.addedRecipes.length && !parts.builderTypes.length && !parts.plugins.length,
  );
  let packRecipes = $state<RecipeEntry[]>([]);
  $effect(() => {
    loadRecipeIds().then((list) => (packRecipes = list)).catch(() => {});
  });
  const namespaceOf = (id: string) => (id.includes(':') ? id.split(':')[0] : 'minecraft');
  /** Recipes in the pack whose type belongs to this mod. */
  const modRecipes = $derived(packRecipes.filter((r) => r.serializer && namespaceOf(r.serializer) === id));
  /** This mod's recipe types the pack uses but KubeJS has no fields for: still editable as JSON. */
  const withoutSchema = $derived.by(() => {
    const known = new Set(allTypes.map((tp) => tp.id));
    const counts = new Map<string, number>();
    for (const r of modRecipes) if (!known.has(r.serializer!)) counts.set(r.serializer!, (counts.get(r.serializer!) ?? 0) + 1);
    return [...counts].sort(([a], [b]) => a.localeCompare(b));
  });
  const tiles = $derived(
    [
      { n: parts.groups.reduce((sum, g) => sum + g.events.length, 0), label: t('wiki.tile.events') },
      { n: parts.ownRecipes.length + parts.addedRecipes.length, label: t('wiki.tile.recipeTypes') },
      { n: parts.builderTypes.length, label: t('wiki.tile.objectTypes') },
      { n: parts.bindings.length, label: t('wiki.tile.bindings') },
      { n: modRecipes.length, label: t('wiki.tile.packRecipes') },
    ].filter((tile) => tile.n > 0),
  );

  /** Recipe types grouped by the mod whose namespace they are in. */
  const byNamespace = (types: RecipeType[]) => {
    const map = new Map<string, RecipeType[]>();
    for (const tp of types) map.set(tp.id.split(':')[0], [...(map.get(tp.id.split(':')[0]) ?? []), tp]);
    return [...map.entries()];
  };
</script>

<div class="wiki-page">
  {#if mod}
    <Breadcrumb items={[{ label: t('wiki.nav.mods'), href: wikiHref('mods') }]} />
    <h1>{mod.name} {#if parts.plugins.length && mod.id !== 'kubejs'}<span class="badge">{t('wiki.kubejsAddon')}</span>{/if}</h1>
    <p class="subtitle">{mod.id} · {mod.version}</p>
    {#if mod.description}<p class="lead">{mod.description}</p>{/if}

    {#if tiles.length}
      <div class="tiles">
        {#each tiles as tile (tile.label)}
          <div class="tile"><span class="n">{tile.n}</span><span>{tile.label}</span></div>
        {/each}
      </div>
    {/if}

    {#if withoutSchema.length}
      <div class="note">
        <p>{t('wiki.noSchema', { count: String(withoutSchema.length) })}</p>
        <ul class="columns">
          {#each withoutSchema as [type, n] (type)}
            <li>
              <a href={recipesHref(type)}>{type}</a> <span class="muted">{n}</span>
              {#if onteach}<button type="button" class="quiet small" onclick={() => onteach(type)} title={t('teach.hint')}>{t('teach.button')}</button>{/if}
            </li>
          {/each}
        </ul>
      </div>
    {/if}

    {#if parts.helpedBy.length}
      <p class="note">
        {t('wiki.helpedBy')}
        {#each parts.helpedBy as helper, i (helper)}{i ? ', ' : ''}<a href={wikiHref('addon', helper)}>{nameOf(helper)}</a>{/each}
      </p>
    {/if}

    {#if parts.groups.length > 0}
      <h2>{t('wiki.events')}</h2>
      <ul>
        {#each parts.groups as group (group.name)}
          <li><a href={wikiHref('group', group.name)}>{group.name}</a> <span class="muted">{group.events.length}</span></li>
        {/each}
      </ul>
    {/if}

    {#if parts.bindings.length > 0}
      <h2>{t('wiki.bindings')}</h2>
      <p class="muted">{t('wiki.bindingsHint')}</p>
      <ul class="columns">
        {#each parts.bindings as binding (binding.name)}
          <li><a href={wikiHref('binding', binding.name)}>{binding.name}</a> <span class="muted">{binding.scriptTypes.join(', ')}</span></li>
        {/each}
      </ul>
    {/if}

    {#if parts.ownRecipes.length > 0}
      <h2>{t('wiki.recipeTypes')}</h2>
      <ul class="columns">
        {#each parts.ownRecipes as type (type.id)}
          <li><a href={wikiHref('recipe', type.id)}>{type.id}</a></li>
        {/each}
      </ul>
    {/if}

    {#if parts.addedRecipes.length > 0}
      <h2>{t('wiki.addedRecipes')}</h2>
      <p class="muted">{t('wiki.addedRecipesHint')}</p>
      {#each byNamespace(parts.addedRecipes) as [ns, types] (ns)}
        <h3><a href={wikiHref('addon', ns)}>{nameOf(ns)}</a></h3>
        <ul class="columns">
          {#each types as type (type.id)}
            <li><a href={wikiHref('recipe', type.id)}>{type.id}</a></li>
          {/each}
        </ul>
      {/each}
    {/if}

    {#if parts.builderTypes.length > 0}
      <h2>{t('wiki.builderTypes')}</h2>
      <p class="muted">{t('wiki.builderTypesHint')}</p>
      <ul class="columns">
        {#each parts.builderTypes as type (`${type.registry} ${type.type}`)}
          <li><code>{type.type}</code> <span class="muted">{type.registry.replace(/^minecraft:/, '')}</span></li>
        {/each}
      </ul>
    {/if}

    {#if parts.plugins.length > 0}
      <h2>{t('wiki.plugins')}</h2>
      <ul>
        {#each parts.plugins as plugin (plugin.className)}
          <li><code>{plugin.className}</code></li>
        {/each}
      </ul>
    {/if}

    {#if empty && !withoutSchema.length}
      <p class="muted">{t('wiki.addonEmpty')}</p>
    {/if}
  {:else}
    <p class="muted">{t('wiki.notFound', { id })}</p>
  {/if}
</div>

<style>
  .muted {
    color: var(--text-muted);
    font-size: 13px;
  }
  ul {
    margin: 0;
    padding-left: 18px;
  }
  .columns {
    columns: 3 220px;
  }
  .badge {
    display: inline-block;
    margin: 0 6px;
    padding: 0 6px;
    border-radius: var(--radius);
    font-size: 12px;
    font-weight: 500;
    color: var(--brand);
    border: 1px solid var(--brand);
    vertical-align: middle;
  }
  .note {
    padding: 6px 10px;
    border-left: 3px solid var(--brand);
    background: var(--bar);
  }
  .lead {
    font-size: 14px;
    margin: 6px 0 12px;
  }
  .tiles {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 12px 0;
  }
  .tile {
    display: flex;
    flex-direction: column;
    min-width: 110px;
    padding: 8px 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--bar);
    font-size: 13px;
  }
  .tile .n {
    font-size: 20px;
    font-weight: 600;
    color: var(--brand);
  }
  .note p {
    margin: 0 0 6px;
  }
  h3 {
    font-size: 14px;
    margin: 8px 0 4px;
  }
</style>
