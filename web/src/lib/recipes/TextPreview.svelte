<script lang="ts" module>
  /** Minecraft's text colours, as the game draws them. */
  export const MC_COLORS: Record<string, string> = {
    black: '#000000',
    dark_blue: '#0000aa',
    dark_green: '#00aa00',
    dark_aqua: '#00aaaa',
    dark_red: '#aa0000',
    dark_purple: '#aa00aa',
    gold: '#ffaa00',
    gray: '#aaaaaa',
    dark_gray: '#555555',
    blue: '#5555ff',
    green: '#55ff55',
    aqua: '#55ffff',
    red: '#ff5555',
    light_purple: '#ff55ff',
    yellow: '#ffff55',
    white: '#ffffff',
  };
</script>

<script lang="ts">
  // A tooltip box like the game's: the name line, then the other lines.
  import type { StyledText } from './components';

  interface Props {
    lines: { text: StyledText; fallbackColor?: string; italicByDefault?: boolean }[];
  }

  let { lines }: Props = $props();
</script>

<div class="tooltip" aria-hidden="true">
  {#each lines as line, i (i)}
    <div
      class="line"
      style:color={(line.text.color && (MC_COLORS[line.text.color] ?? line.text.color)) || line.fallbackColor || '#ffffff'}
      style:font-style={(line.text.italic ?? line.italicByDefault) ? 'italic' : 'normal'}
      style:font-weight={line.text.bold ? 'bold' : 'normal'}
    >
      {line.text.text || ' '}
    </div>
  {/each}
</div>

<style>
  .tooltip {
    display: inline-flex;
    flex-direction: column;
    gap: 1px;
    min-width: 140px;
    padding: 4px 6px;
    background: rgba(16, 0, 16, 0.94);
    border: 2px solid #28007f;
    border-radius: var(--radius);
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    font-size: 13px;
    line-height: 1.35;
    text-shadow: 1px 1px 0 rgba(0, 0, 0, 0.6);
  }
  .line {
    white-space: pre-wrap;
  }
</style>
