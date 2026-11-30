<script lang="ts">
  import { t } from '../i18n.svelte';

  interface Props {
    /** `x`: drag left/right (between columns); `y`: drag up/down (above a bottom panel). */
    direction: 'x' | 'y';
    /** Called while dragging with the pixels moved since the drag began. */
    ondrag: (moved: number) => void;
    /** Called when a drag begins, so the owner can remember the start size. */
    onstart: () => void;
    /** Double click: back to the default size. */
    onreset: () => void;
  }

  let { direction, ondrag, onstart, onreset }: Props = $props();
  let dragging = $state(false);
  let origin = 0;

  function down(event: PointerEvent) {
    if (event.button !== 0) return;
    event.preventDefault();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    origin = direction === 'x' ? event.clientX : event.clientY;
    dragging = true;
    onstart();
  }

  function move(event: PointerEvent) {
    if (!dragging) return;
    ondrag((direction === 'x' ? event.clientX : event.clientY) - origin);
  }

  function up() {
    dragging = false;
  }

  /** Arrow keys move it too, for keyboards. */
  function key(event: KeyboardEvent) {
    const step = event.shiftKey ? 40 : 10;
    const keys = direction === 'x' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
    const i = keys.indexOf(event.key);
    if (i < 0) return;
    event.preventDefault();
    onstart();
    ondrag(i === 0 ? -step : step);
  }
</script>

<!-- A focusable separator: dragged with the pointer or moved with the arrow keys. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
  class="splitter {direction}"
  class:dragging
  role="separator"
  aria-orientation={direction === 'x' ? 'vertical' : 'horizontal'}
  aria-label={t('layout.resize')}
  title={t('layout.resize')}
  tabindex="0"
  onpointerdown={down}
  onpointermove={move}
  onpointerup={up}
  onpointercancel={up}
  ondblclick={onreset}
  onkeydown={key}
></div>
{#if dragging}<div class="shield {direction}"></div>{/if}

<style>
  .splitter {
    position: absolute;
    z-index: 8;
    touch-action: none;
  }

  .splitter.x {
    top: 0;
    bottom: 0;
    width: 9px;
    margin-left: -4px;
    cursor: col-resize;
  }

  .splitter.y {
    left: 0;
    right: 0;
    height: 9px;
    margin-top: -4px;
    cursor: row-resize;
  }

  /* A thin line that lights up purple, thicker while it is dragged. */
  .splitter::after {
    content: '';
    position: absolute;
    background: transparent;
    transition: background var(--dur-fast) var(--ease);
  }

  .splitter.x::after {
    top: 0;
    bottom: 0;
    left: 3px;
    width: 3px;
  }

  .splitter.y::after {
    left: 0;
    right: 0;
    top: 3px;
    height: 3px;
  }

  .splitter:hover::after,
  .splitter:focus-visible::after,
  .splitter.dragging::after {
    background: var(--brand);
  }

  .splitter:focus-visible {
    outline: none;
  }

  /* Over iframes and the editors while dragging, so they do not swallow the pointer. */
  .shield {
    position: fixed;
    inset: 0;
    z-index: 7;
  }

  .shield.x {
    cursor: col-resize;
  }

  .shield.y {
    cursor: row-resize;
  }
</style>
