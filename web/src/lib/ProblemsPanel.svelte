<script lang="ts" module>
  import type { ScriptProblem } from './api';

  /** A KubeJS finding, or one of Rhino's live syntax findings in an open file. */
  export type PanelProblem = Omit<ScriptProblem, 'type'> & {
    type: ScriptProblem['type'] | 'syntax';
    /** Reported before the file was last saved, so it may be fixed already. */
    stale?: boolean;
  };
</script>

<script lang="ts">
  import { t } from './i18n.svelte';
  import { itemIcon } from './icons';

  interface Props {
    problems: PanelProblem[];
    onjump: (problem: PanelProblem) => void;
    onclose: () => void;
  }

  let { problems, onjump, onclose }: Props = $props();
</script>

<section class="problems">
  <div class="head">
    <span class="title">{t('problems.title')}</span>
    <span class="hint">{t('problems.hint')}</span>
    <button class="icon" onclick={onclose} title={t('problems.close')} aria-label={t('problems.close')}>×</button>
  </div>
  <ul>
    {#if problems.length === 0}
      <!-- Nothing to fix: a sapling sways in the wind. -->
      <li class="empty"><img class="px sapling" src={itemIcon('minecraft:oak_sapling')} alt="" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')} />{t('problems.empty')}</li>
    {/if}
    {#each problems as problem, i (i)}
      <li>
        <button class="problem" class:stale={problem.stale} disabled={!problem.path} onclick={() => onjump(problem)}
          title={problem.stale ? t('problems.stale') : undefined}>
          <span class="severity {problem.severity}">{problem.severity === 'error' ? '●' : '▲'}</span>
          <span class="type">{t(`problems.type.${problem.type}` as const)}</span>
          <span class="where">
            {problem.path ?? (problem.source || t('problems.unknownFile'))}{problem.line > 0 ? `:${problem.line}` : ''}
          </span>
          <span class="message" title={problem.message}>{problem.message}</span>
        </button>
      </li>
    {/each}
  </ul>
</section>

<style>
  .problems {
    grid-area: problems;
    height: var(--problems-h, 180px);
    display: flex;
    flex-direction: column;
    background: var(--bar);
    border-top: 1px solid var(--line);
    min-width: 0;
  }
  .head {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 4px 8px 4px 12px;
    color: var(--text-muted);
    font-size: 13px;
  }
  .title {
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .hint {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  ul {
    flex: 1;
    margin: 0;
    padding: 0 0 4px;
    list-style: none;
    overflow: auto;
  }
  .empty {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 4px 12px;
    color: var(--ok);
  }
  .sapling {
    width: 18px;
    height: 18px;
    transform-origin: bottom center;
    animation: sway 3.2s ease-in-out infinite;
  }
  @keyframes sway {
    0%,
    100% {
      transform: rotate(-6deg);
    }
    50% {
      transform: rotate(6deg);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .sapling {
      animation: none;
    }
  }
  .problem {
    display: flex;
    gap: 8px;
    align-items: baseline;
    width: 100%;
    padding: 2px 12px;
    background: none;
    border-radius: 0;
    text-align: left;
      transition: background var(--dur-fast) var(--ease), box-shadow var(--dur-fast) var(--ease), transform var(--dur-fast) var(--ease);
  }
  .problem.stale {
    opacity: 0.55;
  }
  .problem:hover:not(:disabled) {
    background: var(--surface-2);
  }
  .problem:disabled {
    opacity: 1;
    cursor: default;
  }
  .severity.error {
    color: var(--error);
  }
  .severity.warning {
    color: var(--warn);
  }
  .type {
    color: var(--text-muted);
    font-size: 12px;
    min-width: 48px;
  }
  .where {
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    white-space: nowrap;
  }
  .message {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--text-muted);
  }
</style>
