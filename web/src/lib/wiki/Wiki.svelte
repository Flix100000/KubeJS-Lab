<script lang="ts">
  import { t } from '../i18n.svelte';
  import {
    loadBuilders,
    loadClassIndex,
    loadEvents,
    loadMeta,
    loadRecipes,
    loadRecipeIds,
    loadRegistries,
    shortName,
    type BuilderRegistry,
    type ClassIndex,
    type EventGroup,
    type Meta,
    type RecipeNamespace,
    type RegistryInfo,
    type ScriptType,
  } from './data';
  import { eventDescription } from './examples';
  import { shown, toggle, visible } from './filter.svelte';
  import { route, wikiHref, type WikiKind } from './route.svelte';
  import ClassPages from './pages/ClassPages.svelte';
  import EventPages from './pages/EventPages.svelte';
  import Overview from './pages/Overview.svelte';
  import RecipePages from './pages/RecipePages.svelte';
  import BasicsPage from './pages/BasicsPage.svelte';
  import RegistryPage from './pages/RegistryPage.svelte';

  interface Props {
    /** Whether the player may write server scripts, to offer copying a recipe into one. */
    canEditRecipes: boolean;
    /** Opens a loaded recipe in the recipe form, as a new copy or to override it. */
    oneditrecipe: (id: string, mode: 'override' | 'copy') => void;
  }

  let { canEditRecipes, oneditrecipe }: Props = $props();

  let meta = $state<Meta | null>(null);
  let groups = $state<EventGroup[]>([]);
  let classIndex = $state<ClassIndex | null>(null);
  let namespaces = $state<RecipeNamespace[]>([]);
  let registries = $state<RegistryInfo[]>([]);
  let builders = $state<BuilderRegistry[]>([]);
  /** Namespaces of recipe types the pack uses, so mods without KubeJS support show up too. */
  let recipeMods = $state<string[]>([]);
  let failed = $state<string[]>([]);

  // Each part on its own: one that fails (e.g. no permission) leaves the others usable.
  function take<T>(name: string, promise: Promise<T>, set: (value: T) => void) {
    promise.then(set).catch(() => (failed = [...failed, name]));
  }
  take('meta', loadMeta(), (v) => (meta = v));
  take('events', loadEvents(), (v) => (groups = v));
  take('classes', loadClassIndex(), (v) => (classIndex = v));
  take('recipes', loadRecipes(), (v) => (namespaces = v));
  take('registries', loadRegistries(), (v) => (registries = v));
  take('builders', loadBuilders(), (v) => (builders = v));
  take('recipe ids', loadRecipeIds(), (list) => (recipeMods = [...new Set(list.map((r) => r.serializer?.split(':')[0]).filter((ns): ns is string => !!ns))]));

  interface Hit {
    label: string;
    detail: string;
    kind: WikiKind;
    id: string;
    types?: ScriptType[];
    /** What it is for, in words: searched too, after the names. */
    text?: string;
  }

  /** Everything the search can find. Class members need their package loaded, so only class names. */
  const searchable = $derived.by(() => {
    const hits: Hit[] = [];
    for (const mod of meta?.mods ?? []) hits.push({ label: mod.name, detail: t('wiki.kind.addon'), kind: 'addon', id: mod.id });
    for (const group of groups) {
      hits.push({ label: group.name, detail: t('wiki.kind.group'), kind: 'group', id: group.name });
      for (const event of group.events) {
        hits.push({
          label: `${group.name}.${event.name}`,
          detail: t('wiki.kind.event'),
          kind: 'event',
          id: `${group.name}.${event.name}`,
          types: event.scriptTypes,
          text: eventDescription(group.name, event.name)?.toLowerCase(),
        });
      }
    }
    for (const binding of classIndex?.bindings ?? []) {
      hits.push({ label: binding.name, detail: t('wiki.kind.binding'), kind: 'binding', id: binding.name, types: binding.scriptTypes });
    }
    for (const ns of namespaces) {
      for (const type of ns.types) hits.push({ label: type.id, detail: t('wiki.kind.recipe'), kind: 'recipe', id: type.id });
    }
    for (const registry of registries) hits.push({ label: registry.name, detail: t('wiki.kind.registry'), kind: 'registry', id: registry.name });
    for (const pkg of classIndex?.packages ?? []) {
      for (const name of pkg.classes) {
        hits.push({ label: shortName(name), detail: pkg.name, kind: 'class', id: `${pkg.name}.${name}` });
      }
    }
    return hits;
  });

  let query = $state('');
  /** The words of the query without common endings, so "Truhe öffnen" finds "öffnet eine Truhe". */
  const stems = $derived(
    query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean)
      .map((word) => (word.length > 4 ? word.replace(/(en|e|n|s|ed|ing)$/, '') : word)),
  );

  const results = $derived.by(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const scored: { hit: Hit; score: number }[] = [];
    for (const hit of searchable) {
      if (hit.types && !visible(hit.types)) continue;
      const label = hit.label.toLowerCase();
      const at = label.indexOf(q);
      if (at < 0) {
        // Not in the name, but in what it does: after every name match.
        if (hit.text && stems.every((stem) => hit.text!.includes(stem))) scored.push({ hit: { ...hit, detail: `${hit.detail} · ${t('wiki.searchByMeaning')}` }, score: 2500 + label.length });
        continue;
      }
      // Exact first, then names starting with it, then the rest; shorter names before longer.
      // Java classes come after script vocabulary: there are thousands, and most people look for events.
      const match = label === q ? 0 : at === 0 || label[at - 1] === '.' || label[at - 1] === ':' ? 1 : 2;
      const score = (hit.kind === 'class' ? 3000 : 0) + match * 1000 + label.length;
      scored.push({ hit, score });
    }
    scored.sort((a, b) => a.score - b.score);
    return scored.slice(0, 80).map((s) => s.hit);
  });

  let open = $state<Record<string, boolean>>({ addons: true, events: true });

  const addons = $derived.by(() => {
    // Only mods that bring something scripts can use.
    const withContent = new Set<string>();
    for (const group of groups) if (group.mod) withContent.add(group.mod);
    for (const ns of namespaces) withContent.add(ns.name);
    for (const ns of recipeMods) withContent.add(ns);
    for (const plugin of meta?.plugins ?? []) if (plugin.mod) withContent.add(plugin.mod);
    return (meta?.mods ?? []).filter((mod) => withContent.has(mod.id));
  });
  const visibleGroups = $derived(groups.filter((group) => group.events.some((event) => visible(event.scriptTypes))));
  const visibleBindings = $derived((classIndex?.bindings ?? []).filter((binding) => visible(binding.scriptTypes)));
  const isActive = (kind: WikiKind, id: string) => route.kind === kind && route.id === id;
