<script lang="ts">
  import type { Snippet } from 'svelte';
  import { itemIcon } from '../icons';
  import Icon from './Icon.svelte';
  import type { PictKind } from './Pictogram.svelte';
  import { t } from '../i18n.svelte';
  import Overlay from './Overlay.svelte';
  import { formMode, portal } from '../nav/formMode.svelte';

  interface Props {
    /** The pictogram when the game cannot draw the icon. */
    pict?: PictKind;
    /** `page`: a whole page (opened from the main menu); `overlay`: a window over the code editor. */
    mode: 'page' | 'overlay';
    icon?: string;
    title: string;
    text?: string;
    onclose: () => void;
    /** "What happens here?" column beside the form (page mode) or under it (overlay mode). */
    side?: Snippet;
    footer: Snippet;
    children: Snippet;
    /** Overlay width; most forms want `wide`. */
    size?: 'normal' | 'wide' | 'full';
  }

  let { mode, icon, title, text, onclose, side, footer, children, size = 'wide', pict = 'item' }: Props = $props();

  /** Ctrl+Enter presses the form's main button (the last one in the footer), wherever the focus is. */
  function keys(event: KeyboardEvent) {
    if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey)) return;
    const root = event.currentTarget as HTMLElement;
    const buttons = [...root.querySelectorAll<HTMLButtonElement>('.foot button')];
    const main = buttons.at(-1);
    if (!main || main.disabled) return;
    event.preventDefault();
    main.click();
  }

  /** "Add to list": presses the form's main button, but its result is kept unsaved for later. */
  function collect(event: MouseEvent) {
    const foot = (event.currentTarget as HTMLElement).parentElement!;
    const main = [...foot.querySelectorAll<HTMLButtonElement>('button')].filter((b) => b !== event.currentTarget).at(-1);
    if (!main || main.disabled) return;
    formMode.collect = true;
    main.click();
  }

  /** A form page puts the cursor into its first field, so typing can start right away. */
  function firstField(node: HTMLElement) {
    const timer = setTimeout(() => {
      if (node.contains(document.activeElement)) return;
      node.querySelector<HTMLElement>('.body input:not([type="checkbox"]):not([type="radio"]), .body select, .body textarea')?.focus();
    }, 50);
    return { destroy: () => clearTimeout(timer) };
  }
</script>

