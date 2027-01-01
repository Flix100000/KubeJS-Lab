<script lang="ts" module>
  export interface MenuItem {
    label: string;
    action: () => void;
    danger?: boolean;
  }
</script>

<script lang="ts">
  import { onMount } from 'svelte';

  interface Props {
    x: number;
    y: number;
    items: MenuItem[];
    onclose: () => void;
  }

  let { x, y, items, onclose }: Props = $props();
  let menu: HTMLUListElement;

  onMount(() => {
    // Keep the menu on screen when it opens near the right or bottom edge.
    // offsetWidth, not the rect: the menu is still growing in at this moment.
    const left = Math.min(x, window.innerWidth - menu.offsetWidth - 4);
    const top = Math.min(y, window.innerHeight - menu.offsetHeight - 4);
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    // It grows out of the pointer, also when it had to move.
    menu.style.transformOrigin = `${x - left}px ${y - top}px`;
    menu.querySelector('button')?.focus();

    const close = (event: Event) => {
      if (!menu.contains(event.target as Node)) onclose();
    };
    const escape = (event: KeyboardEvent) => event.key === 'Escape' && onclose();
    window.addEventListener('mousedown', close, true);
    window.addEventListener('keydown', escape);
    window.addEventListener('blur', onclose);
    return () => {
      window.removeEventListener('mousedown', close, true);
      window.removeEventListener('keydown', escape);
      window.removeEventListener('blur', onclose);
    };
  });
</script>

<ul class="menu" role="menu" bind:this={menu} style:left="{x}px" style:top="{y}px">
  {#each items as item (item.label)}
    <li role="none">
      <button
        role="menuitem"
        class:danger={item.danger}
        onclick={() => {
          onclose();
          item.action();
        }}
      >
        {item.label}
      </button>
    </li>
  {/each}
</ul>

<style>
  .menu {
    position: fixed;
    z-index: 10;
    list-style: none;
    margin: 0;
    padding: 4px;
    min-width: 180px;
    background: var(--bar);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    box-shadow: var(--shadow-pop);
    animation: pop-in var(--dur-fast) var(--ease);
  }
  button {
    display: block;
    width: 100%;
    text-align: left;
    background: none;
    border-radius: var(--radius);
    padding: 5px 10px;
  }
  button:hover,
  button:focus-visible {
    background: var(--brand-tint);
    outline: none;
  }
  .danger {
    color: var(--error);
  }
</style>
