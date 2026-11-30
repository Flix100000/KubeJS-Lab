<script lang="ts">
  interface Props {
    title: string;
    lines?: string[];
    /** The blue last line, like the mod name in Minecraft tooltips. */
    note?: string;
  }

  let { title, lines = [], note }: Props = $props();
</script>

<span class="tip" role="tooltip">
  <span class="title">{title}</span>
  {#each lines as line, i (i)}<span class="line">{line}</span>{/each}
  {#if note}<span class="note">{note}</span>{/if}
</span>

<style>
  .tip {
    display: flex;
    flex-direction: column;
    gap: 1px;
    padding: 5px 8px 6px;
    background: var(--tip-bg);
    border: 2px solid var(--tip-border);
    outline: 1px solid var(--tip-bg);
    font: 15px/1.3 var(--font-pixel);
    color: var(--tip-text);
    white-space: nowrap;
    pointer-events: none;
    animation: fade-in var(--dur-fast) var(--ease);
  }

  .line {
    color: var(--tip-line);
    font-size: 13px;
  }

  .note {
    color: var(--tip-note);
    font-size: 13px;
  }
</style>
