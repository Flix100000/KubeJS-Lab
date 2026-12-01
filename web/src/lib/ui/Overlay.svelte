<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    label: string;
    onclose: () => void;
    /** `wide` for forms and previews, `full` for the near-fullscreen ones. */
    size?: 'normal' | 'wide' | 'full';
    children: Snippet;
  }

  let { label, onclose, size = 'normal', children }: Props = $props();
  let panel: HTMLDivElement | undefined = $state();

  // Take the focus from whatever opened it (often the code editor), after the opening click.
  $effect(() => {
    const timer = setTimeout(() => {
      if (panel && !panel.contains(document.activeElement)) panel.focus();
    });
    return () => clearTimeout(timer);
  });

  /** Tab stays inside the panel. */
  function trap(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onclose();
      return;
    }
    if (event.key !== 'Tab' || !panel) return;
    const focusable = [...panel.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(
      (el) => !el.hasAttribute('disabled') && el.offsetParent !== null,
    );
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="backdrop" onmousedown={onclose} onkeydown={trap}>
  <div
    class="panel {size}"
    role="dialog"
    aria-modal="true"
    aria-label={label}
    tabindex="-1"
    bind:this={panel}
    onmousedown={(event) => event.stopPropagation()}
  >
    {@render children()}
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    /* Below what a form opens on top of itself: the picker (30), the texture editor (27), the
       change preview (45). Above the app menu (20). */
    z-index: 25;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    background: rgba(8, 6, 12, 0.62);
    animation: fade-in var(--dur) var(--ease);
  }

  .panel {
    display: flex;
    flex-direction: column;
    width: min(460px, 100%);
    max-height: 100%;
    background: var(--bg);
    border: 1px solid var(--line-strong);
    box-shadow:
      0 -3px 0 var(--brand-strong),
      var(--shadow-pop);
    outline: none;
    animation: pop-in var(--dur) var(--ease);
  }

  .panel.wide {
    width: min(860px, 100%);
  }

  .panel.full {
    width: min(1280px, 100%);
    height: 100%;
  }
</style>
