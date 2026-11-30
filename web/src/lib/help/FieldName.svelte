<script lang="ts">
  /**
   * A form field's name: the readable one, with the name the code uses small below it, so
   * beginners read "Stack size" and the script writer still finds `maxStackSize`.
   */
  let { friendly, code }: { friendly: string | null; code: string } = $props();
</script>

{#if friendly}
  <span class="names" title={code}>
    <span class="friendly">{friendly}</span>
    <code class="code">{code}</code>
  </span>
{:else}
  <code class="only-code">{code}</code>
{/if}

<style>
  .names {
    display: flex;
    flex-direction: column;
    min-width: 0;
    line-height: 1.25;
  }
  .friendly {
    font-family: system-ui, sans-serif;
    font-size: 14px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .code,
  .only-code {
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .code {
    font-size: 12px;
    font-weight: normal;
    color: var(--text-muted);
  }
  .only-code {
    font-size: 13px;
  }
</style>
