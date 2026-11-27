<script lang="ts">
  import { t } from '../../i18n.svelte';
  import type { ClassIndex, EventGroup, Meta, RecipeNamespace } from '../data';
  import { wikiHref } from '../route.svelte';

  interface Props {
    kind: 'home' | 'addon';
    id: string;
    meta: Meta | null;
    groups: EventGroup[];
    namespaces: RecipeNamespace[];
    classIndex: ClassIndex | null;
  }

  let { kind, id, meta, groups, namespaces, classIndex }: Props = $props();

  const eventCount = $derived(groups.reduce((sum, group) => sum + group.events.length, 0));
  const recipeCount = $derived(namespaces.reduce((sum, ns) => sum + ns.types.length, 0));
  const mod = $derived(meta?.mods.find((m) => m.id === id));
  const modGroups = $derived(groups.filter((group) => group.mod === id));
  const modNamespace = $derived(namespaces.find((ns) => ns.name === id));
  const modPlugins = $derived((meta?.plugins ?? []).filter((plugin) => plugin.mod === id));
  const byMod = (modId: string) => ({
    events: groups.filter((g) => g.mod === modId).reduce((sum, g) => sum + g.events.length, 0),
    recipes: namespaces.find((ns) => ns.name === modId)?.types.length ?? 0,
  });
</script>

<div class="wiki-page">
  {#if kind === 'home'}
    <h1>{t('wiki.title')}</h1>
    {#if meta}
      <p class="subtitle">
        Minecraft {meta.minecraft} · NeoForge {meta.neoforge} · KubeJS {meta.kubejs}
      </p>
    {/if}
    <p>{t('wiki.intro')}</p>
    <table class="stats">
      <tbody>
        <tr><th>{t('wiki.events')}</th><td>{eventCount}</td></tr>
        <tr><th>{t('wiki.bindings')}</th><td>{classIndex?.bindings.length ?? '…'}</td></tr>
        <tr><th>{t('wiki.recipeTypes')}</th><td>{recipeCount}</td></tr>
        <tr><th>{t('wiki.classes')}</th><td>{classIndex?.classCount ?? '…'}</td></tr>
      </tbody>
    </table>

    <h2>{t('wiki.addons')}</h2>
    <table>
      <thead><tr><th>{t('wiki.addon')}</th><th>{t('wiki.version')}</th><th>{t('wiki.events')}</th><th>{t('wiki.recipeTypes')}</th></tr></thead>
      <tbody>
        {#each meta?.mods ?? [] as m (m.id)}
          {@const counts = byMod(m.id)}
          <tr>
            <td><a href={wikiHref('addon', m.id)}>{m.name}</a> <span class="muted">{m.id}</span></td>
            <td class="muted">{m.version}</td>
            <td>{counts.events || ''}</td>
            <td>{counts.recipes || ''}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {:else if mod}
    <h1>{mod.name}</h1>
    <p class="subtitle">{mod.id} · {mod.version}</p>

    {#if modGroups.length > 0}
      <h2>{t('wiki.events')}</h2>
      <ul>
        {#each modGroups as group (group.name)}
          <li><a href={wikiHref('group', group.name)}>{group.name}</a> <span class="muted">{group.events.length}</span></li>
        {/each}
      </ul>
    {/if}

    {#if modNamespace}
      <h2>{t('wiki.recipeTypes')}</h2>
      <ul>
        {#each modNamespace.types as type (type.id)}
          <li><a href={wikiHref('recipe', type.id)}>{type.id}</a></li>
        {/each}
      </ul>
    {/if}

    {#if modPlugins.length > 0}
      <h2>{t('wiki.plugins')}</h2>
      <ul>
        {#each modPlugins as plugin (plugin.className)}
          <li><code>{plugin.className}</code></li>
        {/each}
      </ul>
    {/if}

    {#if modGroups.length === 0 && !modNamespace && modPlugins.length === 0}
      <p class="muted">{t('wiki.addonEmpty')}</p>
    {/if}
  {:else}
    <p class="muted">{t('wiki.notFound', { id })}</p>
  {/if}
</div>

<style>
  .muted {
    color: var(--muted);
    font-size: 12px;
  }
  .stats {
    width: auto;
    margin-top: 12px;
  }
  .stats th {
    padding-right: 24px;
  }
  ul {
    margin: 0;
    padding-left: 18px;
  }
</style>
