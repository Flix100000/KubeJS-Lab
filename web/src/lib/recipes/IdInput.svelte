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
  const icon = $derived(kind === 'item' && value && !/^[#@]/.test(value) ? itemIcon(value.trim()) : null);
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
  <span class="icon">
    {#if icon && !broken}<img src={icon} alt="" onerror={() => (broken = true)} />{/if}
  </span>
  <input bind:value spellcheck="false" autocomplete="off" {placeholder} />
  <button type="button" class="pick" onclick={choose} title={t('blocks.id.pick')} aria-label={t('blocks.id.pick')}>⌕</button>
</span>

<style>
  .id {
    display: flex;
    align-items: center;
    gap: 4px;
    flex: 1;
    min-width: 0;
  }
  .icon {
    width: 20px;
    height: 20px;
    flex: none;
    display: grid;
    place-items: center;
  }
  .icon img {
    width: 20px;
    height: 20px;
    image-rendering: pixelated;
  }
  input {
    flex: 1;
    min-width: 0;
  }
  .pick {
    padding: 2px 8px;
    font-size: 14px;
  }
</style>
