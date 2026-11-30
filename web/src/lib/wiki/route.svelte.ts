// Where the app is, kept in the URL hash: `#/wiki/event/ServerEvents.recipes`. That way the back
// button works and a wiki page can be shared as a link (the token never is: it leaves the hash on load).

export type WikiKind = 'home' | 'basics' | 'addon' | 'group' | 'event' | 'binding' | 'recipe' | 'namespace' | 'registry' | 'class' | 'package' | 'search';

export interface Route {
  mode: 'start' | 'pack' | 'editor' | 'wiki' | 'recipes' | 'tags' | 'objects';
  kind: WikiKind;
  id: string;
}

function parse(hash: string): Route {
  // No hash at all (a fresh link) lands on the start page; `#/` is the editor.
  if (hash === '' || /^#\/start\/?$/.test(hash)) return { mode: 'start', kind: 'home', id: '' };
  if (/^#\/pack\/?$/.test(hash)) return { mode: 'pack', kind: 'home', id: '' };
  // `#/recipes/<recipe type>` opens the browser filtered to one type.
  const recipes = hash.match(/^#\/recipes(?:\/(.+))?\/?$/);
  if (recipes) return { mode: 'recipes', kind: 'home', id: recipes[1] ? decodeURIComponent(recipes[1]) : '' };
  if (/^#\/tags\/?$/.test(hash)) return { mode: 'tags', kind: 'home', id: '' };
  if (/^#\/objects\/?$/.test(hash)) return { mode: 'objects', kind: 'home', id: '' };
  const match = hash.match(/^#\/wiki(?:\/([a-z]+)(?:\/(.*))?)?$/);
  if (!match) return { mode: 'editor', kind: 'home', id: '' };
  return { mode: 'wiki', kind: (match[1] as WikiKind) ?? 'home', id: match[2] ? decodeURIComponent(match[2]) : '' };
}

export const route = $state<Route>(parse(location.hash));

addEventListener('hashchange', () => Object.assign(route, parse(location.hash)));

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
