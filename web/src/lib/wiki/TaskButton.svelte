<script lang="ts" module>
  /** Set by the app: starts a start page task, and says whether the player may write its file. */
  export const taskRunner = $state<{ start: ((task: string) => void) | null; canStart: (task: string) => boolean }>({
    start: null,
    canStart: () => false,
  });
</script>

<script lang="ts">
  // The button on a wiki page that opens the matching form, as the start page tiles do.
  import { t } from '../i18n.svelte';
  import type { WikiTask } from './tasks';

  interface Props {
    task: WikiTask | null;
  }

  let { task }: Props = $props();
</script>

{#if task && taskRunner.start && taskRunner.canStart(task.task)}
  <p class="task">
    <button type="button" onclick={() => taskRunner.start?.(task.task)}>{t(`wiki.task.${task.label}` as const)}</button>
    <span class="muted">{t('wiki.task.hint')}</span>
  </p>
{/if}

<style>
  .task {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    margin: 12px 0;
  }
  .muted {
    color: var(--text-muted);
    font-size: 12px;
  }
</style>
