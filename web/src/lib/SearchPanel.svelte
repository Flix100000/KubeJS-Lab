<script lang="ts">
  import { ApiError, replaceInFiles, searchFiles, type SearchMatch, type SearchOptions } from './api';
  import { t } from './i18n.svelte';

  interface Props {
    /** Opens a hit with its text selected. */
    onopen: (match: SearchMatch) => void;
    /** Whether the player may change this file. */
    canWrite: (path: string) => boolean;
    /** Open files with unsaved changes: a replace leaves them alone rather than overwrite them. */
    dirty: Set<string>;
    /** Asks before replacing; resolves true to go ahead. */
    confirm: (count: number, files: number, skipped: string[]) => Promise<boolean>;
    onreplaced: (files: { path: string; count: number; hash: string }[]) => void;
    onerror: (error: unknown) => void;
  }

  let { onopen, canWrite, dirty, confirm, onreplaced, onerror }: Props = $props();

  let query = $state('');
  let replacement = $state('');
  let regex = $state(false);
  let caseSensitive = $state(false);
  let wholeWord = $state(false);
  let showReplace = $state(false);
  let matches = $state<SearchMatch[]>([]);
  let truncated = $state(false);
  let searched = $state(false);
  let invalid = $state<string | null>(null);
  let busy = $state(false);
  let collapsed = $state<Record<string, boolean>>({});

  const options = (): SearchOptions => ({ query, regex, caseSensitive, wholeWord });

  // Searches as you type, after a short pause, and again when an option changes.
  let timer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const current = options();
    clearTimeout(timer);
    if (!current.query) {
      matches = [];
      searched = false;
      invalid = null;
      return;
    }
    timer = setTimeout(() => run(current), 300);
  });

  async function run(current: SearchOptions) {
    try {
      const result = await searchFiles(current);
      // Only the newest search counts.
      if (current.query !== query || current.regex !== regex || current.caseSensitive !== caseSensitive || current.wholeWord !== wholeWord) return;
      matches = result.matches;
      truncated = result.truncated;
      invalid = null;
      searched = true;
    } catch (error) {
      if (error instanceof ApiError && error.status === 400) invalid = error.message;
      else onerror(error);
    }
  }

  const byFile = $derived.by(() => {
    const groups = new Map<string, SearchMatch[]>();
    for (const match of matches) {
      const list = groups.get(match.path) ?? [];
      list.push(match);
      groups.set(match.path, list);
    }
    return [...groups.entries()];
  });

  /** Files a replace may touch: writable, without unsaved changes in the editor. */
  const replaceable = $derived(byFile.filter(([path]) => canWrite(path) && !dirty.has(path)));
  const skipped = $derived(byFile.filter(([path]) => !canWrite(path) || dirty.has(path)).map(([path]) => path));

  async function replaceAll() {
    if (busy || replaceable.length === 0) return;
    const count = replaceable.reduce((sum, [, list]) => sum + list.length, 0);
    if (!(await confirm(count, replaceable.length, skipped))) return;
    busy = true;
    try {
      const done = await replaceInFiles({ ...options(), replacement, paths: replaceable.map(([path]) => path) });
      onreplaced(done);
      await run(options());
    } catch (error) {
      onerror(error);
    } finally {
      busy = false;
    }
  }

  /** The line with the hit highlighted, trimmed so the hit stays in view. */
  function preview(match: SearchMatch) {
    const start = match.column - 1;
    const from = Math.max(0, start - 24);
    return {
      before: (from > 0 ? '…' : '') + match.text.slice(from, start).trimStart(),
      hit: match.text.slice(start, start + match.length),
      after: match.text.slice(start + match.length, start + match.length + 80),
    };
  }
</script>

