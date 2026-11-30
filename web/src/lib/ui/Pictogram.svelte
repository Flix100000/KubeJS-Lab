<script lang="ts" module>
  /** What a picture stands for when the game has none: a small pixel pictogram per kind. */
  export type PictKind =
    | 'item'
    | 'block'
    | 'fluid'
    | 'entity'
    | 'tag'
    | 'mod'
    | 'recipe'
    | 'loot'
    | 'advancement'
    | 'enchantment'
    | 'effect'
    | 'world'
    | 'sound'
    | 'code'
    | 'book'
    | 'other';

  /** The pictogram for a registry of the picker's "other" tab. */
  export function pictFor(registry: string): PictKind {
    const name = registry.replace(/^minecraft:/, '');
    if (name.includes('enchant')) return 'enchantment';
    if (name.includes('effect') || name.includes('potion')) return 'effect';
    if (name.includes('biome') || name.includes('dimension') || name.includes('worldgen') || name.includes('structure')) return 'world';
    if (name.includes('sound') || name.includes('jukebox')) return 'sound';
    if (name.includes('entity') || name.includes('villager') || name.includes('cat_variant') || name.includes('wolf')) return 'entity';
    if (name.includes('block')) return 'block';
    if (name.includes('item') || name.includes('trim') || name.includes('banner')) return 'item';
    if (name.includes('fluid')) return 'fluid';
    if (name.includes('recipe')) return 'recipe';
    if (name.includes('loot')) return 'loot';
    if (name.includes('advancement')) return 'advancement';
    return 'other';
  }
</script>

<script lang="ts">
  interface Props {
    kind: PictKind;
    /** Pixels per side. */
    size?: number;
  }

  let { kind, size = 24 }: Props = $props();

  // 16×16 pixel art as rectangles [x, y, w, h, colour]: drawn crisp at any size.
  type Px = [number, number, number, number, string];
  const L = 'var(--brand)';
  const M = 'var(--brand-strong)';
  const D = 'var(--brand-deep)';
  const W = '#ece7dc';
  const G = 'var(--ok)';
  const Y = 'var(--warn)';
  const B = '#5b9bd5';
  const ART: Record<PictKind, Px[]> = {
    item: [[7, 2, 2, 2, L], [5, 4, 6, 2, L], [3, 6, 10, 3, M], [5, 9, 6, 2, M], [7, 11, 2, 2, D], [6, 5, 2, 2, W]],
    block: [[3, 3, 10, 3, L], [3, 6, 5, 7, M], [8, 6, 5, 7, D], [5, 4, 2, 1, W]],
    fluid: [[7, 2, 2, 2, B], [6, 4, 4, 2, B], [4, 6, 8, 5, B], [5, 11, 6, 2, '#3d6fa3'], [6, 7, 2, 2, W]],
    entity: [[4, 3, 8, 8, G], [5, 5, 2, 2, '#1f3a2b'], [9, 5, 2, 2, '#1f3a2b'], [6, 8, 4, 1, '#1f3a2b'], [5, 11, 6, 2, '#3f8f6b']],
    tag: [[5, 3, 2, 10, L], [9, 3, 2, 10, L], [3, 5, 10, 2, M], [3, 9, 10, 2, M]],
    mod: [[4, 4, 8, 8, M], [6, 6, 4, 4, W], [7, 7, 2, 2, M], [9, 9, 3, 1, L], [3, 3, 10, 1, L]],
    recipe: [[3, 3, 3, 3, L], [7, 3, 3, 3, L], [11, 3, 2, 3, L], [3, 7, 3, 3, M], [7, 7, 3, 3, M], [11, 7, 2, 3, M], [3, 11, 3, 2, D], [7, 11, 3, 2, D]],
    loot: [[3, 5, 10, 3, '#a0662c'], [3, 8, 10, 5, '#7a4d20'], [7, 7, 2, 3, Y], [3, 4, 10, 1, '#c78a4a']],
    advancement: [[7, 2, 2, 3, Y], [3, 5, 10, 2, Y], [5, 7, 6, 2, Y], [4, 9, 3, 3, '#c9902c'], [9, 9, 3, 3, '#c9902c']],
    enchantment: [[4, 3, 8, 10, M], [5, 4, 6, 8, D], [7, 5, 2, 2, L], [6, 8, 4, 1, L], [10, 2, 2, 2, W], [3, 11, 2, 2, W]],
    effect: [[7, 2, 2, 3, W], [6, 5, 4, 2, W], [4, 7, 8, 6, L], [5, 9, 6, 3, M], [6, 8, 2, 1, W]],
    world: [[4, 3, 8, 3, G], [3, 6, 10, 3, '#8a5a30'], [3, 9, 10, 4, '#5b5b62'], [10, 10, 2, 2, B]],
    sound: [[9, 3, 2, 8, L], [11, 3, 2, 3, L], [5, 9, 5, 4, M], [6, 10, 2, 2, W]],
    code: [[2, 7, 2, 2, L], [4, 5, 2, 2, L], [4, 9, 2, 2, L], [12, 7, 2, 2, L], [10, 5, 2, 2, L], [10, 9, 2, 2, L], [7, 4, 2, 8, M]],
    book: [[3, 3, 10, 10, '#7a4d20'], [5, 4, 7, 8, W], [6, 6, 5, 1, '#a49e93'], [6, 8, 5, 1, '#a49e93'], [3, 3, 2, 10, '#a0662c']],
    other: [[4, 4, 8, 8, M], [6, 6, 4, 4, L], [7, 7, 2, 2, W]],
  };
</script>

<svg class="pict" width={size} height={size} viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
  {#each ART[kind] as [x, y, w, h, fill], i (i)}
    <rect {x} {y} width={w} height={h} {fill} />
  {/each}
</svg>

<style>
  .pict {
    display: block;
    flex-shrink: 0;
  }
</style>
