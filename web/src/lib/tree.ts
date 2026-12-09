import type { FileEntry } from './api';

export interface TreeNode {
  name: string;
  path: string;
  dir: boolean;
  children: TreeNode[];
}

/** Turns the flat list from the server into folders and files, folders first. */
export function buildTree(entries: FileEntry[]): TreeNode[] {
  const root: TreeNode = { name: '', path: '', dir: true, children: [] };
  const byPath = new Map<string, TreeNode>([['', root]]);
  const sorted = [...entries].sort((a, b) => a.path.localeCompare(b.path));
  for (const entry of sorted) {
    const slash = entry.path.lastIndexOf('/');
    const parentPath = slash < 0 ? '' : entry.path.slice(0, slash);
    const node: TreeNode = { name: entry.path.slice(slash + 1), path: entry.path, dir: entry.dir, children: [] };
    byPath.set(entry.path, node);
    (byPath.get(parentPath) ?? root).children.push(node);
  }
  const order = (nodes: TreeNode[]) => {
    nodes.sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name));
    nodes.forEach((node) => order(node.children));
  };
  order(root.children);
  return root.children;
}

export const isEditable = (path: string) => /\.(js|json|txt|md|mcmeta|properties)$/i.test(path);
/** A picture the texture editor can open: a PNG below assets/. */
export const isPicture = (path: string) => /^assets\/.+\.png$/i.test(path);
