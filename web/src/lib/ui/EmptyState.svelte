<script lang="ts">
  import type { Snippet } from 'svelte';
  import { itemIcon } from '../icons';

  interface Props {
    icon?: string;
    title: string;
    text?: string;
    children?: Snippet;
  }

  let { icon, title, text, children }: Props = $props();
</script>

<div class="empty">
  {#if icon}<img class="px" src={itemIcon(icon)} alt="" onerror={(ev) => ((ev.currentTarget as HTMLImageElement).style.visibility = 'hidden')} />{/if}
  <p class="title">{title}</p>
  {#if text}<p class="text">{text}</p>{/if}
  {#if children}<div class="actions">{@render children()}</div>{/if}
</div>

<style>
  .empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 40px 20px;
    text-align: center;
    animation: rise-in var(--dur) var(--ease);
  }

  img {
    width: 40px;
    height: 40px;
    opacity: 0.8;
    margin-bottom: 4px;
  }

  p {
    margin: 0;
  }

  .title {
    font-weight: 600;
  }

  .text {
    color: var(--text-muted);
    max-width: 420px;
  }

  .actions {
    margin-top: 10px;
    display: flex;
    gap: 8px;
  }
</style>
