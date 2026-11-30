<script lang="ts" module>
  /** Why the editor cannot talk to the game, if it cannot. */
  export type Connection = 'ok' | 'offline' | 'unauthorized' | 'noToken';
</script>

<script lang="ts">
  import { t } from '../i18n.svelte';

  interface Props {
    state: Connection;
    retrying: boolean;
    onretry: () => void;
  }

  let { state, retrying, onretry }: Props = $props();
</script>

{#if state !== 'ok'}
  <div class="banner" class:offline={state === 'offline'} role="alert">
    <span class="sign" aria-hidden="true">
      {#if state === 'offline'}
        <svg width="22" height="22" viewBox="0 0 16 16"><path d="M1 6a10 10 0 0 1 14 0M3.5 8.5a6.5 6.5 0 0 1 9 0M6 11a3 3 0 0 1 4 0" fill="none" stroke="currentColor" stroke-width="1.6" /><path d="M2 2l12 12" stroke="currentColor" stroke-width="1.8" /></svg>
      {:else}
        <svg width="22" height="22" viewBox="0 0 16 16"><rect x="3" y="7" width="10" height="8" fill="currentColor" /><path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="2" /></svg>
      {/if}
    </span>
    <div class="words">
      <strong>{t(`conn.${state}.title` as 'conn.offline.title')}</strong>
      <span>{t(`conn.${state}.text` as 'conn.offline.text')}</span>
    </div>
    {#if state === 'offline'}
      <button type="button" class="secondary" onclick={onretry} disabled={retrying}>
        {#if retrying}<span class="spin" aria-hidden="true"></span>{t('conn.retrying')}{:else}{t('conn.retry')}{/if}
      </button>
    {:else}
      <code class="cmd">/kjslab</code>
    {/if}
  </div>
{/if}

<style>
  /* Hard to miss: under the top bar, in the middle, over the page. */
  .banner {
    position: fixed;
    top: 62px;
    left: 50%;
    z-index: 35;
    display: flex;
    align-items: center;
    gap: 14px;
    width: min(760px, calc(100vw - 32px));
    box-sizing: border-box;
    padding: 14px 16px 14px 18px;
    background: var(--surface);
    border: 1px solid var(--error);
    border-left: 4px solid var(--error);
    box-shadow:
      0 0 0 4px color-mix(in srgb, var(--error) 15%, transparent),
      var(--shadow-pop);
    transform: translateX(-50%);
    animation: drop-in var(--dur-slow) var(--ease);
  }

  .sign {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    flex-shrink: 0;
    color: var(--error);
    background: var(--error-tint);
  }

  .offline .sign {
    animation: blink 1.6s ease-in-out infinite;
  }

  .words {
    display: flex;
    flex-direction: column;
    gap: 2px;
    flex: 1;
    min-width: 0;
  }

  strong {
    font-size: 16px;
    color: var(--text);
  }

  .words span {
    color: var(--text-muted);
    font-size: 14px;
  }

  .cmd {
    padding: 6px 10px;
    background: var(--bg-sunken);
    color: var(--brand);
    font-size: 14px;
  }

  button {
    display: flex;
    align-items: center;
    gap: 8px;
    white-space: nowrap;
  }

  .spin {
    width: 12px;
    height: 12px;
    border: 2px solid var(--text-muted);
    border-top-color: transparent;
    border-radius: 50%;
    animation: turn 700ms linear infinite;
  }

  @keyframes drop-in {
    from {
      opacity: 0;
      transform: translate(-50%, -12px);
    }
  }

  @keyframes blink {
    50% {
      opacity: 0.45;
    }
  }

  @keyframes turn {
    to {
      transform: rotate(360deg);
    }
  }
</style>
