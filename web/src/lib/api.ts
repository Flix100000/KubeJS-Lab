// Talks to the mod's web server. The token arrives once in the URL fragment and is kept for the
// tab only, so a bookmark or a shared screenshot of the address bar never carries it.

import type { Me } from './permissions';

const TOKEN_KEY = 'kjslab.token';

export interface FileEntry {
  path: string;
  dir: boolean;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** A request that got no answer at all: the game (or its web server) is not there. */
export class OfflineError extends Error {}

/**
 * Whether an error means "the game cannot be reached". A bug in the page (a plain TypeError) is not
 * one: showing it as "offline" would hide the real message.
 */
export function isOffline(error: unknown): boolean {
  return error instanceof OfflineError || (error instanceof ApiError && [502, 503, 504].includes(error.status));
}

function takeToken(): string | null {
  const match = location.hash.match(/token=([0-9a-f]+)/);
  if (match) {
    sessionStorage.setItem(TOKEN_KEY, match[1]);
    // `&go=<page>` (from the game's inspector key) lands on that page; the token never stays.
    const go = location.hash.match(/[&?]go=([^&]+)/);
    history.replaceState(null, '', location.pathname + (go ? `#${decodeURIComponent(go[1]).replace(/^#/, '')}` : ''));
  }
  return sessionStorage.getItem(TOKEN_KEY);
}

const token = takeToken();

// A new link pasted into this same tab only changes the part after `#`, which loads nothing: start
// over so the new token is taken (an expired one would otherwise stay in use).
if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    if (/token=[0-9a-f]+/.test(location.hash)) location.reload();
  });
}

export function hasToken(): boolean {
  return token !== null;
}

async function call(method: string, url: string, body?: BodyInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: { Authorization: `Bearer ${token}` },
      body,
    });
  } catch (error) {
    throw new OfflineError(error instanceof Error ? error.message : String(error));
  }
  if (!response.ok) {
    throw new ApiError(response.status, await response.text());
  }
  return response;
}

const fileUrl = (path: string) => `/api/file?path=${encodeURIComponent(path)}`;

/** Who the token belongs to and what they may do. */
export async function getMe(): Promise<Me> {
  return (await call('GET', '/api/me')).json();
}

export async function listFiles(): Promise<FileEntry[]> {
  const response = await call('GET', '/api/files');
  return (await response.json()).files;
}

/** The expected hash of a file that must not exist yet, and the hash reported for a missing one. */
export const MISSING = 'none';
const HASH_HEADER = 'X-File-Hash';

export interface FileContent {
  content: string;
  /** Hash of the bytes on disk, handed back on the next save so the server can spot changes. */
  hash: string;
}

export async function readFile(path: string): Promise<FileContent> {
  const response = await call('GET', fileUrl(path));
  return { content: await response.text(), hash: response.headers.get(HASH_HEADER) ?? '' };
}

/**
 * Saves a file. With `expected`, the server refuses (status 412) if the file on disk no longer
 * has that hash. Resolves with the hash of the saved content.
 */
export async function writeFile(path: string, content: string, expected?: string): Promise<string> {
  const url = expected === undefined ? fileUrl(path) : `${fileUrl(path)}&${query({ expected })}`;
  const response = await call('PUT', url, content);
  return response.headers.get(HASH_HEADER) ?? '';
}

/** Current hash per file, MISSING for files that are gone. */
export async function fileHashes(paths: string[]): Promise<Record<string, string>> {
  const response = await call('POST', '/api/hashes', JSON.stringify({ paths }));
  return (await response.json()).hashes;
}

const query = (params: Record<string, string>) => new URLSearchParams(params).toString();

/** Creates a file, empty or with a first content (e.g. a template). Never replaces one. */
export async function createFile(path: string, content = ''): Promise<void> {
  await call('POST', `/api/file?${query({ path })}`, content || undefined);
}

export interface SearchOptions {
  query: string;
  regex: boolean;
  caseSensitive: boolean;
  wholeWord: boolean;
}

export interface SearchMatch {
  path: string;
  /** 1-based. */
  line: number;
  /** 1-based, in `text`. */
  column: number;
  length: number;
  text: string;
}

/** Every editable file in kubejs/, line by line. */
export async function searchFiles(options: SearchOptions): Promise<{ matches: SearchMatch[]; files: number; truncated: boolean }> {
  return (await call('POST', '/api/search', JSON.stringify(options))).json();
}

/**
 * Replaces in the given files on the server, each saved with a version in its history.
 * $1 in a regex replacement refers to a group, as in JavaScript.
 */
