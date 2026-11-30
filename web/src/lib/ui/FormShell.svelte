<script lang="ts">
  import type { Snippet } from 'svelte';
  import { itemIcon } from '../icons';
  import Icon from './Icon.svelte';
  import type { PictKind } from './Pictogram.svelte';
  import { t } from '../i18n.svelte';
  import Overlay from './Overlay.svelte';
  import { portal } from '../nav/formMode.svelte';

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
    <div class="form overlay">
      {@render head()}
      <div class="body">
        {@render children()}
        {#if side}<aside class="help inline"><h3>{t('form.help.title')}</h3>{@render side()}</aside>{/if}
      </div>
      <div class="foot">{@render footer()}</div>
    </div>
  </Overlay>
{:else}
  <div class="form page" class:has-side={!!side} use:portal={'#form-page'} role="region" aria-label={title}>
    <div class="main">
      {@render head()}
      <div class="body">{@render children()}</div>
      <div class="foot">{@render footer()}</div>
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
    padding: 4px var(--pad) 20px;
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

  .help {
    color: var(--text-muted);
    font-size: 13px;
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

  @media (max-width: 900px) {
    .form.page {
      flex-direction: column;
      height: auto;
    }

    .help.side {
      width: auto;
      border-left: none;
      border-top: 1px solid var(--line);
    }
  }
</style>
