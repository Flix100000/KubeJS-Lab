<script lang="ts">
  import Loading from '../ui/Loading.svelte';
  // Every tag the game has loaded, per registry: its members with icons, and changes to them shown
  // against the loaded state (added green, removed struck through) before they are written into a
  // server script as `ServerEvents.tags(...)`.
  import { itemIcon } from '../api';
  import { locale, t } from '../i18n.svelte';
  import { helpFor } from '../help.svelte';
  import HelpText from '../help/HelpText.svelte';
  import HelpToggle from '../help/HelpToggle.svelte';
  import type { Pick, PickKind } from '../Picker.svelte';
  import IdInput from '../recipes/IdInput.svelte';
  import { loadRegistries, loadRegistry, type RegistryContents, type RegistryInfo } from '../wiki/data';
  import { pageFocus } from '../nav/pageFocus.svelte';

  interface Props {
    canWrite: boolean;
    /** Writes the changes of one registry; `lines` are the calls inside the tags event. */
    onwrite: (registry: string, lines: string[]) => void;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
    onerror: (error: unknown) => void;
  }

  let { canWrite, onwrite, pick, onerror }: Props = $props();

  let registries = $state<RegistryInfo[]>([]);
  let registry = $state('minecraft:item');
  let contents = $state<RegistryContents | null>(null);
  // Opened from the search: start with its word, or with its tag selected (see nav/pageFocus).
  let query = $state(pageFocus.tag ?? pageFocus.tagQuery);
  let selected = $state<string | null>(null);
  let wantTag = pageFocus.tag;
  pageFocus.tag = null;
  pageFocus.tagQuery = '';
  let newMember = $state('');
  let newTag = $state('');
  /** Changes per tag, not written yet: what comes in and what goes out. */
  let changes = $state<Record<string, { add: string[]; remove: string[] }>>({});

  $effect(() => {
    loadRegistries()
      .then((list) => (registries = list.filter((r) => r.tags > 0).sort((a, b) => a.name.localeCompare(b.name))))
      .catch(onerror);
  });
  $effect(() => {
    const name = registry;
    contents = null;
    selected = null;
    loadRegistry(name)
      .then((c) => {
        if (registry !== name) return;
        contents = c;
        if (wantTag && c.tags.some((tag) => tag.id === wantTag)) selected = wantTag;
        wantTag = null;
      })
      .catch(onerror);
  });

  const names = $derived(new Map((contents?.entries ?? []).filter((e) => e.name).map((e) => [e.id, e.name!])));
  /** Tags of the registry plus new ones that only have changes so far. */
  const tagIds = $derived([...new Set([...(contents?.tags ?? []).map((t) => t.id), ...Object.keys(changes)])].sort());
  const shownTags = $derived.by(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return tagIds.filter((id) => words.every((w) => id.includes(w))).slice(0, 400);
  });
  const loaded = $derived(new Map((contents?.tags ?? []).map((tag) => [tag.id, tag.values])));
  const members = $derived(selected ? (loaded.get(selected) ?? []) : []);
  const change = $derived(selected ? (changes[selected] ?? { add: [], remove: [] }) : { add: [], remove: [] });

  /** Event name of the registry: `item` for minecraft:item, full id for the others. */
  const eventName = $derived(registry.startsWith('minecraft:') ? registry.slice(10) : registry);
  const pickKind = $derived<PickKind>(
    registry === 'minecraft:item' ? 'item' : registry === 'minecraft:block' ? 'block' : registry === 'minecraft:fluid' ? 'fluid' : registry === 'minecraft:entity_type' ? 'entity' : 'other',
  );
  const iconFor = (id: string) => (registry === 'minecraft:item' || registry === 'minecraft:block' ? itemIcon(id) : null);

  function edit(tag: string, fn: (c: { add: string[]; remove: string[] }) => void) {
    const c = changes[tag] ?? { add: [], remove: [] };
    fn(c);
    if (c.add.length || c.remove.length) changes[tag] = c;
    else delete changes[tag];
  }
  function toggleRemove(member: string) {
    if (!selected) return;
    edit(selected, (c) => {
      c.remove = c.remove.includes(member) ? c.remove.filter((m) => m !== member) : [...c.remove, member];
    });
  }
  function addMember() {
    const id = newMember.trim();
    if (!selected || !id) return;
    edit(selected, (c) => {
      if (c.remove.includes(id)) c.remove = c.remove.filter((m) => m !== id);
      else if (!members.includes(id) && !c.add.includes(id)) c.add = [...c.add, id];
    });
    newMember = '';
  }
  function createTag() {
    const id = newTag.trim().replace(/^#/, '');
    if (!id) return;
    if (!id.includes(':')) return;
    selected = id;
    newTag = '';
  }

  const list = (ids: string[]) => (ids.length === 1 ? `'${ids[0]}'` : `[${ids.map((i) => `'${i}'`).join(', ')}]`);
  /** The calls for all changes of this registry. */
  const lines = $derived(
    Object.entries(changes).flatMap(([tag, c]) => [
      ...(c.add.length ? [`event.add('${tag}', ${list(c.add)})`] : []),
      ...(c.remove.length ? [`event.remove('${tag}', ${list(c.remove)})`] : []),
    ]),
  );
  const changeCount = $derived(Object.keys(changes).length);
  function write() {
    onwrite(eventName, lines);
    changes = {};
  }
  const count = (n: number) => n.toLocaleString(locale.lang === 'de' ? 'de-DE' : 'en-US');
</script>

<div class="tags">
  <div class="bar">
    <select bind:value={registry} aria-label={t('tags.registry')} onchange={() => (changes = {})}>
      {#each registries as r (r.name)}<option value={r.name}>{r.name.replace(/^minecraft:/, '')} ({count(r.tags)})</option>{/each}
      {#if !registries.some((r) => r.name === registry)}<option value={registry}>{registry}</option>{/if}
    </select>
    <input class="search" bind:value={query} placeholder={t('tags.search')} spellcheck="false" />
    {#if canWrite}
      <input class="new" bind:value={newTag} placeholder={t('tags.newTag')} spellcheck="false" onkeydown={(e) => e.key === 'Enter' && createTag()} />
      <button type="button" class="quiet small" onclick={createTag} disabled={!newTag.includes(':')}>{t('tags.create')}</button>
    {/if}
    <HelpToggle />
  </div>
  <HelpText entry={helpFor(['help.tags.browser'])} />

  <div class="split">
    <ul class="tag-list">
      {#if !contents}<li><Loading inline text={t('blocks.loading')} /></li>{/if}
      {#each shownTags as id (id)}
        <li>
          <button type="button" class:on={selected === id} class:changed={!!changes[id]} onclick={() => (selected = id)}>
            <code>#{id}</code>
            <span class="muted">{count(loaded.get(id)?.length ?? 0)}</span>
          </button>
        </li>
      {/each}
    </ul>

    <div class="members">
      {#if selected}
        <h3>
          <code>#{selected}</code>
          <span class="muted">{t('tags.memberCount', { count: count(members.length - change.remove.length + change.add.length) })}</span>
        </h3>
        {#if canWrite}
          <form class="add-row" onsubmit={(e) => { e.preventDefault(); addMember(); }}>
            <IdInput bind:value={newMember} kind={pickKind} pick={(k) => pick(k, registry)} placeholder={t('tags.addHint')} />
            <button type="submit" class="small" disabled={!newMember.trim()}>+ {t('tags.add')}</button>
          </form>
        {/if}
        <ul class="grid">
          {#each change.add as id (id)}
            <li class="added">
              {#if iconFor(id)}<img src={iconFor(id)} alt="" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')} />{/if}
              <span class="label" title={id}>{names.get(id) ?? id}</span>
              {#if canWrite}<button type="button" class="quiet small" onclick={() => edit(selected!, (c) => (c.add = c.add.filter((m) => m !== id)))} aria-label={t('recipe.form.remove')}>×</button>{/if}
            </li>
          {/each}
          {#each members as id (id)}
            <li class="lift" class:removed={change.remove.includes(id)}>
              {#if iconFor(id)}<img src={iconFor(id)} alt="" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')} />{/if}
              <span class="label" title={id}>{names.get(id) ?? id}</span>
              {#if canWrite}
                <button type="button" class="quiet small" onclick={() => toggleRemove(id)} title={change.remove.includes(id) ? t('tags.keep') : t('tags.remove')} aria-label={change.remove.includes(id) ? t('tags.keep') : t('tags.remove')}>
                  {change.remove.includes(id) ? '↺' : '×'}
                </button>
              {/if}
            </li>
          {/each}
        </ul>
        {#if members.length === 0 && change.add.length === 0}<p class="muted">{t('tags.empty')}</p>{/if}
      {:else}
        <p class="muted">{t('tags.pick')}</p>
      {/if}
    </div>
  </div>

  {#if changeCount}
    <div class="pending">
      <pre>{lines.join('\n')}</pre>
      <div class="buttons">
        <button type="button" class="quiet" onclick={() => (changes = {})}>{t('tags.discard')}</button>
        <button type="button" onclick={write}>{t('tags.write', { count: String(changeCount) })}</button>
      </div>
    </div>
  {/if}
</div>

<style>
  .tags {
    display: flex;
    flex-direction: column;
    gap: 8px;
    height: 100%;
    min-height: 0;
    padding: 10px 14px;
    box-sizing: border-box;
  }
  .bar {
    display: flex;
    gap: 8px;
    align-items: center;
    flex-wrap: wrap;
  }
  input,
  select {
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 4px 8px;
  }
  .search {
    flex: 1;
    min-width: 160px;
  }
  .new {
    width: 180px;
    font-family: var(--font-mono);
  }
  .split {
    display: flex;
    gap: 12px;
    flex: 1;
    min-height: 0;
  }
  .tag-list {
    list-style: none;
    margin: 0;
    padding: 0;
    width: 300px;
    flex: none;
    overflow: auto;
    border-right: 1px solid var(--line);
  }
  .tag-list button {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    width: 100%;
    text-align: left;
    background: none;
    padding: 3px 6px;
    font-weight: 400;
    border-radius: var(--radius);
    transition: background var(--dur-fast) var(--ease), box-shadow var(--dur-fast) var(--ease), transform var(--dur-fast) var(--ease);
  }
  .tag-list button:hover {
    background: var(--surface-2);
  }
  .tag-list button.on {
    background: var(--brand-tint);
    box-shadow: inset 3px 0 0 var(--brand);
    color: var(--text);
  }
  .tag-list button.changed code::after {
    content: ' •';
    color: var(--brand);
  }
  .tag-list code {
    font-size: 13px;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .members {
    flex: 1;
    overflow: auto;
    min-width: 0;
  }
  h3 {
    margin: 0 0 8px;
    font-size: 14px;
    display: flex;
    gap: 10px;
    align-items: baseline;
  }
  .add-row {
    display: flex;
    gap: 6px;
    margin-bottom: 8px;
    max-width: 520px;
  }
  .grid {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
    gap: 4px;
  }
  .grid li {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 2px 4px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    min-width: 0;
  }
  .grid img {
    width: 20px;
    height: 20px;
    image-rendering: pixelated;
    flex: none;
  }
  .grid .label {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 13px;
  }
  .grid li.added {
    border-color: var(--ok);
    background: var(--ok-tint);
  }
  .grid li.removed {
    border-color: var(--error);
    opacity: 0.6;
  }
  .grid li.removed .label {
    text-decoration: line-through;
  }
  .muted {
    color: var(--text-muted);
    font-size: 13px;
  }
  .small {
    padding: 2px 8px;
  }
  .pending {
    border-top: 1px solid var(--line);
    padding-top: 8px;
    display: flex;
    gap: 10px;
    align-items: flex-end;
  }
  .pending pre {
    flex: 1;
    margin: 0;
    max-height: 120px;
    overflow: auto;
    font-size: 13px;
    padding: 6px 8px;
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  .buttons {
    display: flex;
    gap: 8px;
  }
  @media (max-width: 640px) {
    .split {
      flex-direction: column;
    }
    .split > * {
      width: auto;
      flex: 1;
      min-height: 0;
    }
    .tag-list {
      border-right: none;
      border-bottom: 1px solid var(--line);
    }
  }
</style>
