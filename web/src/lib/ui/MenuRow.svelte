<script lang="ts">
  import { itemIcon } from '../icons';
  import Icon from './Icon.svelte';
  import type { PictKind } from './Pictogram.svelte';

  interface Props {
    /** The pictogram when the game cannot draw the icon. */
    pict?: PictKind;
    /** An item id whose picture stands for the row. */
    icon?: string;
    title: string;
    text?: string;
    /** A small number or word on the right (counts). */
    count?: string;
    /** The big, highlighted row of a menu. */
    featured?: boolean;
    selected?: boolean;
    disabled?: boolean;
    /** Why it is disabled; shown as the tooltip. */
    reason?: string;
    href?: string;
    onclick?: () => void;
    /** For staggered entrance animations. */
    index?: number;
  }

  let { icon, title, text, count, featured = false, selected = false, disabled = false, reason, href, onclick, index = 0, pict = 'item' }: Props = $props();
</script>

{#snippet body()}
  {#if icon}<span class="icon"><Icon srcs={[itemIcon(icon)]} kind={pict} size={32} /></span>{/if}
  <span class="words">
    <span class="title">{title}</span>
    {#if text}<span class="text">{text}</span>{/if}
  </span>
  {#if count !== undefined}<span class="count">{count}</span>{/if}
  {#if featured}<span class="arrow" aria-hidden="true">→</span>{/if}
{/snippet}

{#if href && !disabled}
  <a class="row" class:featured class:selected {href} style:--i={index} onclick={() => onclick?.()}>{@render body()}</a>
{:else}
  <button type="button" class="row" class:featured class:selected {disabled} title={disabled ? reason : undefined} style:--i={index} onclick={() => onclick?.()}>
    {@render body()}
  </button>
{/if}

<style>
  .row {
    position: relative;
    display: flex;
    align-items: center;
    gap: 14px;
    width: 100%;
    box-sizing: border-box;
    padding: 9px 14px 9px 12px;
    background: var(--surface);
    color: var(--text);
    text-align: left;
    text-decoration: none;
    font: inherit;
    font-weight: 400;
    border-radius: var(--radius-lg);
    box-shadow: none;
    overflow: hidden;
    animation: rise-in var(--dur-slow) var(--ease) both;
    animation-delay: min(var(--i) * 40ms, 280ms);
    transition: background var(--dur-fast) var(--ease);
  }

  /* The purple bar slides in from the left on hover and selection. */
  .row::before {
    content: '';
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 4px;
    background: var(--brand);
    transform: translateX(-4px);
    transition: transform var(--dur) var(--ease);
  }

  .row:hover:not(:disabled),
  .row.selected {
    background: var(--surface-2);
  }

  .row:hover:not(:disabled)::before,
  .row.selected::before,
  .row.featured::before {
    transform: none;
  }

  .row:active:not(:disabled) {
    transform: none;
    box-shadow: none;
  }

  .row:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .row.featured {
    padding: 14px 16px 14px 14px;
    background: var(--brand-tint);
  }

  .row.featured:hover {
    background: var(--brand-tint-2);
  }

  .icon {
    width: 32px;
    height: 32px;
    flex-shrink: 0;
    transition: transform var(--dur-fast) var(--ease);
  }

  .row:hover:not(:disabled) .icon {
    transform: translateY(-2px);
  }

  .words {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .title {
    font-weight: 600;
    font-size: 15px;
  }

  .featured .title {
    font-size: 18px;
  }

  .text {
    color: var(--text-muted);
    font-size: 13px;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .count {
    margin-left: auto;
    padding-left: 12px;
    font: 13px var(--font-mono);
    color: var(--text-faint);
  }

  .arrow {
    margin-left: auto;
    color: var(--brand);
    transition: transform var(--dur) var(--ease);
  }

  .row:hover .arrow {
    transform: translateX(4px);
  }
</style>
