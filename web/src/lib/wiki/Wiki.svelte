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
  import { shown, toggle, visible } from './filter.svelte';
  import { OFFICIAL_WIKI, route, wikiHref, type WikiKind } from './route.svelte';
  import { eventHits, goalHits, searchWiki, type WikiHit } from './search';
  import { eventTitle, groupTitle, prettyId } from './names';
  import { wikiQuery } from './query.svelte';
  import { GOALS, goalTitle, type PackContents, type WikiRef } from './goals';
  import GoalPage from './pages/GoalPage.svelte';
  import { itemIcon } from '../icons';
  import SearchResults from './SearchResults.svelte';
  import { modCounts } from './modParts';
  import { countLabel, type PartState } from './count';
  import HomePage from './pages/HomePage.svelte';
  import ModsPage from './pages/ModsPage.svelte';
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
    /** Teaches KubeJS a recipe type it has no fields for; undefined when not allowed. */
    onteachschema?: (type: string) => void;
  }

  let { canEditRecipes, oneditrecipe, onteachschema }: Props = $props();


  let meta = $state<Meta | null>(null);
  let groups = $state<EventGroup[]>([]);
  let classIndex = $state<ClassIndex | null>(null);
  let namespaces = $state<RecipeNamespace[]>([]);
  let registries = $state<RegistryInfo[]>([]);
  let builders = $state<BuilderRegistry[]>([]);
  /** Namespaces of recipe types the pack uses, so mods without KubeJS support show up too. */
  let recipeMods = $state<string[]>([]);
  let failed = $state<string[]>([]);
  /** How far each part has come, so a count reads … instead of 0 until it is there. */
  let parts = $state<Record<string, PartState>>({});
  const partState = (name: string): PartState => parts[name] ?? 'loading';

  // Each part on its own: one that fails (e.g. no permission) leaves the others usable.
  function take<T>(name: string, promise: Promise<T>, set: (value: T) => void) {
    promise
      .then((value) => {
        set(value);
        parts[name] = 'loaded';
      })
      .catch(() => {
        failed = [...failed, name];
        parts[name] = 'failed';
      });
  }
  take('meta', loadMeta(), (v) => (meta = v));
  take('events', loadEvents(), (v) => (groups = v));
  take('classes', loadClassIndex(), (v) => (classIndex = v));
  take('recipes', loadRecipes(), (v) => (namespaces = v));
  take('registries', loadRegistries(), (v) => (registries = v));
  take('builders', loadBuilders(), (v) => (builders = v));
  take('recipe ids', loadRecipeIds(), (list) => (recipeMods = [...new Set(list.map((r) => r.serializer?.split(':')[0]).filter((ns): ns is string => !!ns))]));

  /** Everything the search can find. Class members need their package loaded, so only class names. */
  const searchable = $derived.by(() => {
    const hits: WikiHit[] = [];
    const add = (kind: WikiKind, id: string, label: string, detail: string, extra: Partial<WikiHit> = {}) =>
      hits.push({ label, detail, kind, href: wikiHref(kind, id), key: `${kind}:${id}`, ...extra });
    for (const mod of meta?.mods ?? []) add('addon', mod.id, mod.name, t('wiki.kind.addon'));
    hits.push(...eventHits(groups));
    for (const binding of classIndex?.bindings ?? []) add('binding', binding.name, binding.name, t('wiki.kind.binding'), { types: binding.scriptTypes });
    for (const ns of namespaces) for (const type of ns.types) add('recipe', type.id, type.id, t('wiki.kind.recipe'));
    for (const registry of registries) add('registry', registry.name, registry.name, t('wiki.kind.registry'));
    for (const pkg of classIndex?.packages ?? []) for (const name of pkg.classes) add('class', `${pkg.name}.${name}`, shortName(name), pkg.name);
    return hits;
  });

  const results = $derived([...goalHits(wikiQuery.text), ...searchWiki(wikiQuery.text, searchable, visible)]);

  /** How a goal page names what is behind it: plain names where there are some. */
  function refLabel(ref: WikiRef): string {
    if (ref.kind === 'group') return groupTitle(ref.id);
    if (ref.kind === 'event') {
      const dot = ref.id.lastIndexOf('.');
      return eventTitle(ref.id.slice(0, dot), ref.id.slice(dot + 1)) ?? ref.id;
    }
    if (ref.kind === 'registry' || ref.kind === 'namespace') return prettyId(ref.id);
    return ref.id;
  }

  // Folded at first: the goals above are the way in, the lists are for looking things up.
  let open = $state<Record<string, boolean>>({});

  const addons = $derived.by(() => {
    // Only mods that bring something scripts can use.
    const withContent = new Set<string>();
    for (const group of groups) if (group.mod) withContent.add(group.mod);
    for (const ns of namespaces) withContent.add(ns.name);
    for (const ns of recipeMods) withContent.add(ns);
    for (const plugin of meta?.plugins ?? []) if (plugin.mod) withContent.add(plugin.mod);
    return (meta?.mods ?? []).filter((mod) => withContent.has(mod.id));
  });
  /** What the pack has, so goal pages only link to pages that exist. */
  const have = $derived<PackContents>({
    groups: groups.map((g) => g.name),
    events: groups.flatMap((g) => g.events.map((e) => `${g.name}.${e.name}`)),
    registries: registries.map((r) => r.name),
    namespaces: namespaces.map((ns) => ns.name),
  });
  /** The mods for the home page: most to script first. */
  const homeMods = $derived(
    addons
      .map((mod) => {
        const c = modCounts(mod.id, { meta, groups, namespaces, classIndex, builders });
        return { id: mod.id, name: mod.name, count: c.events + c.recipes + c.builders };
      })
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
  );
  const visibleGroups = $derived(groups.filter((group) => group.events.some((event) => visible(event.scriptTypes))));
  // The sidebar counts what the pages count (events, recipe types), not the groups listed below them.
  const visibleEventCount = $derived(visibleGroups.reduce((sum, group) => sum + group.events.filter((event) => visible(event.scriptTypes)).length, 0));
  const recipeTypeCount = $derived(namespaces.reduce((sum, ns) => sum + ns.types.length, 0));
  const visibleBindings = $derived((classIndex?.bindings ?? []).filter((binding) => visible(binding.scriptTypes)));
  const isActive = (kind: WikiKind, id: string) => route.kind === kind && route.id === id;
