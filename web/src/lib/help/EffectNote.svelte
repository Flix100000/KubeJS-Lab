<script lang="ts">
  import { t } from '../i18n.svelte';
  import type { Effect } from '../help.svelte';

  /** When the change shows in the game. */
  let { effect }: { effect: Effect } = $props();
</script>

<p class="effect {effect}">
  <span class="icon" aria-hidden="true">{effect === 'restart' || effect === 'dataRestart' ? '⟳' : effect === 'assets' ? '◧' : '↻'}</span>
  {t(`help.effect.${effect}` as const)}
</p>

<style>
  .effect {
    margin: 0;
    font-size: 12px;
    color: var(--text-muted);
    display: flex;
    gap: 6px;
    align-items: baseline;
  }
  .icon {
    color: var(--brand);
  }
  .restart .icon,
  .dataRestart .icon {
    color: var(--warn);
  }
</style>
