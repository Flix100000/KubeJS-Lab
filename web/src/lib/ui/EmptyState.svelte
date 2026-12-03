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
  {#if icon}
    <!-- The item lies on the ground and hops now and then, so an empty page does not look dead. -->
    <span class="dropped">
      <img class="px" src={itemIcon(icon)} alt="" onerror={(ev) => ((ev.currentTarget as HTMLImageElement).style.visibility = 'hidden')} />
      <span class="shadow"></span>
    </span>
  {/if}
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

  .dropped {
    display: flex;
    flex-direction: column;
    align-items: center;
    margin-bottom: 8px;
  }

  img {
    width: 40px;
    height: 40px;
    opacity: 0.9;
    animation: hop 2.8s var(--ease) infinite;
  }

  .shadow {
    width: 28px;
    height: 5px;
    margin-top: 2px;
    border-radius: 50%;
    background: color-mix(in srgb, black 55%, transparent);
    animation: shadow 2.8s var(--ease) infinite;
  }

  @keyframes hop {
    0%,
    70%,
    100% {
      transform: translateY(0);
    }
    80% {
      transform: translateY(-7px);
    }
    90% {
      transform: translateY(0) scaleY(0.92);
    }
  }

  @keyframes shadow {
    0%,
    70%,
    100% {
      transform: scaleX(1);
    }
    80% {
      transform: scaleX(0.7);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    img,
    .shadow {
      animation: none;
    }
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
