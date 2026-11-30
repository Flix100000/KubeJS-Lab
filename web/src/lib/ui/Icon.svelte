<script lang="ts">
  import Pictogram, { type PictKind } from './Pictogram.svelte';

  interface Props {
    /** Pictures to try in order (e.g. the 3D entity, then its spawn egg); empty ones are skipped. */
    srcs: (string | null | undefined)[];
    /** What stands in when none of them loads, so there is never an empty spot. */
    kind: PictKind;
    size?: number;
    lazy?: boolean;
  }

  let { srcs, kind, size = 24, lazy = false }: Props = $props();

  const list = $derived(srcs.filter((s): s is string => !!s));
  let tried = $state(0);
  let loaded = $state(false);
  // New pictures (a different id typed in) start from the first one again.
  $effect(() => {
    void list.join('|');
    tried = 0;
    loaded = false;
  });

  /** A picture from the browser cache may be complete before its load event is listened to. */
  function ready(node: HTMLImageElement) {
    if (node.complete && node.naturalWidth > 0) loaded = true;
  }
</script>

{#if tried < list.length}
  {#key list[tried]}
    <img
      class="icon px"
      class:loaded
      use:ready
      onload={() => (loaded = true)}
      src={list[tried]}
      alt=""
      width={size}
      height={size}
      loading={lazy ? 'lazy' : undefined}
      onerror={() => tried++}
    />
  {/key}
{:else}
  <span class="pict-wrap" style:width={`${size}px`} style:height={`${size}px`}><Pictogram {kind} size={Math.round(size * 0.85)} /></span>
{/if}

<style>
  .icon {
    display: block;
    flex-shrink: 0;
    image-rendering: pixelated;
    object-fit: contain;
    border-radius: 2px;
    background: linear-gradient(90deg, transparent 0, rgba(255, 255, 255, 0.12) 50%, transparent 100%) no-repeat;
    background-size: 200% 100%;
    animation: sweep 1.2s linear infinite;
  }

  .icon.loaded {
    background: none;
    animation: none;
  }

  .pict-wrap {
    display: grid;
    place-items: center;
    flex-shrink: 0;
    animation: fade-in var(--dur-fast) var(--ease);
  }
</style>
