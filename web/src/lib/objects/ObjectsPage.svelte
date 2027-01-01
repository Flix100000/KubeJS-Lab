<script lang="ts">
  import EmptyState from '../ui/EmptyState.svelte';
  import Loading from '../ui/Loading.svelte';
  // Everything this pack added or changed, found in its own files, plus renaming an item or giving
  // it another item's look (lang entries and item models under kubejs/assets).
  import { itemIcon } from '../api';
  import { t } from '../i18n.svelte';
  import { helpFor } from '../help.svelte';
  import EffectNote from '../help/EffectNote.svelte';
  import HelpButton from '../help/HelpButton.svelte';
  import HelpText from '../help/HelpText.svelte';
  import HelpToggle from '../help/HelpToggle.svelte';
  import type { Pick, PickKind } from '../Picker.svelte';
  import IdInput from '../recipes/IdInput.svelte';
  import { loadRegistry } from '../wiki/data';
  import LangTool from './LangTool.svelte';
  import { pageFocus } from '../nav/pageFocus.svelte';
  import { langPath, lookAlikeModel, modelPath, scanLang, scanModel, scanStartup, withName, type FoundObject } from './scan';

  interface Props {
    /** All files under kubejs/. */
    paths: string[];
    read: (path: string) => Promise<string>;
    onopen: (path: string, line: number) => void;
    /** Writes whole files, all shown in one preview first. */
    onchange: (files: { path: string; content: string }[]) => Promise<boolean>;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
    canWrite: boolean;
    onerror: (error: unknown) => void;
  }

  let { paths, read, onopen, onchange, pick, canWrite, onerror }: Props = $props();

  let found = $state<FoundObject[]>([]);
  let scanning = $state(true);
  // Opened from the search: start with its word (see nav/pageFocus).
  let filter = $state(pageFocus.objectQuery);
  pageFocus.objectQuery = '';
  let view = $state<'list' | 'lang'>('list');

  async function scan() {
    scanning = true;
    try {
      const list: FoundObject[] = [];
      for (const path of paths) {
        if (/^startup_scripts\/.+\.js$/.test(path)) list.push(...scanStartup(path, await read(path)));
        else if (/^assets\/[^/]+\/lang\/(en_us|de_de)\.json$/.test(path)) list.push(...scanLang(path, await read(path)));
        else {
          const model = scanModel(path);
          if (model) list.push(model);
        }
      }
      found = list;
    } catch (error) {
      onerror(error);
    } finally {
      scanning = false;
    }
  }
  $effect(() => {
    void paths;
    scan();
  });

  const shown = $derived.by(() => {
    const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
    return found.filter((f) => words.every((w) => f.id.includes(w)));
  });
  const groups = $derived(
    (['created', 'changed', 'renamed', 'looks'] as const)
      .map((kind) => {
        // A name in two language files is one renamed object.
        const seen = new Set<string>();
        const items = shown.filter((f) => f.kind === kind && (kind !== 'renamed' || (!seen.has(f.id) && !!seen.add(f.id))));
        return { kind, items };
      })
      .filter((g) => g.items.length),
  );

  // ---- rename and look
  let target = $state('');
  let nameEn = $state('');
  let nameDe = $state('');
  let looksLike = $state('');
  let busy = $state(false);
  let blocks = $state<Set<string> | null>(null);

  $effect(() => {
    loadRegistry('minecraft:block')
      .then((r) => (blocks = new Set(r.entries.map((e) => e.id))))
      .catch(() => (blocks = new Set()));
  });

  const targetId = $derived(target.trim() && !target.includes(':') ? `minecraft:${target.trim()}` : target.trim());
  /** Block items are named by their block's key. */
  const langKey = $derived.by(() => {
    if (!targetId.includes(':')) return '';
    const [ns, p] = targetId.split(':');
    return `${blocks?.has(targetId) ? 'block' : 'item'}.${ns}.${p.replace(/\//g, '.')}`;
  });

  // Picking an item fills in the names it already has in this pack.
  $effect(() => {
    const key = langKey;
    const ns = targetId.split(':')[0];
    if (!key) return;
    for (const lang of ['en_us', 'de_de'] as const) {
      const path = langPath(ns, lang);
      if (!paths.includes(path)) {
        if (lang === 'en_us') nameEn = '';
        else nameDe = '';
        continue;
      }
      read(path)
        .then((text) => {
          const value = (JSON.parse(text) as Record<string, string>)[key] ?? '';
          if (lang === 'en_us') nameEn = value;
          else nameDe = value;
        })
        .catch(() => {});
    }
  });

  async function save() {
    if (!langKey || busy) return;
    busy = true;
    try {
      const ns = targetId.split(':')[0];
      const files: { path: string; content: string }[] = [];
      for (const [lang, name] of [['en_us', nameEn], ['de_de', nameDe]] as const) {
        const path = langPath(ns, lang);
        const before = paths.includes(path) ? await read(path) : '';
        const after = withName(before, langKey, name);
        if (after !== (before || '{}\n') && !(before === '' && !name.trim())) files.push({ path, content: after });
      }
      if (looksLike.trim()) files.push({ path: modelPath(targetId), content: lookAlikeModel(looksLike.trim()) });
      // One preview for every file: the names in both languages and the look.
      await onchange(files);
    } catch (error) {
      onerror(error);
    } finally {
      busy = false;
    }
  }

  const h = (key: string) => helpFor([`help.objects.${key}`]);
  const icon = (id: string) => itemIcon(id);
