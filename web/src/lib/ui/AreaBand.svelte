<script lang="ts">
  import { textureUrl } from '../icons';
  import type { RailId } from '../nav/rail';
  import { bandFor } from './areaBand';

  interface Props {
    area: RailId;
    /** `page`: a band over a page; `strip`: a few pixels over the code editor, where height counts. */
    size?: 'page' | 'strip';
  }

  let { area, size = 'page' }: Props = $props();

  const band = $derived(bandFor(area));
  const url = $derived(band ? textureUrl('minecraft', band.texture) : '');
  /** Without the game's textures (a server that cannot serve them) the band stays a flat colour. */
  let textured = $state(false);
  $effect(() => {
    textured = false;
    if (!url) return;
    const probe = new Image();
    probe.onload = () => (textured = true);
    probe.src = url;
  });
</script>

{#if band}
  <div class="band {size} {band.effect ? `fx-${band.effect}` : ''}" class:textured style:--texture={textured ? `url(${url})` : 'none'} aria-hidden="true">
    {#if band.effect === 'glint'}<span class="glint"></span>{/if}
    {#if band.effect === 'pulse'}<span class="pulse"></span>{/if}
  </div>
{/if}

<style>
  .band {
    position: relative;
    flex-shrink: 0;
    height: 30px;
    overflow: hidden;
    background-color: var(--surface-2);
    background-image: var(--texture);
    background-size: 32px;
    image-rendering: pixelated;
  }

  .band.strip {
    height: 6px;
    background-size: 16px;
  }

  /* The block fades into the page below, so the band frames the page instead of sitting on it. */
  .band::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(transparent 0%, color-mix(in srgb, var(--bg) 25%, transparent) 45%, var(--bg) 100%);
    pointer-events: none;
  }

  /* The strip is thin enough to show the block as it is. */
  .strip::after {
    display: none;
  }

  /* Wiki: now and then an enchant glint passes over the shelves. */
  .glint {
    position: absolute;
    top: 0;
    bottom: 0;
    left: -80px;
    width: 60px;
    background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--brand) 45%, transparent), transparent);
    animation: glint 7s ease-in-out 1s infinite;
    z-index: 1;
  }

  @keyframes glint {
    0% {
      left: -80px;
    }
    35%,
    100% {
      left: 110%;
    }
  }

  /* Recipes: the crafting table gives a little knock when the pointer passes. */
  .fx-knock:hover {
    animation: knock 0.35s var(--ease);
  }

  @keyframes knock {
    30% {
      background-position-y: -2px;
    }
    60% {
      background-position-y: 1px;
    }
  }

  /* Code: a sculk sensor pulse spreads from where it was touched. */
  .pulse {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 4px;
    height: 4px;
    border: 2px solid var(--client);
    border-radius: 50%;
    transform: translate(-50%, -50%);
    opacity: 0;
    z-index: 1;
  }

  .band:hover .pulse {
    animation: pulse 1.2s ease-out;
  }

  @keyframes pulse {
    from {
      opacity: 0.9;
      width: 4px;
      height: 4px;
    }
    to {
      opacity: 0;
      width: 260px;
      height: 260px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .glint,
    .pulse,
    .fx-knock:hover {
      animation: none;
    }

    .glint {
      display: none;
    }
  }
</style>