</script>

<div class="wiki">
  <nav>
    <input class="search" type="search" bind:value={wikiQuery.text} placeholder={t('wiki.search')} aria-label={t('wiki.search')} />
    <div class="types" role="group" aria-label={t('wiki.filter')}>
      {#each ['startup', 'server', 'client'] as const as type (type)}
        <button class="chip" class:on={shown[type]} aria-pressed={shown[type]} onclick={() => toggle(type)}>{type}</button>
      {/each}
    </div>

    {#if wikiQuery.text.trim() && route.kind !== 'home'}
      <SearchResults hits={results} />
    {:else}
      <a class="home" href={wikiHref('home')} class:active={route.kind === 'home'}>{t('wiki.home')}</a>

      <h2 class="heading">{t('wiki.nav.goals')}</h2>
      <ul class="list">
        {#each GOALS as goal (goal.id)}
          <li>
            <a class="goal" href={wikiHref('goal', goal.id)} class:active={isActive('goal', goal.id)}>
              <img class="px" src={itemIcon(goal.icon)} alt="" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')} />
              {goalTitle(goal.id)}
            </a>
          </li>
        {/each}
      </ul>

      <h2 class="heading">{t('wiki.nav.lookup')}</h2>
      <a class="home" href={wikiHref('mods')} class:active={route.kind === 'mods'}>{t('wiki.nav.mods')}<span class="count">{countLabel(meta?.mods.length ?? 0, partState('meta'))}</span></a>

      {#snippet section(key: string, title: string, count: number | string)}
        <button class="section" aria-expanded={!!open[key]} onclick={() => (open[key] = !open[key])}>
          <span class="arrow">{open[key] ? '▾' : '▸'}</span>{title}<span class="count">{count}</span>
        </button>
      {/snippet}

      {@render section('events', t('wiki.events'), countLabel(visibleEventCount, partState('events')))}
      {#if open.events}
        <ul class="list">
          {#each visibleGroups as group (group.name)}
            <li><a href={wikiHref('group', group.name)} class:active={isActive('group', group.name)}>{group.name}</a></li>
          {/each}
        </ul>
      {/if}

      {@render section('recipes', t('wiki.recipeTypes'), countLabel(recipeTypeCount, partState('recipes')))}
      {#if open.recipes}
        <ul class="list">
          {#each namespaces as ns (ns.name)}
            <li><a href={wikiHref('namespace', ns.name)} class:active={isActive('namespace', ns.name)}>{ns.name}<span class="count">{ns.types.length}</span></a></li>
          {/each}
        </ul>
      {/if}

      {@render section('registries', t('wiki.registries'), countLabel(registries.length, partState('registries')))}
      {#if open.registries}
        <ul class="list">
          {#each registries as registry (registry.name)}
            <li><a href={wikiHref('registry', registry.name)} class:active={isActive('registry', registry.name)}>{registry.name}<span class="count">{registry.entries}</span></a></li>
          {/each}
        </ul>
      {/if}

      <div class="pro">
        {@render section('java', t('wiki.nav.java'), countLabel(classIndex?.classCount ?? 0, partState('classes')))}
      </div>
      {#if open.java}
        <h3 class="sub">{t('wiki.bindings')}</h3>
        <ul class="list">
          {#each visibleBindings as binding (binding.name)}
            <li><a href={wikiHref('binding', binding.name)} class:active={isActive('binding', binding.name)}>{binding.name}</a></li>
          {/each}
        </ul>
        <h3 class="sub">{t('wiki.packages')}</h3>
        <ul class="list">
          {#each classIndex?.packages ?? [] as pkg (pkg.name)}
            <li><a href={wikiHref('package', pkg.name)} class:active={isActive('package', pkg.name)}>{pkg.name}<span class="count">{pkg.classes.length}</span></a></li>
          {/each}
        </ul>
      {/if}

      <a class="home" href={wikiHref('basics')} class:active={route.kind === 'basics'}>{t('wiki.basics')}</a>

      <a class="official" href={OFFICIAL_WIKI} target="_blank" rel="noopener">↗ {t('wiki.nav.official')}</a>
    {/if}
  </nav>

  <article>
    {#if failed.length > 0}
      <p class="warning">{t('wiki.partsFailed', { parts: failed.join(', ') })}</p>
    {/if}
    {#key route.kind + '|' + route.id}
      {#if route.kind === 'home'}
        <HomePage {meta} mods={homeMods} {results} />
      {:else if route.kind === 'goal'}
        <GoalPage id={route.id} {have} {refLabel} />
      {:else if route.kind === 'mods'}
        <ModsPage {meta} {groups} {namespaces} {classIndex} {builders} />
      {:else if route.kind === 'addon'}
        <Overview id={route.id} {meta} {groups} {namespaces} {classIndex} {builders} onteach={onteachschema} />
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
    font: 500 12px var(--font-mono);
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
    box-sizing: border-box;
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
  .heading {
    margin: 14px 0 4px;
    padding: 0 12px;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--text-faint);
  }
  .list a.goal {
    align-items: center;
    gap: 8px;
    padding-left: 12px;
  }
  .px {
    width: 18px;
    height: 18px;
    image-rendering: pixelated;
    flex: none;
  }
  /* Java is for experts: there, but quieter. */
  .pro {
    opacity: 0.7;
  }
  .sub {
    margin: 4px 0 2px;
    padding-left: 26px;
    font-size: 12px;
    font-weight: 600;
    color: var(--text-faint);
  }
  .official {
    display: block;
    margin: 14px 12px 0;
    padding-top: 10px;
    border-top: 1px solid var(--line);
    color: var(--brand);
    font-size: 13px;
    text-decoration: none;
  }
  .official:hover {
    text-decoration: underline;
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
  @media (max-width: 1000px) {
    .wiki {
      grid-template-columns: 230px minmax(0, 1fr);
    }
    article {
      padding: 20px 20px 32px;
    }
  }
  /* A phone: the list on top, the page below it, each with its own scrolling. */
  @media (max-width: 640px) {
    .wiki {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: minmax(0, 2fr) minmax(0, 3fr);
    }
    nav {
      border-right: none;
      border-bottom: 1px solid var(--line-strong);
    }
    article {
      padding: 16px 14px 28px;
    }
    .chip {
      min-height: 32px;
    }
  }
</style>