<div class="search">
  <div class="fields">
    <button class="icon toggle" onclick={() => (showReplace = !showReplace)} title={t('search.toggleReplace')} aria-label={t('search.toggleReplace')} aria-expanded={showReplace}>
      {showReplace ? '▾' : '▸'}
    </button>
    <div class="inputs">
      <div class="row">
        <input bind:value={query} placeholder={t('search.placeholder')} aria-label={t('search.placeholder')} spellcheck="false" class:bad={invalid !== null} />
        <button class="opt" class:on={caseSensitive} aria-pressed={caseSensitive} onclick={() => (caseSensitive = !caseSensitive)} title={t('search.case')}>Aa</button>
        <button class="opt" class:on={wholeWord} aria-pressed={wholeWord} onclick={() => (wholeWord = !wholeWord)} title={t('search.word')}>ab</button>
        <button class="opt" class:on={regex} aria-pressed={regex} onclick={() => (regex = !regex)} title={t('search.regex')}>.*</button>
      </div>
      {#if showReplace}
        <div class="row">
          <input bind:value={replacement} placeholder={t('search.replacePlaceholder')} aria-label={t('search.replacePlaceholder')} spellcheck="false" />
          <button class="opt wide" onclick={replaceAll} disabled={busy || replaceable.length === 0 || !query} title={t('search.replaceAll')}>
            {t('search.replaceAll')}
          </button>
        </div>
      {/if}
    </div>
  </div>

  {#if invalid}
    <p class="note bad">{invalid}</p>
  {:else if searched}
    <p class="note">
      {t('search.summary', { count: String(matches.length), files: String(byFile.length) })}{truncated ? ` ${t('search.truncated')}` : ''}
    </p>
  {/if}

  <ul class="results">
    {#each byFile as [path, list] (path)}
      <li>
        <button class="file" onclick={() => (collapsed[path] = !collapsed[path])}>
          <span class="arrow">{collapsed[path] ? '▸' : '▾'}</span>
          <span class="path">{path}</span>
          <span class="count">{list.length}</span>
        </button>
        {#if !collapsed[path]}
          <ul>
            {#each list as match, i (i)}
              {@const p = preview(match)}
              <li>
                <button class="hit" onclick={() => onopen(match)} title={`${path}:${match.line}`}>
                  <span class="line">{match.line}</span>
                  <span class="text">{p.before}<mark>{p.hit}</mark>{p.after}</span>
                </button>
              </li>
            {/each}
          </ul>
        {/if}
      </li>
    {/each}
  </ul>
</div>

<style>
  .search {
    display: flex;
    flex-direction: column;
    min-height: 0;
    padding: 0 8px 8px;
  }
  .fields {
    display: flex;
    gap: 2px;
  }
  .toggle {
    align-self: flex-start;
    margin-top: 3px;
    padding: 2px 4px;
  }
  .inputs {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
  .row {
    display: flex;
    gap: 2px;
    align-items: center;
  }
  input {
    flex: 1;
    min-width: 0;
    font: inherit;
    font-size: 13px;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 4px 6px;
  }
  input:focus {
    outline: 1px solid var(--brand);
  }
  input.bad {
    border-color: var(--error);
  }
  .opt {
    padding: 2px 5px;
    font-size: 12px;
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    background: none;
    color: var(--text-muted);
    border: 1px solid transparent;
  }
  .opt.on {
    color: var(--text);
    border-color: var(--brand);
    background: var(--brand-tint);
  }
  .opt.wide {
    font-family: inherit;
    background: var(--brand-strong);
    color: var(--text);
  }
  .note {
    margin: 6px 0 4px;
    font-size: 13px;
    color: var(--text-muted);
  }
  .note.bad {
    color: var(--error);
  }
  .results,
  .results ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .file,
  .hit {
    display: flex;
    gap: 6px;
    align-items: baseline;
    width: 100%;
    padding: 2px 4px;
    background: none;
    border-radius: 0;
    text-align: left;
    font-size: 13px;
      transition: background var(--dur-fast) var(--ease), box-shadow var(--dur-fast) var(--ease), transform var(--dur-fast) var(--ease);
  }
  .file:hover,
  .hit:hover {
    background: var(--surface-2);
  }
  .arrow {
    color: var(--text-muted);
    width: 10px;
  }
  .path {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .count {
    color: var(--text-muted);
    font-size: 12px;
  }
  .hit {
    padding-left: 18px;
  }
  .line {
    color: var(--text-muted);
    min-width: 24px;
    text-align: right;
    flex: none;
  }
  .text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
  }
  mark {
    background: var(--warn-tint);
    color: var(--text);
    outline: 1px solid var(--warn);
  }
</style>
