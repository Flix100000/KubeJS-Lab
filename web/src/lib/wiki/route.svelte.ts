// Where the app is, kept in the URL hash: `#/wiki/event/ServerEvents.recipes`. That way the back
// button works and a wiki page can be shared as a link (the token never is: it leaves the hash on load).

export type WikiKind = 'home' | 'basics' | 'addon' | 'group' | 'event' | 'binding' | 'recipe' | 'namespace' | 'registry' | 'class' | 'package' | 'search' | 'goal' | 'mods';

export interface Route {
  mode: 'start' | 'build' | 'pack' | 'editor' | 'wiki' | 'recipes' | 'tags' | 'objects' | 'inspect';
  kind: WikiKind;
  id: string;
}

export function parseHash(hash: string): Route {
  // No hash at all (a fresh link) lands on the start page; `#/` is the editor.
  if (hash === '' || /^#\/start\/?$/.test(hash)) return { mode: 'start', kind: 'home', id: '' };
  // `#/build` lists every task; `#/build/<task>` is that task's form as a page.
  const build = hash.match(/^#\/build(?:\/(.+?))?\/?$/);
  if (build) return { mode: 'build', kind: 'home', id: build[1] ? decodeURIComponent(build[1]) : '' };
  if (/^#\/pack\/?$/.test(hash)) return { mode: 'pack', kind: 'home', id: '' };
  // `#/inspect/<id>`: one item, block or entity (opened from the game or from a search).
  const inspect = hash.match(/^#\/inspect\/(.+?)\/?$/);
  if (inspect) return { mode: 'inspect', kind: 'home', id: decodeURIComponent(inspect[1]) };
  // `#/recipes/<recipe type>` opens the browser filtered to one type.
  const recipes = hash.match(/^#\/recipes(?:\/(.+))?\/?$/);
  if (recipes) return { mode: 'recipes', kind: 'home', id: recipes[1] ? decodeURIComponent(recipes[1]) : '' };
  if (/^#\/tags\/?$/.test(hash)) return { mode: 'tags', kind: 'home', id: '' };
  if (/^#\/objects\/?$/.test(hash)) return { mode: 'objects', kind: 'home', id: '' };
  const match = hash.match(/^#\/wiki(?:\/([a-z]+)(?:\/(.*))?)?$/);
  if (!match) return { mode: 'editor', kind: 'home', id: '' };
  return { mode: 'wiki', kind: (match[1] as WikiKind) ?? 'home', id: match[2] ? decodeURIComponent(match[2]) : '' };
}

export const route = $state<Route>(parseHash(location.hash));

addEventListener('hashchange', () => Object.assign(route, parseHash(location.hash)));

/** Where KubeJS itself is explained; this wiki only shows what the pack has. */
export const OFFICIAL_WIKI = 'https://kubejs.com/wiki';

/** The link to a wiki page, for href attributes. */
export function wikiHref(kind: WikiKind, id = ''): string {
  return id ? `#/wiki/${kind}/${encodeURIComponent(id)}` : `#/wiki/${kind}`;
}

export function openWiki(kind: WikiKind = 'home', id = ''): void {
  location.hash = wikiHref(kind, id).slice(1);
}

export function openRecipes(): void {
  location.hash = '#/recipes';
}

/** The link to the recipe browser, filtered to one recipe type when given. */
export function recipesHref(type = ''): string {
  return type ? `#/recipes/${encodeURIComponent(type)}` : '#/recipes';
}

/** The link to the page of one item, block or entity. */
export function inspectHref(id: string): string {
  return `#/inspect/${encodeURIComponent(id)}`;
}

export function openObjects(): void {
  location.hash = '#/objects';
}

export function openTags(): void {
  location.hash = '#/tags';
}

export function openPack(): void {
  location.hash = '#/pack';
}

export function openStart(): void {
  location.hash = '#/start';
}

export function openEditor(): void {
  // Keeps the history entry, so the back button returns to the wiki page.
  location.hash = '#/';
}

/** The link to the task list, or to one task's form page (`recipe:minecraft:smelting`). */
export function buildHref(task = ''): string {
  return task ? `#/build/${encodeURIComponent(task)}` : '#/build';
}

export function openBuild(task = ''): void {
  location.hash = buildHref(task);
}
