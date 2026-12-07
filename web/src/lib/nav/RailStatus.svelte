<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '../i18n.svelte';

  interface Props {
    progress: 'idle' | 'running' | 'ok' | 'error';
    offline: boolean;
    /** Offline because the link expired, not because the game is gone. */
    unauthorized?: boolean;
    errors: number;
    warnings: number;
    canReload: boolean;
    reloading: boolean;
    problemsOpen: boolean;
    onreload: () => void;
    onproblems: () => void;
    /** Only icons, like the rail around it. */
    collapsed: boolean;
    /** Settings and the ⋯ menu. */
    menu: Snippet;
  }

  let { progress, offline, unauthorized = false, errors, warnings, canReload, reloading, problemsOpen, onreload, onproblems, collapsed, menu }: Props = $props();

  const total = $derived(errors + warnings);
  const kind = $derived(offline ? 'offline' : reloading ? 'running' : errors > 0 ? 'error' : warnings > 0 ? 'warn' : 'ok');
  const text = $derived(
    offline ? t(unauthorized ? 'conn.unauthorized.title' : 'conn.offline.title') : reloading ? t('action.reloading') : total === 0 ? t('rail.status.ok') : t('hub.statusProblems', { errors: String(errors), warnings: String(warnings) }),
  );
</script>

<div class="status" class:collapsed>
  <div class="line" title={text}>
    <span class="dot {kind}" class:pulse={progress === 'ok'}></span>
    <span class="text">{text}</span>
  </div>
  <button type="button" class="quiet problems" class:active={problemsOpen} class:has={total > 0} class:errors={errors > 0} onclick={onproblems} title={t('action.problems', { count: String(total) })}>
    <span class="sign" aria-hidden="true">⚠</span>
    <span class="text">{t('problems.title')}</span>
    <span class="count">{total}</span>
  </button>
  <button type="button" class="reload secondary" class:running={progress === 'running' || reloading} onclick={onreload} disabled={reloading || !canReload || offline} title={canReload ? t('rail.reload.title') : t('rail.reload.denied')}>
    <span class="turn" aria-hidden="true">⟳</span>
    <span class="text">{reloading ? t('action.reloading') : t('hub.reload')}</span>
    <span class="xp" aria-hidden="true"></span>
  </button>
  <div class="menu">{@render menu()}</div>
</div>

<style>
  .status {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .line {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 2px 8px;
    font-size: 12px;
    color: var(--text-muted);
    min-width: 0;
  }

  .line .text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .dot {
    flex-shrink: 0;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--ok);
  }

  .dot.warn {
    background: var(--warn);
  }

  .dot.error,
  .dot.offline {
    background: var(--error);
  }

  .dot.running {
    background: var(--brand);
    animation: blink-dot 0.9s ease-in-out infinite;
  }

  .dot.pulse {
    animation: ok-pulse 1.2s ease-out;
  }

  @keyframes blink-dot {
    50% {
      opacity: 0.35;
    }
  }

  @keyframes ok-pulse {
    from {
      box-shadow: 0 0 0 0 color-mix(in srgb, var(--ok) 70%, transparent);
    }
    to {
      box-shadow: 0 0 0 10px transparent;
    }
  }

  .problems {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 5px 8px;
    font-size: 13px;
    text-align: left;
  }

  .sign {
    color: var(--text-faint);
  }

  .problems.has .sign {
    color: var(--warn);
  }

  .problems.errors .sign {
    color: var(--error);
  }

  .count {
    margin-left: auto;
    min-width: 18px;
    padding: 0 5px;
    box-sizing: border-box;
    font: 600 12px/18px var(--font-mono);
    text-align: center;
    border-radius: 9px;
    background: var(--surface-2);
    color: var(--text-faint);
  }

  .has .count {
    background: var(--warn-tint);
    color: var(--warn);
  }

  .errors .count {
    background: var(--error-tint);
    color: var(--error);
  }

  .reload {
    position: relative;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
  }

  .turn {
    display: inline-block;
  }

  .running .turn {
    animation: turn 0.8s linear infinite;
  }

  @keyframes turn {
    to {
      transform: rotate(360deg);
    }
  }

  /* The bottom edge fills like the experience bar while the game reloads. */
  .xp {
    position: absolute;
    left: 0;
    bottom: 0;
    height: 3px;
    width: 0;
    background: linear-gradient(90deg, var(--ok), color-mix(in srgb, var(--ok) 60%, white));
    box-shadow: 0 0 6px var(--ok);
    opacity: 0;
  }

  .running .xp {
    opacity: 1;
    animation: xp-fill 2.4s cubic-bezier(0.3, 0.1, 0.2, 1) forwards;
  }

  @keyframes xp-fill {
    from {
      width: 0;
    }
    to {
      width: 92%;
    }
  }

  .menu {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 2px;
  }

  .collapsed .text,
  .collapsed .count {
    display: none;
  }

  .collapsed .line,
  .collapsed .problems {
    justify-content: center;
    padding-left: 0;
    padding-right: 0;
  }

  .collapsed .reload {
    padding-left: 0;
    padding-right: 0;
  }

  .collapsed .menu {
    flex-direction: column;
  }

  .collapsed .problems.has .sign {
    position: relative;
  }

  @media (prefers-reduced-motion: reduce) {
    .dot,
    .turn,
    .xp {
      animation: none !important;
    }
  }
</style>