{#snippet head()}
  <div class="head">
    {#if icon}<span class="icon"><Icon srcs={[itemIcon(icon)]} kind={pict} size={mode === 'page' ? 40 : 36} /></span>{/if}
    <div class="words">
      <h2 class="pixel">{title}</h2>
      {#if text}<p>{text}</p>{/if}
    </div>
  </div>
{/snippet}

{#if mode === 'overlay'}
  <Overlay label={title} {onclose} {size}>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="form overlay" onkeydown={keys}>
      {@render head()}
      <div class="body">
        {@render children()}
        {#if side}<aside class="help inline"><h3>{t('form.help.title')}</h3>{@render side()}</aside>{/if}
      </div>
      <div class="foot">{@render footer()}<span class="keys"><kbd>Ctrl</kbd> <kbd>Enter</kbd></span></div>
    </div>
  </Overlay>
{:else}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div class="form page" class:has-side={!!side} use:portal={'#form-page'} use:firstField role="region" aria-label={title} onkeydown={keys}>
    <div class="main">
      {@render head()}
      <div class="body">{@render children()}</div>
      <div class="foot">
        {#if formMode.task}<button type="button" class="secondary collect" onclick={collect} title={t('collect.hint')}>{t('collect.add')}</button>{/if}
        {@render footer()}<span class="keys"><kbd>Ctrl</kbd> <kbd>Enter</kbd></span></div>
    </div>
    {#if side}<aside class="help side"><h3>{t('form.help.title')}</h3>{@render side()}</aside>{/if}
  </div>
{/if}

<style>
  .form {
    display: flex;
    min-height: 0;
  }

  .form.overlay {
    flex-direction: column;
    max-height: calc(100vh - 48px);
    max-height: calc(100svh - 48px);
  }

  .form.page {
    flex: 1;
    height: 100%;
    animation: rise-in var(--dur) var(--ease);
  }

  .main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }

  .head {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 18px 22px 12px;
  }

  /* A page without a side column keeps its form in a centred column; one with it starts left. */
  .page .main {
    --pad: max(32px, calc((100% - 900px) / 2));
    position: relative;
  }

  .page.has-side .main {
    --pad: 32px;
  }

  .page .head {
    padding: 24px var(--pad) 14px;
  }

  /* The "explanations" switch belongs to the page, so it sits beside the title. */
  .page .body > :global(.form-tools:first-child) {
    position: absolute;
    top: 30px;
    right: var(--pad);
    margin: 0;
  }

  .icon {
    width: 36px;
    height: 36px;
    flex-shrink: 0;
  }

  .page .icon {
    width: 40px;
    height: 40px;
  }

  h2 {
    margin: 0;
    font-size: 22px;
    line-height: 1.15;
  }

  .page h2 {
    font-size: 26px;
  }

  .words p {
    margin: 2px 0 0;
    color: var(--text-muted);
  }

  .body {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 4px 22px 16px;
  }

  .page .body {
    /* The scrollbar (10px) takes its room out of the padding, so the fields end where the buttons
       below end, with and without it. */
    padding: 4px calc(var(--pad) - 10px) 20px var(--pad);
    scrollbar-gutter: stable;
  }

  .foot {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    padding: 12px 22px;
    background: var(--bar);
    border-top: 1px solid var(--line);
  }

  .page .foot {
    position: sticky;
    bottom: 0;
    padding: 14px var(--pad);
  }

  /* Buttons sit on the right: Cancel, Add to list, then the main button last, nearest the shortcut
   * hint. Only the order on screen changes; the main button stays last in the page for Ctrl+Enter. */
  .foot {
    justify-content: flex-end;
  }

  .foot > :global(button) {
    order: 1;
  }

  .foot > .collect {
    order: 2;
  }

  .foot > :global(button:last-of-type) {
    order: 3;
  }

  /* The shortcut for the main button, quietly at the start of the row. */
  .keys {
    order: 0;
    margin-right: auto;
    color: var(--text-faint);
    font-size: 12px;
    white-space: nowrap;
  }

  @media (max-width: 700px) {
    .keys {
      display: none;
    }
  }

  .help {
    color: var(--text-muted);
    font-size: 14px;
  }

  .help h3 {
    margin: 0 0 8px;
    font: 600 15px var(--font-pixel);
    color: var(--text);
  }

  .help.side {
    width: 300px;
    flex-shrink: 0;
    padding: 24px 22px;
    background: var(--bar);
    border-left: 1px solid var(--line);
    overflow: auto;
  }

  .help.inline {
    margin-top: 16px;
    padding: 12px 14px;
    background: var(--bar);
    border-left: 3px solid var(--brand-strong);
  }

  /* Laptop widths: a narrower side panel, so the form itself (recipe stations, id fields) fits. */
  @media (max-width: 1280px) {
    .help.side {
      width: 240px;
      padding: 20px 16px;
    }
  }

  @media (max-width: 900px) {
    .form.page {
      flex: 1 0 auto;
      flex-direction: column;
      height: auto;
    }

    .help.side {
      width: auto;
      border-left: none;
      border-top: 1px solid var(--line);
    }
  }

  @media (max-width: 640px) {
    .page .main {
      --pad: 16px !important;
    }

    .page .head {
      padding-bottom: 8px;
    }

    /* No room beside the title: the switch goes above the fields. */
    .page .body > :global(.form-tools:first-child) {
      position: static;
      margin-bottom: 8px;
    }

    .page .foot {
      padding-top: 10px;
      padding-bottom: 10px;
    }

    .foot > :global(button) {
      flex: 1 1 auto;
      white-space: nowrap;
    }
  }
</style>
