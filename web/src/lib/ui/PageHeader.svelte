<script lang="ts">
  import type { Snippet } from 'svelte';
  import { itemIcon } from '../icons';

  interface Props {
    icon?: string;
    title: string;
    /** One sentence: what this page is for. */
    text: string;
    /** Actions on the right. */
    children?: Snippet;
  }

  let { icon, title, text, children }: Props = $props();
</script>

<header class="page-header">
  {#if icon}<img class="px icon" src={itemIcon(icon)} alt="" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')} />{/if}
  <div class="words">
    <h1 class="pixel">{title}</h1>
    <p>{text}</p>
  </div>
  {#if children}<div class="actions">{@render children()}</div>{/if}
</header>

<style>
  .page-header {
    display: flex;
    align-items: center;
    gap: 14px;
    margin-bottom: 18px;
    animation: rise-in var(--dur) var(--ease);
  }

  .icon {
    width: 40px;
    height: 40px;
    flex-shrink: 0;
  }

  .words {
    min-width: 0;
    flex: 1;
  }

  h1 {
    margin: 0;
    font-size: 26px;
    line-height: 1.15;
  }

  p {
    margin: 2px 0 0;
    color: var(--text-muted);
  }

  .actions {
    display: flex;
    gap: 8px;
    align-items: center;
    flex-wrap: wrap;
  }
</style>
