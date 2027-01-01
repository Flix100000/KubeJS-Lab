<script lang="ts">
  import { t } from '../i18n.svelte';
  import { flipHelp, helpOpen, type HelpEntry } from '../help.svelte';

  /** The field's help from helpFor(); nothing is shown without one. */
  let { entry, quiet = false }: { entry: HelpEntry | null; quiet?: boolean } = $props();
</script>

{#if entry}
  {@const open = helpOpen(entry.id, quiet)}
  <button
    type="button"
    class="help-q"
    class:open
    onclick={(e) => {
      // Inside a <label> a click would also toggle its input.
      e.preventDefault();
      e.stopPropagation();
      flipHelp(entry.id);
    }}
    title={open ? t('help.hide') : entry.text}
    aria-label={open ? t('help.hide') : t('help.show')}
    aria-expanded={open}>?</button
  >
{/if}

<style>
  .help-q {
    flex: none;
    width: 16px;
    height: 16px;
    padding: 0;
    border-radius: 50%;
    border: 1px solid color-mix(in srgb, var(--text-muted) 55%, transparent);
    background: none;
    color: var(--text-muted);
    font-size: 12px;
    font-weight: 700;
    font-family: system-ui, sans-serif;
    line-height: 14px;
    text-align: center;
    cursor: help;
    vertical-align: middle;
  }
  .help-q:hover,
  .help-q.open {
    color: var(--brand);
    border-color: var(--brand);
  }
  /* A finger gets more room than the sign shows. */
  @media (pointer: coarse), (max-width: 640px) {
    .help-q {
      position: relative;
    }
    .help-q::after {
      content: '';
      position: absolute;
      inset: -12px;
    }
  }
</style>
