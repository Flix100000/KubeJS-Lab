// Talks to the mod's web server. The token arrives once in the URL fragment and is kept for the
// tab only, so a bookmark or a shared screenshot of the address bar never carries it.

const TOKEN_KEY = 'kjseditor.token';

export interface FileEntry {
  path: string;
  dir: boolean;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function takeToken(): string | null {
  const match = location.hash.match(/token=([0-9a-f]+)/);
  if (match) {
    sessionStorage.setItem(TOKEN_KEY, match[1]);
    history.replaceState(null, '', location.pathname);
  }
  return sessionStorage.getItem(TOKEN_KEY);
}

const token = takeToken();

export function hasToken(): boolean {
  return token !== null;
}

async function call(method: string, url: string, body?: string): Promise<Response> {
  const response = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}` },
    body,
  });
  if (!response.ok) {
    throw new ApiError(response.status, await response.text());
  }
  return response;
}

const fileUrl = (path: string) => `/api/file?path=${encodeURIComponent(path)}`;

export async function listFiles(): Promise<FileEntry[]> {
  const response = await call('GET', '/api/files');
  return (await response.json()).files;
}

export async function readFile(path: string): Promise<string> {
  return (await call('GET', fileUrl(path))).text();
}

export async function writeFile(path: string, content: string): Promise<void> {
  await call('PUT', fileUrl(path), content);
}

const query = (params: Record<string, string>) => new URLSearchParams(params).toString();

export async function createFile(path: string): Promise<void> {
  await call('POST', `/api/file?${query({ path })}`);
}

export async function createFolder(path: string): Promise<void> {
  await call('POST', `/api/folder?${query({ path })}`);
}

export async function move(from: string, to: string): Promise<void> {
  await call('POST', `/api/move?${query({ from, to })}`);
}

/** Moves a file or folder to the trash outside kubejs/. */
export async function deleteEntry(path: string): Promise<void> {
  await call('DELETE', `/api/entry?${query({ path })}`);
}

export interface Version {
  id: string;
  /** Epoch milliseconds when this version was replaced by a newer save. */
  time: number;
  size: number;
}

/** Earlier versions of a file, newest first. */
export async function listVersions(path: string): Promise<Version[]> {
  const response = await call('GET', `/api/history?${query({ path })}`);
  return (await response.json()).versions;
}

export async function readVersion(path: string, id: string): Promise<string> {
  return (await call('GET', `/api/history/version?${query({ path, id })}`)).text();
}

export interface TrashEntry {
  id: string;
  /** Where it was deleted from, relative to kubejs/. */
  path: string;
  dir: boolean;
  time: number;
}

/** Newest first. */
export async function listTrash(): Promise<TrashEntry[]> {
  const response = await call('GET', '/api/trash');
  return (await response.json()).entries;
}

/** Restores to the original path, or to `to`. Resolves with the path it ended up at. */
export async function restoreFromTrash(id: string, to?: string): Promise<string> {
  const params: Record<string, string> = { id };
  if (to) params.to = to;
  const response = await call('POST', `/api/trash/restore?${query(params)}`);
  return (await response.json()).path;
}

export async function reload(): Promise<void> {
  await call('POST', '/api/reload');
}
