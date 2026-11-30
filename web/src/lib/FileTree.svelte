<script lang="ts">
  import FileTree from './FileTree.svelte';
  import { isEditable, isPicture, type TreeNode } from './tree';

  interface Props {
    nodes: TreeNode[];
    selected: string | null;
    dirty: Set<string>;
    onopen: (path: string) => void;
    oncontext: (node: TreeNode, event: MouseEvent) => void;
    depth?: number;
  }

  let { nodes, selected, dirty, onopen, oncontext, depth = 0 }: Props = $props();

  const context = (node: TreeNode) => (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    oncontext(node, event);
  };

  // The three folders KubeJS reads scripts from start open, everything else closed.
  const OPEN_BY_DEFAULT = new Set(['server_scripts', 'startup_scripts', 'client_scripts']);
  let open = $state<Record<string, boolean>>({});

  const isOpen = (node: TreeNode) => open[node.path] ?? OPEN_BY_DEFAULT.has(node.path);

  /** The colour mark of a file or folder: which kind of script it is, so the three never mix up. */
  function kindOf(path: string): string {
    const top = path.split('/')[0];
    if (top === 'startup_scripts') return 'startup';
    if (top === 'server_scripts') return 'server';
    if (top === 'client_scripts') return 'client';
    if (top === 'data') return 'data';
    if (top === 'assets') return 'asset';
    return 'other';
  }
</script>

<ul class="tree">
  {#each nodes as node (node.path)}
    <li>
      {#if node.dir}
        <button
          class="row"
          style:padding-left="{depth * 14 + 8}px"
          onclick={() => (open[node.path] = !isOpen(node))}
          oncontextmenu={context(node)}
        >
          <span class="chevron" class:open={isOpen(node)}>▸</span><span class="mark folder {kindOf(node.path)}"></span>{node.name}
        </button>
        {#if isOpen(node)}
          <FileTree nodes={node.children} {selected} {dirty} {onopen} {oncontext} depth={depth + 1} />
        {/if}
      {:else}
        <button
          class="row"
          class:selected={node.path === selected}
          class:locked={!isEditable(node.path) && !isPicture(node.path)}
          style:padding-left="{depth * 14 + 22}px"
          onclick={() => (isEditable(node.path) || isPicture(node.path)) && onopen(node.path)}
          oncontextmenu={context(node)}
        >
          <span class="mark {kindOf(node.path)}"></span>{node.name}{#if dirty.has(node.path)}<span class="dot" title="●">●</span>{/if}
        </button>
      {/if}
    </li>
  {/each}
</ul>

<style>
  .tree {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .row {
    position: relative;
    display: flex;
    align-items: center;
    gap: 7px;
    width: 100%;
    text-align: left;
    background: none;
    border: none;
    border-radius: 0;
    box-shadow: none;
    color: var(--text);
    font: inherit;
    font-weight: 400;
    font-size: 14px;
    padding: 4px 8px;
    cursor: pointer;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    transition: background var(--dur-fast) var(--ease);
  }
  .row:hover:not(:disabled) {
    background: var(--surface-2);
  }
  .row:active:not(:disabled) {
    transform: none;
  }
  /* Not openable, but still a target for the context menu (delete, move into a folder). */
  .locked {
    color: var(--text-faint);
    cursor: default;
  }
  .selected,
  .selected:hover:not(:disabled) {
    background: var(--brand-tint);
  }
  .selected::before {
    content: '';
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 3px;
    background: var(--brand);
    animation: fade-in var(--dur) var(--ease);
  }
  .chevron {
    display: inline-block;
    width: 10px;
    color: var(--text-faint);
    font-size: 11px;
    transition: transform var(--dur-fast) var(--ease);
  }
  .chevron.open {
    transform: rotate(90deg);
  }
  .mark {
    width: 8px;
    height: 8px;
    flex-shrink: 0;
    background: var(--text-faint);
  }
  .mark.folder {
    width: 10px;
    height: 8px;
    clip-path: polygon(0 0, 45% 0, 55% 20%, 100% 20%, 100% 100%, 0 100%);
  }
  .mark.startup {
    background: var(--startup);
  }
  .mark.server {
    background: var(--server);
  }
  .mark.client {
    background: var(--client);
  }
  .mark.data {
    background: var(--warn);
  }
  .mark.asset {
    background: var(--code-number);
  }
  .dot {
    margin-left: auto;
    color: var(--brand);
    font-size: 10px;
  }
</style>
