<script lang="ts">
  // The wiki's search hits: a compact list in the sidebar, or roomy rows on the home page.
  import { t } from '../i18n.svelte';
  import { itemIcon } from '../icons';
  import type { WikiHit } from './search';

  interface Props {
    hits: WikiHit[];
    large?: boolean;
  }

  let { hits, large = false }: Props = $props();
</script>

<ul class="hits" class:large>
  {#each hits as hit (hit.key)}
    <li>
      <a href={hit.href} class:active={location.hash === hit.href}>
        {#if large && hit.icon}
          <img class="px" src={itemIcon(hit.icon)} alt="" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')} />
        {/if}
        <span class="label">{hit.label}</span>
        <span class="detail">{hit.detail}</span>
      </a>
    </li>
  {:else}
    <li class="none">{t('wiki.noResults')}</li>
  {/each}
</ul>

<style>
  .hits {
    margin: 0 0 4px;
    padding: 0;
    list-style: none;
  }
  a {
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
  a:hover {
    background: var(--surface-2);
    color: var(--text);
  }
  a.active {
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
  .large {
    border: 1px solid var(--line);
  }
  .large li + li {
    border-top: 1px solid var(--line);
  }
  .large a {
    align-items: center;
    gap: 12px;
    padding: 9px 14px;
    background: var(--surface);
    color: var(--text);
    white-space: normal;
  }
  .large a:hover {
    background: var(--surface-2);
  }
  .large .label {
    font-weight: 600;
  }
  .large .detail {
    font-size: 13px;
  }
  .large .none {
    padding: 10px 14px;
  }
  .px {
    width: 24px;
    height: 24px;
    image-rendering: pixelated;
    flex: none;
  }
</style>
