<script lang="ts">
  // Every mod in the pack and what it brings to scripts, with the pack's totals on top.
  import { t } from '../../i18n.svelte';
  import { loaderName, targetOf } from '../../target';
  import Breadcrumb from '../Breadcrumb.svelte';
  import { modCounts, type PackData } from '../modParts';
  import { wikiHref } from '../route.svelte';

  let { meta, groups, namespaces, classIndex, builders }: PackData = $props();

  const data = $derived<PackData>({ meta, groups, namespaces, classIndex, builders });
  const eventCount = $derived(groups.reduce((sum, group) => sum + group.events.length, 0));
  const recipeCount = $derived(namespaces.reduce((sum, ns) => sum + ns.types.length, 0));
</script>

<div class="wiki-page">
  <Breadcrumb items={[]} />
  <h1>{t('wiki.nav.mods')}</h1>
  {#if meta}
    <p class="subtitle">Minecraft {meta.minecraft} · {loaderName(targetOf(meta))} {meta.loaderVersion ?? meta.neoforge} · KubeJS {meta.kubejs}</p>
  {/if}
  <table class="stats">
    <tbody>
      <tr><th>{t('wiki.events')}</th><td>{eventCount}</td></tr>
      <tr><th>{t('wiki.bindings')}</th><td>{classIndex?.bindings.length ?? '…'}</td></tr>
      <tr><th>{t('wiki.recipeTypes')}</th><td>{recipeCount}</td></tr>
      <tr><th>{t('wiki.classes')}</th><td>{classIndex?.classCount ?? '…'}</td></tr>
    </tbody>
  </table>

  <p class="muted">{t('wiki.addonsHint')}</p>
  <table>
    <thead>
      <tr>
        <th>{t('wiki.addon')}</th>
        <th>{t('wiki.version')}</th>
        <th>{t('wiki.events')}</th>
        <th>{t('wiki.bindings')}</th>
        <th>{t('wiki.recipeTypes')}</th>
        <th>{t('wiki.builderTypes')}</th>
      </tr>
    </thead>
    <tbody>
      {#each meta?.mods ?? [] as m (m.id)}
        {@const c = modCounts(m.id, data)}
        <tr>
          <td>
            <a href={wikiHref('addon', m.id)}>{m.name}</a>
            {#if c.addon}<span class="badge" title={t('wiki.kubejsAddonHint')}>{t('wiki.kubejsAddon')}</span>{/if}
            <span class="muted">{m.id}</span>
          </td>
          <td class="muted">{m.version}</td>
          <td>{c.events || ''}</td>
          <td>{c.bindings || ''}</td>
          <td>{c.recipes || ''}</td>
          <td>{c.builders || ''}</td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .muted {
    color: var(--text-muted);
    font-size: 13px;
  }
  .stats {
    width: auto;
    margin: 12px 0 16px;
  }
  .stats th {
    padding-right: 24px;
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
</style>
