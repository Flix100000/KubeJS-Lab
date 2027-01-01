<script lang="ts">
  import { blockIcon, entityIcon, itemIcon, spawnEggIcon } from '../icons';
  import Icon from '../ui/Icon.svelte';
  import { pictFor, type PictKind } from '../ui/Pictogram.svelte';
  import { t } from '../i18n.svelte';
  import type { Pick, PickKind } from '../Picker.svelte';

  interface Props {
    value: string;
    kind: PickKind;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
    placeholder?: string;
    /** The registry the "other" and "tag" tabs open on, e.g. minecraft:mob_effect. */
    registry?: string;
    /** A comma separated list: picking adds to it (a tag stands alone, tags cannot be mixed). */
    list?: boolean;
    /** Without the # of a tag or the @ of a mod: the field wants the bare name (a mod's id). */
    bare?: boolean;
  }

  let { value = $bindable(), kind, pick, placeholder = '', registry, list = false, bare = false }: Props = $props();

  /** The pictures to try in the slot: blocks as drawn by the game, mobs in 3D, then their egg. */
  const pictures = $derived.by((): string[] => {
    const id = value?.trim() ?? '';
    if (!id || /^[#@]/.test(id)) return [];
    if (kind === 'item') return [itemIcon(id)];
    if (kind === 'block') return [blockIcon(id)];
    if (kind === 'entity') return [entityIcon(id), spawnEggIcon(id)];
    if (kind === 'fluid') return [itemIcon(`${id}_bucket`)];
    return [];
  });
  const pict = $derived<PictKind>(kind === 'other' ? pictFor(registry ?? '') : (kind as PictKind));
  /** A tag or a whole mod has no single picture: its sign stands in the slot. */
  const sign = $derived(/^[#@]/.test(value?.trim() ?? '') ? value.trim()[0] : '');

  async function choose() {
    const chosen = await pick(kind, registry);
    if (!chosen) return;
    const id = bare ? chosen.id : chosen.prefix + chosen.id;
    const now = (value ?? '').trim();
    value = list && now && !id.startsWith('#') && !now.startsWith('#') ? `${now}, ${id}` : id;
  }
</script>

<span class="id">
  <!-- The item's slot: shows what the id is, and picks one on click like the search button. -->
  <button type="button" class="icon" class:empty={!value?.trim()} onclick={choose} tabindex="-1" aria-hidden="true">
    {#if sign}<span class="sign">{sign}</span>{:else if value?.trim()}<Icon srcs={pictures} kind={pict} size={20} />{/if}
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
  .icon :global(img) {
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
    border-radius: var(--radius) 0 0 var(--radius) !important;
  }
  .pick {
    padding: 0 10px;
    font-size: 14px;
    border-radius: 0 var(--radius) var(--radius) 0;
    box-shadow: none;
  }
</style>
