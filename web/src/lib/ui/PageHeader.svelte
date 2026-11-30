<script lang="ts">
  import type { Snippet } from 'svelte';
  import { itemIcon } from '../icons';
  import Icon from './Icon.svelte';
  import type { PictKind } from './Pictogram.svelte';

  interface Props {
    /** The pictogram when the game cannot draw the icon. */
    pict?: PictKind;
    icon?: string;
    title: string;
    /** One sentence: what this page is for. */
    text: string;
    /** Actions on the right. */
    children?: Snippet;
    /** A slim bar over a full-height tool page (browsers), instead of a big heading. */
    compact?: boolean;
  }

  let { icon, title, text, children, compact = false, pict = 'item' }: Props = $props();
</script>

<header class="page-header" class:compact>
  {#if icon}<span class="icon"><Icon srcs={[itemIcon(icon)]} kind={pict} size={compact ? 28 : 40} /></span>{/if}
  <div class="words">
    <h1 class="pixel">{title}</h1>
    <p>{text}</p>
  </div>
  {#if children}<div class="actions">{@render children()}</div>{/if}
</header>

<style>
  .page-header {
    display: flex;
    align-items: center;
    gap: 14px;
    margin-bottom: 18px;
    animation: rise-in var(--dur) var(--ease);
  }

  .icon {
    width: 40px;
    height: 40px;
    flex-shrink: 0;
  }

  .words {
    min-width: 0;
    flex: 1;
  }

  h1 {
    margin: 0;
    font-size: 26px;
    line-height: 1.15;
  }

  p {
    margin: 2px 0 0;
    color: var(--text-muted);
  }

  .compact {
    margin: 0;
    padding: 12px 20px 10px;
    gap: 12px;
    background: var(--bar);
    border-bottom: 1px solid var(--line);
  }

  .compact .icon {
    width: 28px;
    height: 28px;
  }

  .compact h1 {
    font-size: 19px;
  }

  .compact p {
    font-size: 13.5px;
  }

  .actions {
    display: flex;
    gap: 8px;
    align-items: center;
    flex-wrap: wrap;
  }
</style>
