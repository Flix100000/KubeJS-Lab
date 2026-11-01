<script lang="ts">
  import FileTree from './FileTree.svelte';
  import { isEditable, type TreeNode } from './tree';

  interface Props {
    nodes: TreeNode[];
    selected: string | null;
    dirty: Set<string>;
    onopen: (path: string) => void;
    depth?: number;
  }

  let { nodes, selected, dirty, onopen, depth = 0 }: Props = $props();

  // The three folders KubeJS reads scripts from start open, everything else closed.
  const OPEN_BY_DEFAULT = new Set(['server_scripts', 'startup_scripts', 'client_scripts']);
  let open = $state<Record<string, boolean>>({});

  const isOpen = (node: TreeNode) => open[node.path] ?? OPEN_BY_DEFAULT.has(node.path);
</script>

<ul class="tree">
  {#each nodes as node (node.path)}
    <li>
      {#if node.dir}
        <button class="row" style:padding-left="{depth * 14 + 8}px" onclick={() => (open[node.path] = !isOpen(node))}>
          <span class="chevron">{isOpen(node) ? '▾' : '▸'}</span>{node.name}
        </button>
        {#if isOpen(node)}
          <FileTree nodes={node.children} {selected} {dirty} {onopen} depth={depth + 1} />
        {/if}
      {:else}
        <button
          class="row"
          class:selected={node.path === selected}
          disabled={!isEditable(node.path)}
          style:padding-left="{depth * 14 + 22}px"
          onclick={() => onopen(node.path)}
        >
          {node.name}{#if dirty.has(node.path)}<span class="dot">●</span>{/if}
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
    display: block;
    width: 100%;
    text-align: left;
    background: none;
    border: none;
    color: var(--text);
    font: inherit;
    padding: 3px 8px;
    cursor: pointer;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .row:hover:not(:disabled) {
    background: var(--hover);
  }
  .row:disabled {
    color: var(--muted);
    cursor: default;
  }
  .selected {
    background: var(--selected);
  }
  .chevron {
    display: inline-block;
    width: 14px;
    color: var(--muted);
  }
  .dot {
    margin-left: 6px;
    color: var(--accent);
    font-size: 10px;
  }
</style>
