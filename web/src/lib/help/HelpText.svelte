<script lang="ts">
  import { t } from '../i18n.svelte';
  import { helpOpen, type HelpEntry } from '../help.svelte';

  /** The same entry as the field's HelpButton. */
  let { entry, quiet = false }: { entry: HelpEntry | null; quiet?: boolean } = $props();
</script>

{#if entry && helpOpen(entry.id, quiet)}
  <span class="help-text">
    {entry.text}
    {#if entry.fromKubeJs}<span class="source">{t('help.fromKubeJs')}</span>{/if}
  </span>
{/if}

<style>
  .help-text {
    display: block;
    /* Spans the whole row in grid forms and takes a line of its own in wrapping flex rows. */
    grid-column: 1 / -1;
    flex-basis: 100%;
    color: var(--text-muted);
    font-size: 12px;
    font-weight: normal;
    font-family: system-ui, sans-serif;
    line-height: 1.4;
    white-space: normal;
    padding: 1px 8px;
    border-left: 2px solid var(--line);
  }
  .source {
    font-style: italic;
    opacity: 0.8;
    margin-left: 4px;
  }
</style>
