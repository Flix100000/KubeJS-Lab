<script lang="ts">
  // Recipes of one type the pack really has: real items instead of sample values, and a way to
  // start from one of them in the recipe form.
  import { itemIcon } from '../api';
  import { t } from '../i18n.svelte';
  import { loadRecipeIds, loadRegistry, type RecipeEntry } from './data';
  import { recipesHref } from './route.svelte';

  interface Props {
    /** The recipe type as KubeJS names it, e.g. `minecraft:smelting`. */
    type: string;
    canEdit: boolean;
    onedit: (id: string, mode: 'override' | 'copy') => void;
  }

  let { type, canEdit, onedit }: Props = $props();

  const SHOWN = 6;

  let recipes = $state<RecipeEntry[] | null>(null);
  let names = $state(new Map<string, string>());

  $effect(() => {
    loadRecipeIds()
      .then((list) => (recipes = list.filter((r) => r.serializer === type)))
      .catch(() => (recipes = []));
    loadRegistry('minecraft:item')
      .then((items) => (names = new Map(items.entries.filter((e) => e.name).map((e) => [e.id, e.name!]))))
      .catch(() => {});
  });

  /** Recipes with a result first: those make the clearest examples. */
  const shown = $derived([...(recipes ?? [])].sort((a, b) => Number(!a.output) - Number(!b.output)).slice(0, SHOWN));
  const nameOf = (id: string | null | undefined) => (id ? (names.get(id) ?? id) : '');
  const columns = (r: RecipeEntry) => (r.width && r.width > 0 ? r.width : Math.min((r.inputs ?? []).length, 9) || 1);
  const hide = (e: Event) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden');
</script>

{#if recipes}
  <h2>{t('wiki.packRecipes')}</h2>
  {#if recipes.length === 0}
    <p class="muted">{t('wiki.packRecipesNone')}</p>
  {:else}
    <p class="muted">{t('wiki.packRecipesHint')}</p>
    <ul class="recipes">
      {#each shown as r (r.id)}
        <li>
          <span class="inputs" style:grid-template-columns={`repeat(${columns(r)}, 26px)`}>
            {#each r.inputs ?? [] as item, s (s)}
              <span class="slot" title={item ? `${nameOf(item)} (${item})` : ''}>
                {#if item}<img src={itemIcon(item)} alt="" onerror={hide} />{/if}
              </span>
            {/each}
          </span>
          <span class="arrow">→</span>
          <span class="slot out" title={r.output ? `${nameOf(r.output)} (${r.output})` : ''}>
            {#if r.output}<img src={itemIcon(r.output)} alt="" onerror={hide} />{/if}
            {#if r.count && r.count > 1}<span class="count">{r.count}</span>{/if}
          </span>
          <span class="info">
            <span class="name">{r.output ? nameOf(r.output) : t('browser.special')}</span>
            <code class="id">{r.id}</code>
          </span>
          {#if canEdit}
            <button type="button" class="small" onclick={() => onedit(r.id, 'copy')} title={t('browser.copy')}>{t('wiki.copyAndChange')}</button>
          {/if}
        </li>
      {/each}
    </ul>
    <p><a href={recipesHref(type)}>{t('wiki.packRecipesAll', { count: String(recipes.length) })}</a></p>
  {/if}
{/if}

<style>
  .muted {
    color: var(--text-muted);
    font-size: 12px;
  }
  .recipes {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .recipes li {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 4px 6px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  .inputs {
    display: grid;
    gap: 2px;
  }
  .slot {
    position: relative;
    width: 26px;
    height: 26px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: var(--surface-2);
    border-radius: var(--radius);
  }
  .slot img {
    width: 22px;
    height: 22px;
    image-rendering: pixelated;
  }
  .slot.out {
    width: 32px;
    height: 32px;
  }
  .slot.out img {
    width: 28px;
    height: 28px;
  }
  .count {
    position: absolute;
    right: 1px;
    bottom: 0;
    font-size: 11px;
    font-weight: 600;
    text-shadow: 1px 1px 0 rgba(0, 0, 0, 0.6);
    color: #fff;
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
  .id {
    color: var(--text-muted);
    font-size: 11px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
