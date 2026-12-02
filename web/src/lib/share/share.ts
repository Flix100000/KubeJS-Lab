// What may go into a shared zip and what a received one would do. Only the folders a pack's author
// owns: scripts, data, assets. Not config/ (it can hold keys and urls), not anything else.

export type ShareStatus = 'new' | 'changed' | 'same' | 'skipped';

export interface ShareEntry {
  path: string;
  /** Skipped files carry why: the path or the type is not one that is shared. */
  status: ShareStatus;
  reason?: 'path' | 'type';
  binary: boolean;
}

export const SHARE_FOLDERS = ['server_scripts', 'client_scripts', 'startup_scripts', 'data', 'assets'] as const;
const TEXT = /\.(js|json|txt|md|mcmeta)$/i;
const BINARY = /\.(png|ogg)$/i;

/** Whether the path is one a share may carry: a clean path under a shared folder, of a known type. */
export function sharePathProblem(path: string): 'path' | 'type' | null {
  const parts = path.split('/');
  if (path.startsWith('/') || path.includes('\\') || path.includes('\0') || parts.some((p) => p === '' || p === '.' || p === '..')) return 'path';
  if (!(SHARE_FOLDERS as readonly string[]).includes(parts[0]) || parts.length < 2) return 'path';
  if (TEXT.test(path)) return null;
  // Pictures and sounds only where the editor keeps them.
  if (BINARY.test(path) && parts[0] === 'assets') return null;
  return 'type';
}

export const isBinaryPath = (path: string) => BINARY.test(path);

const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);

/**
 * What each file of a received zip would do: new, changed (a different file is there), the same, or
 * skipped. `existing` holds the bytes of the files already there (null: not there).
 */
export function classify(files: { path: string; data: Uint8Array }[], existing: (path: string) => Uint8Array | null | undefined): ShareEntry[] {
  return files.map((file) => {
    const problem = sharePathProblem(file.path);
    if (problem) return { path: file.path, status: 'skipped', reason: problem, binary: isBinaryPath(file.path) };
    const there = existing(file.path);
    const status: ShareStatus = !there ? 'new' : same(there, file.data) ? 'same' : 'changed';
    return { path: file.path, status, binary: isBinaryPath(file.path) };
  });
}
