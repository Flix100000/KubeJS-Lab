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

export async function reload(): Promise<void> {
  await call('POST', '/api/reload');
}
