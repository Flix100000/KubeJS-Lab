<script lang="ts">
  import { itemIcon } from '../../api';
  import { t } from '../../i18n.svelte';
  import { loadRegistry, type RegistryContents } from '../data';
  import TaskButton from '../TaskButton.svelte';
  import { registryTask } from '../tasks';
  import Breadcrumb from '../Breadcrumb.svelte';
  import { prettyId } from '../names';

  interface Props {
    id: string;
  }

  let { id }: Props = $props();

  let contents = $state<RegistryContents | null>(null);
  let failed = $state(false);
  $effect(() => {
    loadRegistry(id)
      .then((c) => (contents = c))
      .catch(() => (failed = true));
  });

  let filter = $state('');
  // Big registries list thousands of entries; showing a slice keeps the page quick.
  const LIMIT = 500;
  const matches = $derived.by(() => {
    const q = filter.trim().toLowerCase();
    const entries = contents?.entries ?? [];
    return q ? entries.filter((e) => e.id.includes(q) || e.name?.toLowerCase().includes(q)) : entries;
  });
  const tags = $derived.by(() => {
    const q = filter.trim().toLowerCase();
    const all = contents?.tags ?? [];
    return q ? all.filter((tag) => tag.id.includes(q.replace(/^#/, ''))) : all;
  });

  let copied = $state<string | null>(null);
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      copied = text;
      setTimeout(() => (copied = copied === text ? null : copied), 1200);
    } catch {
      // Clipboard refused; the id is still on screen to select.
    }
  }
</script>

<div class="wiki-page">
  <Breadcrumb items={[{ label: t('wiki.registries') }]} />
  <h1>{prettyId(id)}</h1>
  <p class="subtitle"><code>{id}</code></p>
  {#if contents}
    <p class="subtitle">{t('wiki.registryCounts', { entries: String(contents.entries.length), tags: String(contents.tags.length) })}</p>
    <TaskButton task={registryTask(id)} />
    <input class="filter" type="search" bind:value={filter} placeholder={t('wiki.filterEntries')} aria-label={t('wiki.filterEntries')} />
    <p class="muted">{t('wiki.clickToCopy')}</p>

    <h2>{t('wiki.entries')} <span class="muted">{matches.length}</span></h2>
    <ul class="entries">
      {#each matches.slice(0, LIMIT) as entry (entry.id)}
        <li>
          <button class="entry" onclick={() => copy(`'${entry.id}'`)} title={entry.id}>
            {#if entry.icon}
              <img src={itemIcon(entry.icon)} alt="" loading="lazy" width="32" height="32" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')} />
            {:else}
              <span class="noicon"></span>
            {/if}
            <span class="text">
              <span class="id">{copied === `'${entry.id}'` ? t('wiki.copied') : entry.id}</span>
              {#if entry.name}<span class="muted">{entry.name}</span>{/if}
            </span>
          </button>
        </li>
      {/each}
    </ul>
    {#if matches.length > LIMIT}
      <p class="muted">{t('wiki.moreEntries', { count: String(matches.length - LIMIT) })}</p>
    {/if}

    {#if tags.length > 0}
      <h2>{t('wiki.tags')} <span class="muted">{tags.length}</span></h2>
      {#each tags.slice(0, LIMIT) as tag (tag.id)}
        <details>
          <summary>
            <button class="tag" onclick={(e) => (e.preventDefault(), copy(`'#${tag.id}'`))}>
              {copied === `'#${tag.id}'` ? t('wiki.copied') : `#${tag.id}`}
            </button>
            <span class="muted">{tag.values.length}</span>
          </summary>
          <p class="values">{tag.values.join(', ')}</p>
        </details>
      {/each}
    {/if}
  {:else if failed}
    <p class="muted">{t('wiki.notFound', { id })}</p>
  {/if}
</div>

<style>
  .muted {
    color: var(--text-muted);
    font-size: 13px;
  }
  .filter {
    box-sizing: border-box;
    width: min(420px, 100%);
    padding: 6px 8px;
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  .entries {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: 2px 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .entry {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 2px 4px;
    background: none;
    border-radius: var(--radius);
    text-align: left;
  }
  .entry:hover {
    background: var(--surface-2);
  }
  .entry img,
  .noicon {
    width: 32px;
    height: 32px;
    flex: none;
    image-rendering: auto;
  }
  .text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .id {
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    font-size: 13px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  details {
    border-bottom: 1px solid var(--line);
    padding: 2px 0;
  }
  summary {
    cursor: pointer;
  }
  .tag {
    background: none;
    padding: 0 4px;
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    color: var(--brand);
  }
  .values {
    margin: 4px 0 6px 18px;
    color: var(--text-muted);
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    font-size: 13px;
    word-break: break-word;
  }
</style>
