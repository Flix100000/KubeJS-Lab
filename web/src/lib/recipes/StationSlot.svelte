<script lang="ts">
  import { itemIcon } from '../icons';
  import { t } from '../i18n.svelte';

  interface Props {
    /** What lies in the slot: an item id, `#tag`, `@mod`, or '' for nothing. */
    id: string;
    /** What the slot is for ("Template", "Result" …), for the tooltip and screen readers. */
    label: string;
    size?: 'md' | 'lg';
    count?: number;
    /** The picture of a `#tag`'s first member, when known. */
    tagIcon?: string;
    onpick: () => void;
    onclear: () => void;
  }

  let { id, label, size = 'md', count, tagIcon, onpick, onclear }: Props = $props();

  const picture = $derived(!id ? null : id.startsWith('#') ? (tagIcon ?? null) : id.startsWith('@') ? null : itemIcon(id));
  let broken = $state(false);
  $effect(() => {
    void id;
    broken = false;
  });
</script>

<button
  type="button"
  class="slot {size}"
  class:empty={!id}
  title={id ? `${label}: ${id}` : `${label} – ${t('recipe.station.pick')}`}
  aria-label={id ? `${label}: ${id}` : label}
  onclick={onpick}
  oncontextmenu={(e) => {
    e.preventDefault();
    onclear();
  }}
>
  {#if id}
    {#key id}
      {#if picture && !broken}
        <img class="px" src={picture} alt="" onerror={() => (broken = true)} />
      {:else}
        <span class="word">{id.startsWith('#') || id.startsWith('@') ? id[0] : ''}{id.replace(/^.*[:/]/, '')}</span>
      {/if}
    {/key}
    {#if id.startsWith('#')}<span class="badge">#</span>{/if}
    {#if count !== undefined && count > 1}<span class="count">{count}</span>{/if}
  {/if}
</button>

<style>
  .slot {
    --size: 40px;
    position: relative;
    width: var(--size);
    height: var(--size);
    padding: 0;
    display: grid;
    place-items: center;
    overflow: hidden;
    flex-shrink: 0;
    background: var(--slot);
    border-radius: var(--radius-slot);
    box-shadow:
      inset 2px 2px 0 var(--slot-dark),
      inset -2px -2px 0 var(--slot-light);
    transition: background var(--dur-fast) var(--ease);
  }

  .slot.lg {
    --size: 58px;
  }

  .slot:hover:not(:disabled) {
    background: var(--slot-hover);
  }

  .slot:active:not(:disabled) {
    transform: none;
  }

  img {
    width: calc(var(--size) - 10px);
    height: calc(var(--size) - 10px);
    image-rendering: pixelated;
    animation: item-pop var(--dur) var(--ease);
    transition: transform var(--dur-fast) var(--ease);
  }

  .slot:hover img {
    transform: translateY(-2px);
  }

  .word {
    max-width: calc(var(--size) - 4px);
    overflow: hidden;
    color: var(--slot-dark);
    font: 600 9px/1.1 var(--font-mono);
    text-align: center;
    word-break: break-all;
  }

  .badge,
  .count {
    position: absolute;
    color: #fff;
    font: 700 12px/1 var(--font-pixel);
    text-shadow: 1px 1px 0 #3f3f3f;
  }

  .badge {
    left: 3px;
    top: 2px;
  }

  .count {
    right: 3px;
    bottom: 2px;
  }

  @media (prefers-reduced-motion: reduce) {
    img {
      animation: none;
    }
  }
</style>
