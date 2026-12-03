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

  const HEIGHT = 26;
  /**
   * How far the page under the band has scrolled. Most pages scroll inside their own box, so the
   * band listens to every scroll in its area and moves up by the same amount: it scrolls away with
   * the page instead of staying on top. Small boxes (a sidebar, a list) do not count.
   */
  let scrolled = $state(0);
  function follow(node: HTMLElement) {
    if (size !== 'page') return;
    const area = node.parentElement;
    if (!area) return;
    const onScroll = (event: Event) => {
      const box = event.target as HTMLElement;
      // The area itself scrolling carries the band away on its own.
      if (!(box instanceof HTMLElement) || box === area || box.clientHeight < area.clientHeight * 0.5) return;
      scrolled = Math.min(HEIGHT, box.scrollTop);
    };
    area.addEventListener('scroll', onScroll, true);
    return { destroy: () => area.removeEventListener('scroll', onScroll, true) };
  }
</script>

{#if band}
  <div class="band {size} {band.effect ? `fx-${band.effect}` : ''}" class:textured class:gone={scrolled >= HEIGHT} style:--texture={textured ? `url(${url})` : 'none'} style:height={size === 'page' ? `${HEIGHT - scrolled}px` : undefined} use:follow aria-hidden="true">
    {#if band.effect === 'glint'}<span class="glint"></span>{/if}
    {#if band.effect === 'pulse'}<span class="pulse"></span>{/if}
  </div>
{/if}

<style>
  .band {
    position: relative;
    flex-shrink: 0;
    height: 26px;
    overflow: hidden;
    background-position: 0 100%;
    background-color: var(--surface-2);
    background-image: var(--texture);
    background-size: 32px;
    image-rendering: pixelated;
  }

  .band.gone {
    border-bottom: none;
    box-shadow: none;
  }

  .band.strip {
    height: 6px;
    background-size: 16px;
  }

  /* A calm, slightly darkened block with a clear lower edge: it reads as the page's header, and a
   * page scrolling under it is cut cleanly instead of fading into it. */
  .band {
    border-bottom: 1px solid var(--line-strong);
    box-shadow: 0 4px 10px color-mix(in srgb, black 35%, transparent);
    z-index: 2;
  }

  .band::after {
    content: '';
    position: absolute;
    inset: 0;
    background: color-mix(in srgb, var(--bg) 35%, transparent);
    pointer-events: none;
  }

  /* The strip is thin enough to show the block as it is. */
  .strip::after {
    display: none;
  }

  .strip {
    box-shadow: none;
    border-bottom: none;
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
