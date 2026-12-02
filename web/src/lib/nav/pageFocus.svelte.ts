// What a page should show when the search opens it: the recipes of one item, one tag, or a search
// word already typed in. Each page takes its part once when it opens and clears it, so opening the
// page any other way shows everything. Kept out of the address on purpose (no route changes).

export const pageFocus = $state<{
  /** Recipes: follow this item (what makes it); the browser can switch to what uses it. */
  recipeItem: string | null;
  /** Whether that item is followed as a result (what makes it) or an ingredient (what uses it). */
  recipeAs: 'output' | 'input';
  recipeQuery: string;
  /** Tags: select this tag (item registry). */
  tag: string | null;
  tagQuery: string;
  objectQuery: string;
}>({ recipeItem: null, recipeAs: 'output', recipeQuery: '', tag: null, tagQuery: '', objectQuery: '' });