</script>

<div class="wiki">
  <nav>
    <input class="search" type="search" bind:value={query} placeholder={t('wiki.search')} aria-label={t('wiki.search')} />
    <div class="types" role="group" aria-label={t('wiki.filter')}>
      {#each ['startup', 'server', 'client'] as const as type (type)}
        <button class="chip" class:on={shown[type]} aria-pressed={shown[type]} onclick={() => toggle(type)}>{type}</button>
      {/each}
    </div>

    {#if query.trim()}
      <ul class="list">
        {#each results as hit (hit.kind + hit.id)}
          <li>
            <a href={wikiHref(hit.kind, hit.id)} class:active={isActive(hit.kind, hit.id)}>
              <span class="label">{hit.label}</span>
              <span class="detail">{hit.detail}</span>
            </a>
          </li>
        {:else}
          <li class="none">{t('wiki.noResults')}</li>
        {/each}
      </ul>
    {:else}
      <a class="home" href={wikiHref('home')} class:active={route.kind === 'home'}>{t('wiki.home')}</a>
      <a class="home" href={wikiHref('basics')} class:active={route.kind === 'basics'}>{t('wiki.basics')}</a>

      {#snippet section(key: string, title: string, count: number)}
        <button class="section" aria-expanded={!!open[key]} onclick={() => (open[key] = !open[key])}>
          <span class="arrow">{open[key] ? '▾' : '▸'}</span>{title}<span class="count">{count}</span>
        </button>
      {/snippet}

      {@render section('addons', t('wiki.addons'), addons.length)}
      {#if open.addons}
        <ul class="list">
          {#each addons as mod (mod.id)}
            <li><a href={wikiHref('addon', mod.id)} class:active={isActive('addon', mod.id)}>{mod.name}</a></li>
          {/each}
        </ul>
      {/if}

      {@render section('events', t('wiki.events'), visibleGroups.length)}
      {#if open.events}
        <ul class="list">
          {#each visibleGroups as group (group.name)}
            <li><a href={wikiHref('group', group.name)} class:active={isActive('group', group.name)}>{group.name}</a></li>
          {/each}
        </ul>
      {/if}

      {@render section('bindings', t('wiki.bindings'), visibleBindings.length)}
      {#if open.bindings}
        <ul class="list">
          {#each visibleBindings as binding (binding.name)}
            <li><a href={wikiHref('binding', binding.name)} class:active={isActive('binding', binding.name)}>{binding.name}</a></li>
          {/each}
        </ul>
      {/if}

      {@render section('recipes', t('wiki.recipes'), namespaces.length)}
      {#if open.recipes}
        <ul class="list">
          {#each namespaces as ns (ns.name)}
            <li><a href={wikiHref('namespace', ns.name)} class:active={isActive('namespace', ns.name)}>{ns.name}<span class="count">{ns.types.length}</span></a></li>
          {/each}
        </ul>
      {/if}

      {@render section('registries', t('wiki.registries'), registries.length)}
      {#if open.registries}
        <ul class="list">
          {#each registries as registry (registry.name)}
            <li><a href={wikiHref('registry', registry.name)} class:active={isActive('registry', registry.name)}>{registry.name}<span class="count">{registry.entries}</span></a></li>
          {/each}
        </ul>
      {/if}

      {@render section('packages', t('wiki.packages'), classIndex?.packages.length ?? 0)}
      {#if open.packages}
        <ul class="list">
          {#each classIndex?.packages ?? [] as pkg (pkg.name)}
            <li><a href={wikiHref('package', pkg.name)} class:active={isActive('package', pkg.name)}>{pkg.name}<span class="count">{pkg.classes.length}</span></a></li>
          {/each}
        </ul>
      {/if}
    {/if}
  </nav>

  <article>
    {#if failed.length > 0}
      <p class="warning">{t('wiki.partsFailed', { parts: failed.join(', ') })}</p>
    {/if}
    {#key route.kind + '|' + route.id}
      {#if route.kind === 'home' || route.kind === 'addon'}
        <Overview kind={route.kind} id={route.id} {meta} {groups} {namespaces} {classIndex} {builders} />
      {:else if route.kind === 'group' || route.kind === 'event'}
        <EventPages kind={route.kind} id={route.id} {groups} />
      {:else if route.kind === 'namespace' || route.kind === 'recipe'}
        <RecipePages kind={route.kind} id={route.id} {namespaces} canEdit={canEditRecipes} onedit={oneditrecipe} />
      {:else if route.kind === 'binding' || route.kind === 'class' || route.kind === 'package'}
        <ClassPages kind={route.kind} id={route.id} {classIndex} />
      {:else if route.kind === 'registry'}
        <RegistryPage id={route.id} />
      {:else if route.kind === 'basics'}
        <BasicsPage id={route.id} />
      {/if}
    {/key}
  </article>
</div>

<style>
  .wiki {
    display: grid;
    grid-template-columns: 280px minmax(0, 1fr);
    height: 100%;
    min-height: 0;
  }
  nav {
    overflow-x: hidden;
    overflow-y: auto;
    background: var(--bar);
    border-right: 1px solid var(--line);
    padding: 10px 0;
  }
  .search {
    box-sizing: border-box;
    width: calc(100% - 16px);
    margin: 0 8px 8px;
  }
  .types {
    display: flex;
    gap: 4px;
    padding: 0 8px 8px;
  }
  .chip {
    flex: 1;
    justify-content: center;
    padding: 3px 0;
    font: 500 12.5px var(--font-mono);
    background: var(--surface);
    color: var(--text-faint);
    box-shadow: none;
    border-radius: 0;
  }
  .chip.on {
    color: var(--text);
    background: var(--brand-tint);
    box-shadow: inset 0 -2px 0 var(--brand);
  }
  .home,
  .section {
    display: flex;
    align-items: center;
    width: 100%;
    padding: 5px 12px;
    background: none;
    border-radius: 0;
    box-shadow: none;
    text-align: left;
    color: var(--text);
    text-decoration: none;
    font-weight: 600;
  }
  .section:hover:not(:disabled),
  .home:hover {
    background: var(--surface-2);
  }
  .arrow {
    width: 14px;
    color: var(--text-muted);
  }
  .count {
    margin-left: auto;
    padding-left: 8px;
    color: var(--text-muted);
    font-size: 12px;
    font-weight: normal;
  }
  .list {
    margin: 0 0 4px;
    padding: 0;
    list-style: none;
  }
  .list a {
    position: relative;
    display: flex;
    align-items: baseline;
    gap: 6px;
    padding: 3px 12px 3px 26px;
    color: var(--text-muted);
    text-decoration: none;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    transition: background var(--dur-fast) var(--ease), color var(--dur-fast) var(--ease);
  }
  .list a:hover {
    background: var(--surface-2);
    color: var(--text);
  }
  a.active {
    position: relative;
    background: var(--brand-tint);
    color: var(--text);
    box-shadow: inset 3px 0 0 var(--brand);
  }
  .label {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  /* The detail (often a long package name) gives way first, so the name stays readable. */
  .detail {
    flex: 0 100 auto;
    min-width: 0;
    margin-left: auto;
    color: var(--text-muted);
    font-size: 12px;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .none {
    padding: 2px 12px;
    color: var(--text-muted);
  }
  article {
    overflow: auto;
    padding: 24px 32px 40px;
    min-width: 0;
    animation: rise-in var(--dur) var(--ease);
  }
  .warning {
    color: var(--error);
  }
</style>