export async function replaceInFiles(
  options: SearchOptions & { replacement: string; paths: string[] },
): Promise<{ path: string; count: number; hash: string }[]> {
  return (await (await call('POST', '/api/replace', JSON.stringify(options))).json()).files;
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

/** A syntax problem Rhino found without running the script. Line and column start at 1. */
export interface SyntaxProblem {
  severity: 'error' | 'warning';
  line: number;
  /** 0 if unknown. */
  column: number;
  message: string;
}

/** Parses a script with KubeJS' engine. Only .js files are checked; others come back clean. */
export async function checkScript(path: string, text: string): Promise<SyntaxProblem[]> {
  const response = await call('POST', `/api/check?${query({ path })}`, text);
  return (await response.json()).problems;
}

/** Which of these Java classes KubeJS' class filter refuses to scripts of this type. */
export async function classFilterDenied(type: 'startup' | 'server' | 'client', names: string[]): Promise<string[]> {
  const response = await call('POST', '/api/class-filter', JSON.stringify({ type, names }));
  return (await response.json()).denied;
}

export interface AuditEntry {
  time: string;
  who: string;
  player: string;
  action: string;
  detail: string;
}

/** The newest entries of the audit log, oldest first. */
export async function getAudit(limit = 300): Promise<AuditEntry[]> {
  return (await (await call('GET', `/api/audit?${query({ limit: String(limit) })}`)).json()).entries;
}

/** Tells the server which file this editor has open; answers which files others have open. */
export async function reportPresence(path: string | null): Promise<Record<string, string[]>> {
  const response = await call('POST', '/api/presence', JSON.stringify({ path }));
  return (await response.json()).others;
}

export interface GameFileEntry {
  path: string;
  size: number;
  modified: number;
}

/** The game's own configs and logs the player may read (not kubejs/ itself). */
export async function listGameFiles(): Promise<GameFileEntry[]> {
  return (await (await call('GET', '/api/gamefiles')).json()).files;
}

/** One of them as text; `cut` when only the end of a long file came. */
export async function readGameFile(path: string): Promise<{ text: string; cut: boolean }> {
  const response = await call('GET', `/api/gamefile?${query({ path })}`);
  return { text: await response.text(), cut: response.headers.get('X-Truncated') === 'true' };
}

/** An error or warning KubeJS reported while loading scripts. */
export interface ScriptProblem {
  type: 'startup' | 'server' | 'client';
  severity: 'error' | 'warning';
  /** The script relative to kubejs/, or null if KubeJS did not say which. */
  path: string | null;
  /** Where KubeJS says it happened, e.g. "main.js#4". */
  source: string;
  /** 0 if unknown. */
  line: number;
  message: string;
  time: number;
}

export async function listProblems(): Promise<ScriptProblem[]> {
  const response = await call('GET', '/api/problems');
  return (await response.json()).problems;
}

/**
 * A part of the dump, e.g. `meta` or `registry?name=minecraft:item`. The server sends an ETag, so
 * the browser keeps its copy and only checks whether it is still current.
 */
export async function getDump<T>(part: string): Promise<T> {
  return (await call('GET', `/api/dump/${part}`)).json();
}

/** A loot table as the game has it loaded, as data pack JSON. */
export async function getLootTable(id: string): Promise<string> {
  return (await call('GET', `/api/dump/loot?${query({ id })}`)).text();
}

/** Runs a command in the game as the player using the editor; what it answered comes back. */
export async function runCommand(command: string): Promise<{ ok: boolean; lines: string[] }> {
  return (await call('POST', '/api/command', JSON.stringify({ command }))).json();
}

/** Values from the server's config file, shown read-only in the settings. */
export interface ServerSettings {
  historyKeepVersions: number;
  historyKeepDays: number;
  trashKeepDays: number;
  auditMaxKb: number;
  webPort: number;
}

export async function getServerSettings(): Promise<ServerSettings> {
  return (await call('GET', '/api/settings/server')).json();
}

/** A recipe as the game has it loaded (data pack, mod or script), as data pack JSON. */
export async function getRecipeJson(id: string): Promise<string> {
  return (await call('GET', `/api/dump/recipe?${query({ id })}`)).text();
}

export interface LootSimulation {
  rolls: number;
  block?: string;
  entity?: string;
  tool: string;
  byPlayer: boolean;
  /** Most likely first. `average` = items per roll, `chance` = share of rolls with at least one. */
  drops: { id: string; total: number; average: number; chance: number; min: number; max: number }[];
  /** Share of rolls that dropped nothing. */
  nothing: number;
}

/** Rolls a loot table many times on the server: a loaded one by id, or one given as JSON. */
export async function simulateLoot(request: {
  id?: string;
  json?: string;
  rolls: number;
  tool?: string;
  enchantments?: Record<string, number>;
  block?: string;
  entity?: string;
  byPlayer?: boolean;
  luck?: number;
}): Promise<LootSimulation> {
  return (await call('POST', '/api/loot/simulate', JSON.stringify(request))).json();
}

/** TypeScript declarations for one kind of script, generated by the server from the running game. */
export async function getTypings(type: 'startup' | 'server' | 'client'): Promise<string> {
  return (await call('GET', `/api/dump/typings?type=${type}`)).text();
}

/** A picture below kubejs/assets/, or null if there is none yet. */
export async function readAsset(path: string): Promise<Blob | null> {
  try {
    return await (await call('GET', `/api/asset?${query({ path })}`)).blob();
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

/** Saves a PNG below kubejs/assets/; the server keeps the old one in the history. */
export async function writeAsset(path: string, png: Blob): Promise<void> {
  await call('PUT', `/api/asset?${query({ path })}`, png);
}

export { textureUrl, itemIcon, blockIcon, entityIcon, spawnEggIcon } from './icons';

/**
 * Reloads data and server scripts like /reload (or with `server-scripts` only the scripts, quicker),
 * waits for it, and returns what KubeJS found.
 */
export async function reload(scope?: 'server-scripts'): Promise<ScriptProblem[]> {
  const response = await call('POST', scope ? `/api/reload?scope=${scope}` : '/api/reload');
  return (await response.json()).problems;
}

/** The player's own editor settings as kept on the server: storage key → stored text. */
export async function getPrefs(): Promise<Record<string, string>> {
  return (await call('GET', '/api/prefs')).json();
}

export async function putPrefs(prefs: Record<string, string>): Promise<void> {
  await call('PUT', '/api/prefs', JSON.stringify(prefs));
}