</script>

<div class="objects">
  <div class="bar">
    <h2>{t('objects.title')}</h2>
    <span class="views">
      <button type="button" class:on={view === 'list'} onclick={() => (view = 'list')}>{t('objects.viewList')}</button>
      <button type="button" class:on={view === 'lang'} onclick={() => (view = 'lang')}>{t('objects.viewLang')}</button>
    </span>
    <input class="search" bind:value={filter} placeholder={t('objects.search')} spellcheck="false" />
    <button type="button" class="quiet small" onclick={scan} disabled={scanning}>⟳</button>
    <HelpToggle />
  </div>
  {#if view === 'lang'}
    <LangTool {paths} {read} {onchange} created={found.filter((f) => f.kind === 'created')} {onerror} />
  {:else}
  <HelpText entry={h('page')} />

  <div class="split">
    <div class="list">
      {#if scanning}<Loading text={t('blocks.loading')} />{/if}
      {#if !scanning && groups.length === 0}<EmptyState icon="minecraft:book" title={t('objects.none')} />{/if}
      {#each groups as group (group.kind)}
        <h3>{t(`objects.kind.${group.kind}` as 'objects.kind.created')} <span class="muted">{group.items.length}</span></h3>
        <ul>
          {#each group.items as f, i (`${f.path}:${f.line}:${f.id}:${i}`)}
            <li class="lift">
              <img src={icon(f.id)} alt="" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')} />
              <code class="id">{f.id}</code>
              <span class="muted">{f.registry}</span>
              <span class="grow"></span>
              <button type="button" class="quiet small" onclick={() => onopen(f.path, f.line)} title={`${f.path}:${f.line}`}>{t('objects.open')}</button>
              {#if canWrite}
                <button type="button" class="quiet small" onclick={() => (target = f.id)}>{t('objects.rename')}</button>
              {/if}
            </li>
          {/each}
        </ul>
      {/each}
    </div>

    {#if canWrite}
      <div class="panel">
        <h3>{t('objects.renameTitle')} <HelpButton entry={h('rename')} /></h3>
        <HelpText entry={h('rename')} />
        <label>
          <span>{t('objects.item')}</span>
          <IdInput bind:value={target} kind="item" {pick} placeholder="minecraft:stick" />
        </label>
        {#if langKey}<code class="muted key">{langKey}</code>{/if}
        <label>
          <span>{t('objects.nameEn')}</span>
          <input bind:value={nameEn} spellcheck="false" />
        </label>
        <label>
          <span>{t('objects.nameDe')}</span>
          <input bind:value={nameDe} spellcheck="false" />
        </label>
        <label>
          <span>{t('objects.looksLike')} <HelpButton entry={h('looks')} /></span>
          <IdInput bind:value={looksLike} kind="item" {pick} placeholder="minecraft:blaze_rod" />
        </label>
        <HelpText entry={h('looks')} />
        <EffectNote effect="assets" />
        <button type="button" onclick={save} disabled={!langKey || busy}>{t('objects.save')}</button>
      </div>
    {/if}
  </div>
  {/if}
</div>

<style>
  .objects {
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
  }
  .views {
    display: flex;
  }
  .views button {
    padding: 3px 10px;
    background: none;
    border: 1px solid var(--line);
    color: var(--text-muted);
  }
  .views button.on {
    background: var(--brand-tint);
    color: var(--text);
  }
  h2 {
    margin: 0;
    font-size: 15px;
  }
  h3 {
    margin: 10px 0 4px;
    font-size: 14px;
    display: flex;
    align-items: center;
    gap: 6px;
  }
  input {
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 4px 8px;
    min-width: 0;
  }
  .search {
    flex: 1;
    max-width: 320px;
  }
  .split {
    display: flex;
    gap: 16px;
    flex: 1;
    min-height: 0;
  }
  .list {
    flex: 1;
    overflow: auto;
    min-width: 0;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 3px 4px;
    border-bottom: 1px solid var(--line);
  }
  li img {
    width: 20px;
    height: 20px;
    image-rendering: pixelated;
  }
  .id {
    font-size: 13px;
  }
  .grow {
    flex: 1;
  }
  .panel {
    width: 320px;
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-left: 12px;
    border-left: 1px solid var(--line);
    overflow: auto;
  }
  .panel label {
    display: flex;
    flex-direction: column;
    gap: 3px;
    font-size: 13px;
    color: var(--text-muted);
  }
  .panel label span {
    display: flex;
    gap: 4px;
    align-items: center;
  }
  .key {
    font-size: 12px;
  }
  .muted {
    color: var(--text-muted);
    font-size: 13px;
  }
  .small {
    padding: 2px 8px;
  }
  @media (max-width: 760px) {
    .search {
      min-width: 150px;
    }
    .bar {
      flex-wrap: wrap;
    }
    .split {
      flex-direction: column;
      overflow: auto;
    }
    .list {
      flex: none;
      overflow: visible;
    }
    .panel {
      width: auto;
      /* Right: room for the finger area of the ? buttons. */
      padding: 12px 12px 0 0;
      border-left: none;
      border-top: 1px solid var(--line);
      overflow: visible;
    }
  }
</style>
