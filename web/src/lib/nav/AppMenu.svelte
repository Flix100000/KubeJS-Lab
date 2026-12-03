<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '../i18n.svelte';

  interface Props {
    user: string | null;
    consoleOpen: boolean;
    onconsole: () => void;
    onlang: () => void;
    onsettings: () => void;
    /** Opens the game's configs and logs; only given to players who may read them. */
    ongamefiles?: () => void;
    /** Opens the audit log; given to the same players. */
    onactivity?: () => void;
    /** Opens the share dialog (export and import a part of the pack). */
    onshare?: () => void;
    /** Actions that do not fit the bar on narrow windows; shown here only then. */
    narrow?: Snippet<[() => void]>;
    /** Open above the button (the menu sits at the bottom of the rail). */
    up?: boolean;
  }

  let { user, consoleOpen, onconsole, onlang, onsettings, ongamefiles, onactivity, onshare, narrow, up = false }: Props = $props();
  let open = $state(false);
  const close = () => (open = false);
</script>

<!-- Settings are used often enough to have their own button next to the menu. -->
<button type="button" class="icon gear" onclick={onsettings} title={t('settings.title')} aria-label={t('settings.title')}>⚙</button>
<span class="wrap">
  <button type="button" class="icon" class:active={open} onclick={() => (open = !open)} aria-expanded={open} aria-haspopup="menu" title={t('nav.menu')} aria-label={t('nav.menu')}>⋯</button>
  {#if open}
    <!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
    <div class="backdrop" onclick={close}></div>
    <div class="menu" class:up role="menu" tabindex="-1" onkeydown={(e) => e.key === 'Escape' && close()}>
      {#if user}<span class="user">{user}</span>{/if}
      {#if narrow}<div class="narrow">{@render narrow(close)}</div>{/if}
      <button type="button" class="quiet" class:active={consoleOpen} role="menuitem" onclick={() => (onconsole(), close())} title={t('console.title')}>{t('console.button')}</button>
      {#if onshare}
        <button type="button" class="quiet" role="menuitem" onclick={() => (onshare(), close())} title={t('share.hint')}>{t('share.title')}</button>
      {/if}
      {#if onactivity}
        <button type="button" class="quiet" role="menuitem" onclick={() => (onactivity(), close())} title={t('activity.hint')}>{t('activity.title')}</button>
      {/if}
      {#if ongamefiles}
        <button type="button" class="quiet" role="menuitem" onclick={() => (ongamefiles(), close())} title={t('gamefiles.hint')}>{t('gamefiles.title')}</button>
      {/if}
      <button type="button" class="quiet" role="menuitem" onclick={() => (onlang(), close())}>{t('lang.switch')}</button>
      <button type="button" class="quiet" role="menuitem" onclick={() => (onsettings(), close())}>⚙ {t('settings.title')}</button>
    </div>
  {/if}
</span>

<style>
  .wrap {
    position: relative;
  }

  .gear {
    font-size: 15px;
    transition:
      transform var(--dur) var(--ease),
      background var(--dur-fast) var(--ease);
  }

  .gear:hover:not(:disabled) {
    transform: rotate(60deg);
  }

  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 19;
  }

  .menu {
    position: absolute;
    right: 0;
    top: calc(100% + 6px);
    z-index: 20;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 2px;
    min-width: 200px;
    padding: 6px;
    background: var(--surface);
    border: 1px solid var(--line-strong);
    box-shadow: var(--shadow-pop);
    animation: pop-in var(--dur-fast) var(--ease);
    transform-origin: top right;
  }

  .menu.up {
    top: auto;
    right: auto;
    left: 0;
    bottom: calc(100% + 6px);
    transform-origin: bottom left;
  }

  .menu button {
    text-align: left;
  }

  .user {
    padding: 4px 8px 6px;
    margin-bottom: 2px;
    color: var(--text-faint);
    font: 13px var(--font-mono);
    border-bottom: 1px solid var(--line);
  }

  .narrow {
    display: none;
    flex-direction: column;
    gap: 2px;
    padding-bottom: 4px;
    margin-bottom: 2px;
    border-bottom: 1px solid var(--line);
  }

  .narrow :global(button) {
    text-align: left;
  }

  @media (max-width: 1380px) {
    .narrow {
      display: flex;
    }
  }
</style>
