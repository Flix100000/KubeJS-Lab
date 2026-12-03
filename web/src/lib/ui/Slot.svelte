<script lang="ts">
  import { itemIcon } from '../icons';
  import ItemTooltip from './ItemTooltip.svelte';

  interface Props {
    /** An item id (`minecraft:coal`), or nothing for an empty slot. */
    item?: string | null;
    count?: number;
    size?: 'sm' | 'md' | 'lg';
    selected?: boolean;
    /** What the tooltip says; defaults to the item id. */
    label?: string;
    lines?: string[];
    disabled?: boolean;
    onclick?: () => void;
    oncontext?: (event: MouseEvent) => void;
  }

  let { item = null, count, size = 'md', selected = false, label, lines, disabled = false, onclick, oncontext }: Props = $props();

  let hover = $state(false);
  let broken = $state(false);
  // A new item in the slot "pops" in; the key restarts the animation.
  let key = $state(0);
  let last: string | null = null;
  $effect(() => {
    if (item !== last) {
      if (last !== null || item) key++;
      last = item;
      broken = false;
    }
  });
</script>

<button
  type="button"
  class="slot {size}"
  class:selected
  class:empty={!item}
  {disabled}
  aria-label={label ?? item ?? ''}
  onclick={() => onclick?.()}
  oncontextmenu={(event) => {
    if (!oncontext) return;
    event.preventDefault();
    oncontext(event);
  }}
  onmouseenter={() => (hover = true)}
  onmouseleave={() => (hover = false)}
  onfocus={() => (hover = true)}
  onblur={() => (hover = false)}
>
  {#if item}
    {#key key}
      {#if broken}
        <span class="missing">?</span>
      {:else}
        <img class="px icon" src={itemIcon(item)} alt="" onerror={() => (broken = true)} />
      {/if}
    {/key}
    {#if count !== undefined && count > 1}<span class="count">{count}</span>{/if}
  {:else}
    <span class="plus" aria-hidden="true">+</span>
  {/if}
  {#if hover && item}
    <span class="tip-wrap"><ItemTooltip title={label ?? item} {lines} note={label ? item : undefined} /></span>
  {/if}
</button>

<style>
  .slot {
    --size: 44px;
    position: relative;
    width: var(--size);
    height: var(--size);
    padding: 0;
    display: inline-grid;
    place-items: center;
    flex-shrink: 0;
    background: var(--slot);
    border-radius: var(--radius-slot);
    box-shadow:
      inset 2px 2px 0 var(--slot-dark),
      inset -2px -2px 0 var(--slot-light);
    cursor: pointer;
    transition: background var(--dur-fast) var(--ease);
  }

  .slot.sm {
    --size: 32px;
  }

  .slot.lg {
    --size: 60px;
  }

  .slot:hover:not(:disabled),
  .slot.selected {
    background: var(--slot-hover);
  }

  .slot:active:not(:disabled) {
    transform: none;
    box-shadow:
      inset 2px 2px 0 var(--slot-dark),
      inset -2px -2px 0 var(--slot-light);
  }

  .slot.selected {
    outline: 2px solid var(--brand);
    outline-offset: -2px;
  }

  .icon {
    width: calc(var(--size) - 12px);
    height: calc(var(--size) - 12px);
    animation: item-pop var(--dur) var(--ease);
    transition: transform var(--dur-fast) var(--ease);
  }

  .slot:hover:not(:disabled) .icon {
    transform: translateY(-2px);
  }

  .missing,
  .plus {
    color: var(--slot-dark);
    font: 700 calc(var(--size) / 2.4) var(--font-ui);
    opacity: 0.6;
  }

  .plus {
    opacity: 0;
    transition: opacity var(--dur-fast) var(--ease);
  }

  .slot:hover .plus,
  .slot:focus-visible .plus {
    opacity: 0.6;
  }

  .count {
    position: absolute;
    right: 3px;
    bottom: 0;
    font: 600 15px var(--font-pixel);
    color: #fff;
    text-shadow: 2px 2px 0 #3f3f3f;
  }

  .tip-wrap {
    position: absolute;
    left: calc(100% - 8px);
    top: -8px;
    z-index: 30;
  }
</style>
