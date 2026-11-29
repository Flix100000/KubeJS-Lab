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
          <span class="chevron">{isOpen(node) ? '▾' : '▸'}</span>{node.name}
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
  .row:hover {
    background: var(--hover);
  }
  /* Not openable, but still a target for the context menu (delete, move into a folder). */
  .locked {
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
