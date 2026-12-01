// Text cut off with "…" slides along while you point at it (or its tile has the keyboard focus),
// so the end can be read; then it slides back. Text that fits never moves. The element needs one
// child to move: <span class="title" use:marquee><span>{text}</span></span>. Under reduced motion
// the shared motion rules stop the animation and the full text stays in the tooltip.

/** How far and how long to slide for text that is `overflow` px too wide; null when it fits. */
export function marqueeTiming(overflow: number): { shift: number; seconds: number } | null {
  if (overflow <= 1) return null;
  // About 40 px per second, never hastier than 1.5 s or slower than 8 s for one way.
  const seconds = Math.min(8, Math.max(1.5, overflow / 40));
  return { shift: -Math.ceil(overflow), seconds: Math.round(seconds * 10) / 10 };
}

export function marquee(node: HTMLElement) {
  // Pointing anywhere at the tile or row counts, not only at the text itself.
  const host = (node.closest('button, a, [data-marquee-host]') as HTMLElement | null) ?? node;

  const start = () => {
    const timing = marqueeTiming(node.scrollWidth - node.clientWidth);
    if (!timing) return;
    node.title ||= node.textContent?.trim() ?? '';
    node.style.setProperty('--marquee-shift', `${timing.shift}px`);
    node.style.setProperty('--marquee-time', `${timing.seconds}s`);
    node.classList.add('marquee-on');
  };
  const stop = () => node.classList.remove('marquee-on');

  host.addEventListener('mouseenter', start);
  host.addEventListener('mouseleave', stop);
  host.addEventListener('focusin', start);
  host.addEventListener('focusout', stop);
  return {
    destroy() {
      host.removeEventListener('mouseenter', start);
      host.removeEventListener('mouseleave', stop);
      host.removeEventListener('focusin', start);
      host.removeEventListener('focusout', stop);
    },
  };
}
