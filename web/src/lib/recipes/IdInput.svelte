<script lang="ts">
  import { itemIcon } from '../api';
  import { t } from '../i18n.svelte';
  import type { Pick, PickKind } from '../Picker.svelte';

  interface Props {
    value: string;
    kind: PickKind;
    pick: (kind: PickKind) => Promise<Pick | null>;
    placeholder?: string;
  }

  let { value = $bindable(), kind, pick, placeholder = '' }: Props = $props();

  let broken = $state(false);
  /** The picture in the slot: the item itself, a block's item, a mob's spawn egg. */
  const icon = $derived.by(() => {
    const id = value?.trim() ?? '';
    if (!id || /^[#@]/.test(id)) return null;
    if (kind === 'item' || kind === 'block') return itemIcon(id);
    if (kind === 'entity') return itemIcon(`${id.includes(':') ? id : `minecraft:${id}`}_spawn_egg`);
    return null;
  });
  /** A tag or a whole mod has no single picture: its sign stands in the slot. */
  const sign = $derived(/^[#@]/.test(value?.trim() ?? '') ? value.trim()[0] : '');
  $effect(() => {
    // A new id gets a new chance to show its picture.
    void icon;
    broken = false;
  });

  async function choose() {
    const chosen = await pick(kind);
    if (chosen) value = chosen.prefix + chosen.id;
  }
</script>

<span class="id">
  <!-- The item's slot: shows what the id is, and picks one on click like the search button. -->
  <button type="button" class="icon" class:empty={(!icon || broken) && !sign} onclick={choose} tabindex="-1" aria-hidden="true">
    {#if icon && !broken}<img src={icon} alt="" onerror={() => (broken = true)} />{:else if sign}<span class="sign">{sign}</span>{/if}
  </button>
  <input bind:value spellcheck="false" autocomplete="off" {placeholder} />
  <button type="button" class="pick" onclick={choose} title={t('blocks.id.pick')} aria-label={t('blocks.id.pick')}>⌕</button>
</span>

<style>
  .id {
    display: flex;
    align-items: stretch;
    gap: 0;
    flex: 1;
    min-width: 0;
    max-width: 520px;
  }
  .icon {
    width: 30px;
    flex: none;
    display: grid;
    place-items: center;
    padding: 0;
    margin-right: 6px;
    background: var(--slot);
    border-radius: 0;
    box-shadow:
      inset 2px 2px 0 var(--slot-dark),
      inset -2px -2px 0 var(--slot-light);
  }
  .icon:hover:not(:disabled) {
    background: var(--slot-hover);
  }
  .icon:active:not(:disabled) {
    transform: none;
  }
  .icon img {
    width: 20px;
    height: 20px;
    image-rendering: pixelated;
    animation: item-pop var(--dur) var(--ease);
  }
  .sign {
    font: 700 15px var(--font-pixel);
    color: #fff;
    text-shadow: 1px 1px 0 #3f3f3f;
  }
  .icon.empty::after {
    content: '+';
    color: var(--slot-dark);
    font: 700 14px var(--font-ui);
    opacity: 0.5;
  }
  input {
    flex: 1;
    min-width: 0;
    font-family: var(--font-mono) !important;
    border-right: none !important;
  }
  .pick {
    padding: 0 10px;
    font-size: 14px;
    border-radius: 0;
    box-shadow: none;
  }
</style>
