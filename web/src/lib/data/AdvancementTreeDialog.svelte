<script lang="ts">
  // The advancements the game has, as a tree by parent, to pick the parent of a new one from. The
  // icons and titles are the game's own (English on a dedicated server).
  import { onMount } from 'svelte';
  import EmptyState from '../ui/EmptyState.svelte';
  import Loading from '../ui/Loading.svelte';
  import Overlay from '../ui/Overlay.svelte';
  import { itemIcon } from '../icons';
  import { t } from '../i18n.svelte';
  import { loadAdvancements } from '../wiki/data';
  import { buildAdvancementTree, filterTree, type TreeEntry } from './advancementTree';

  interface Props {
    /** Resolves the choice (the advancement's id), or null when closed without one. */
    onpick: (id: string | null) => void;
    onerror: (error: unknown) => void;
  }

  let { onpick, onerror }: Props = $props();

  let roots = $state<TreeEntry[] | null>(null);
  let query = $state('');

  onMount(async () => {
    try {
      roots = buildAdvancementTree(await loadAdvancements());
    } catch (error) {
      onerror(error);
      onpick(null);
    }
  });

  const shown = $derived(roots ? filterTree(roots, query) : []);
  const count = (list: TreeEntry[]): number => list.reduce((sum, e) => sum + 1 + count(e.children), 0);
</script>

{#snippet branch(entry: TreeEntry, depth: number)}
  <li>
    <button type="button" class="node {entry.frame ?? 'task'}" style:padding-left={`${8 + depth * 18}px`} onclick={() => onpick(entry.id)} title={entry.id}>
      {#if entry.icon}<img src={itemIcon(entry.icon)} alt="" />{/if}
      <span class="title">{entry.title}</span>
      <code>{entry.id}</code>
    </button>
    {#if entry.children.length > 0}
      <ul>
        {#each entry.children as child (child.id)}{@render branch(child, depth + 1)}{/each}
      </ul>
    {/if}
  </li>
{/snippet}

<Overlay label={t('advtree.title')} onclose={() => onpick(null)} size="wide">
  <div class="head">
    <h2 class="pixel">{t('advtree.title')}</h2>
    <p>{t('advtree.hint')}</p>
  </div>
  {#if roots === null}
    <Loading />
  {:else if roots.length === 0}
    <EmptyState icon="minecraft:knowledge_book" title={t('advtree.empty')} />
  {:else}
    <input type="search" bind:value={query} placeholder={t('advtree.filter')} spellcheck="false" aria-label={t('advtree.filter')} />
    <p class="count">{t('advtree.count', { count: String(count(shown)) })}</p>
    <ul class="tree">
      {#each shown as root (root.id)}{@render branch(root, 0)}{/each}
    </ul>
  {/if}
</Overlay>

<style>
  .head h2 {
    margin: 0;
  }
  .head p,
  .count {
    margin: 2px 0 8px;
    color: var(--text-muted);
    font-size: 13px;
  }
  input {
    width: 100%;
    box-sizing: border-box;
  }
  .tree {
    max-height: 60vh;
    overflow: auto;
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .node {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 8px;
    text-align: left;
    background: none;
    border: none;
    border-bottom: 1px solid var(--line);
    border-radius: 0;
    padding: 4px 8px;
    cursor: pointer;
    color: var(--text);
  }
  .node:hover {
    background: var(--hover, rgba(150, 100, 220, 0.14));
  }
  .node img {
    width: 24px;
    height: 24px;
    image-rendering: pixelated;
  }
  .title {
    font-weight: 600;
  }
  .node.goal .title {
    color: var(--brand);
  }
  .node.challenge .title {
    color: #c26bd6;
  }
  code {
    color: var(--text-muted);
    font-size: 12px;
    margin-left: auto;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
