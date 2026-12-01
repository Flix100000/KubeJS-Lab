<script lang="ts">
  import type { Snippet } from 'svelte';
  import { geodeUrl, loadGeodeTextures } from './geode';

  interface Props {
    /** `hub`: the tall cross-section of the main menu; `strip`: the thin band over every other page. */
    variant: 'hub' | 'strip';
    /** The strip doubles as the reload progress bar. */
    progress?: 'idle' | 'running' | 'ok' | 'error';
    children?: Snippet;
  }

  let { variant, progress = 'idle', children }: Props = $props();

  let textures = $state(false);
  $effect(() => {
    void loadGeodeTextures().then((ok) => (textures = ok));
  });

  // Crystals hang from the amethyst layer, spaced so they never sit behind the title on the left.
  // `spark`: how long one cycle of its falling dust takes; different lengths keep them out of step.
  const crystals = [
    { left: 40, name: 'amethyst_cluster', delay: 0, spark: 9 },
    { left: 53, name: 'large_amethyst_bud', delay: 0.8, spark: 13 },
    { left: 67, name: 'amethyst_cluster', delay: 1.6, spark: 11 },
    { left: 93, name: 'large_amethyst_bud', delay: 2.3, spark: 15 },
  ] as const;
</script>

{#if variant === 'hub'}
  <div
    class="hub"
    class:textured={textures}
    class:ok={progress === 'ok'}
    class:error={progress === 'error'}
    style:--basalt={`url(${geodeUrl('smooth_basalt')})`}
    style:--calcite={`url(${geodeUrl('calcite')})`}
    style:--amethyst={`url(${geodeUrl('amethyst_block')})`}
  >
    <div class="layer basalt"></div>
    <div class="layer calcite"></div>
    <div class="layer amethyst"></div>
    <div class="layer hollow"></div>
    {#each crystals as crystal, i (i)}
      {#if textures}
        <img class="crystal px" src={geodeUrl(crystal.name)} alt="" style:left={`${crystal.left}%`} style:animation-delay={`${crystal.delay}s`} />
      {:else}
        <span class="crystal plain" style:left={`${crystal.left}%`} style:animation-delay={`${crystal.delay}s`}></span>
      {/if}
      <span class="spark" style:left={`calc(${crystal.left}% + 15px)`} style:animation-duration={`${crystal.spark}s`} style:animation-delay={`${crystal.delay * 2}s`}></span>
    {/each}
    <div class="fade"></div>
    {#if children}<div class="content">{@render children()}</div>{/if}
  </div>
{:else}
  <div
    class="strip"
    class:textured={textures}
    class:running={progress === 'running'}
    class:ok={progress === 'ok'}
    class:error={progress === 'error'}
    style:--amethyst={`url(${geodeUrl('amethyst_block')})`}
    role={progress === 'running' ? 'progressbar' : undefined}
  ></div>
{/if}

<style>
  .hub {
    position: relative;
    height: 168px;
    display: grid;
    grid-template-rows: 22px 14px 44px 1fr;
    /* Not hidden: the header's ⋯ menu opens downwards out of the band. */
    overflow: visible;
    background: var(--bg);
  }

  .layer {
    image-rendering: pixelated;
  }

  /* Fallback colours first; the textures replace them once they are known to load. */
  .basalt {
    background: #3b3a40;
  }
  .calcite {
    background: #d9d4cf;
  }
  .amethyst {
    background: #8a5fd0;
    box-shadow: inset 0 -6px 0 rgba(0, 0, 0, 0.25);
  }
  .hollow {
    background: #120e1a;
  }

  .textured .basalt {
    background: var(--basalt) 0 0 / 32px 32px;
  }
  .textured .calcite {
    background: var(--calcite) 0 0 / 16px 16px;
  }
  .textured .amethyst {
    background: var(--amethyst) 0 0 / 32px 32px;
  }

  .crystal {
    position: absolute;
    top: 78px;
    width: 32px;
    height: 32px;
    transform: rotate(180deg);
    animation: shimmer 3.2s ease-in-out infinite;
    z-index: 1;
  }

  .crystal.plain {
    width: 14px;
    height: 22px;
    margin-left: 9px;
    background: #b18cff;
    clip-path: polygon(50% 100%, 0 30%, 25% 0, 75% 0, 100% 30%);
    transform: none;
  }

  /* After a reload the crystals light up once in its colour, then go back to shimmering. */
  .hub.ok .crystal {
    animation: crystal-ok 1.2s var(--ease);
  }

  .hub.error .crystal {
    animation: crystal-error 1.2s var(--ease);
  }

  .spark {
    position: absolute;
    top: 104px;
    width: 3px;
    height: 3px;
    background: #e3d2ff;
    box-shadow: 0 0 4px var(--brand);
    opacity: 0;
    animation: sparkle-fall 11s linear infinite;
    pointer-events: none;
    z-index: 1;
  }

  .fade {
    position: absolute;
    inset: 0;
    background: linear-gradient(180deg, transparent 35%, color-mix(in srgb, var(--bg) 55%, transparent) 70%, var(--bg) 100%);
    pointer-events: none;
    z-index: 2;
  }

  .content {
    position: absolute;
    left: max(28px, calc((100% - 1320px) / 2 + 28px));
    right: max(28px, calc((100% - 1320px) / 2 + 28px));
    bottom: 16px;
    z-index: 3;
  }

  /* Narrow windows wrap the header line; the hollow grows so it stays below the crystals. */
  @media (max-width: 900px) {
    .hub {
      height: 230px;
    }
  }

  .strip {
    height: 8px;
    flex-shrink: 0;
    background: #8a5fd0;
    image-rendering: pixelated;
    position: relative;
    overflow: hidden;
  }

  .strip.textured {
    background: var(--amethyst) 0 0 / 16px 16px;
  }

  .strip::after {
    content: '';
    position: absolute;
    inset: 0;
    opacity: 0;
    transition: opacity var(--dur-slow) var(--ease);
  }

  .strip.running::after {
    opacity: 1;
    background: linear-gradient(90deg, transparent 0, rgba(255, 255, 255, 0.55) 50%, transparent 100%) no-repeat;
    background-size: 30% 100%;
    animation: sweep 1.1s linear infinite;
  }

  .strip.ok::after {
    opacity: 0.8;
    background: var(--ok);
  }

  .strip.error::after {
    opacity: 0.85;
    background: var(--error);
  }
</style>
