// Sizes of the code editor's panels, dragged by the player and kept in this browser.

export interface Layout {
  /** File tree width in pixels. */
  aside: number;
  /** Block view share of the editor area in percent (the code takes the rest). */
  blocks: number;
  /** Problems panel height in pixels. */
  problems: number;
  /** Console height in pixels. */
  console: number;
}

export const LAYOUT_DEFAULTS: Layout = { aside: 260, blocks: 60, problems: 180, console: 220 };

/** The range each size may take, so no panel disappears or swallows the rest. */
export const LAYOUT_LIMITS: Record<keyof Layout, [number, number]> = {
  aside: [160, 560],
  blocks: [25, 80],
  problems: [90, 520],
  console: [90, 560],
};

const KEY = 'kjslab.layout';

export function clampLayout(key: keyof Layout, value: number): number {
  const [min, max] = LAYOUT_LIMITS[key];
  return Math.round(Math.min(max, Math.max(min, value)));
}

function read(): Layout {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Layout>;
    const out = { ...LAYOUT_DEFAULTS };
    for (const key of Object.keys(LAYOUT_DEFAULTS) as (keyof Layout)[]) {
      if (typeof stored[key] === 'number' && Number.isFinite(stored[key])) out[key] = clampLayout(key, stored[key]!);
    }
    return out;
  } catch {
    return { ...LAYOUT_DEFAULTS };
  }
}

export const layout = $state<Layout>(read());

export function setLayout(key: keyof Layout, value: number): void {
  layout[key] = clampLayout(key, value);
  try {
    localStorage.setItem(KEY, JSON.stringify(layout));
  } catch {
    // Private window: the sizes last until the page closes.
  }
}
