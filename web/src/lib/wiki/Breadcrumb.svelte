<script lang="ts">
  // Where a reference page sits: "Look up › Events › Blocks". The first step is always "Look up".
  import { t } from '../i18n.svelte';

  interface Props {
    items: { label: string; href?: string }[];
  }

  let { items }: Props = $props();
</script>

<nav class="crumbs" aria-label={t('wiki.nav.lookup')}>
  <span>{t('wiki.nav.lookup')}</span>
  {#each items as item, i (i)}
    <span class="sep" aria-hidden="true">›</span>
    {#if item.href}<a href={item.href}>{item.label}</a>{:else}<span>{item.label}</span>{/if}
  {/each}
</nav>

<style>
  .crumbs {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 8px;
    font-size: 13px;
    color: var(--text-faint);
  }
  .crumbs a {
    color: var(--text-muted);
  }
</style>
