<script lang="ts">
  // The wiki's front door: what can be done in this pack. The search leads, then the goals, then
  // the mods that bring something to scripts.
  import { t } from '../../i18n.svelte';
  import { loaderName, targetOf } from '../../target';
  import { itemIcon } from '../../icons';
  import type { Meta } from '../data';
  import { GOALS, goalText, goalTitle } from '../goals';
  import { wikiQuery } from '../query.svelte';
  import { wikiHref } from '../route.svelte';
  import type { WikiHit } from '../search';
  import SearchResults from '../SearchResults.svelte';

  interface Props {
    meta: Meta | null;
    /** Mods with something for scripts, and how many things they bring. */
    mods: { id: string; name: string; count: number }[];
    results: WikiHit[];
  }

  let { meta, mods, results }: Props = $props();

  /** Enough pills to see what is there; the rest is one click away. */
  const SHOWN_MODS = 12;
  /** A goal's text, up to its first sentence: the list shows one line each. */
  const firstSentence = (text: string) => text.match(/^.*?[.!?](\s|$)/)?.[0].trim() ?? text;
</script>

<div class="wiki-page home">
  <h1>{t('wiki.home.title')}</h1>
  {#if meta}
    <p class="subtitle">Minecraft {meta.minecraft} · {meta.loaderVersion ?? loaderName(targetOf(meta))} · KubeJS {meta.kubejs}</p>
  {/if}

  <!-- svelte-ignore a11y_autofocus -->
  <input class="big-search" type="search" bind:value={wikiQuery.text} placeholder={t('wiki.home.search')} aria-label={t('wiki.search')} autofocus />
  <p class="hint">{t('wiki.home.searchHint')}</p>

  {#if wikiQuery.text.trim()}
    <SearchResults hits={results} large />
  {:else}
    <h2>{t('wiki.nav.goals')}</h2>
    <ul class="goals">
      {#each GOALS as goal (goal.id)}
        <li>
          <a href={wikiHref('goal', goal.id)}>
            <img class="px" src={itemIcon(goal.icon)} alt="" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')} />
            <span class="text">
              <b>{goalTitle(goal.id)}</b>
              <small>{firstSentence(goalText(goal.id))}</small>
            </span>
            <span class="go">{t('wiki.home.open')} →</span>
          </a>
        </li>
      {/each}
    </ul>

    {#if mods.length}
      <h2>{t('wiki.home.mods')}</h2>
      <div class="mods">
        {#each mods.slice(0, SHOWN_MODS) as mod (mod.id)}
          <a class="pill" href={wikiHref('addon', mod.id)}>{mod.name}{#if mod.count}<i>{mod.count}</i>{/if}</a>
        {/each}
        {#if mods.length > SHOWN_MODS}
          <a class="pill more" href={wikiHref('mods')}>{t('wiki.home.more', { count: String(mods.length - SHOWN_MODS) })}</a>
        {/if}
      </div>
    {/if}
  {/if}
</div>

<style>
  .home {
    max-width: 900px;
  }
  .big-search {
    box-sizing: border-box;
    width: 100%;
    margin-top: 14px;
    padding: 10px 12px;
    font-size: 16px;
    border-color: var(--brand);
  }
  .hint {
    margin: 4px 0 18px;
    font-size: 13px;
    color: var(--text-faint);
  }
  .goals {
    margin: 0;
    padding: 0;
    list-style: none;
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    overflow: hidden;
  }
  .goals li + li {
    border-top: 1px solid var(--line);
  }
  .goals a {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 9px 14px;
    background: var(--surface);
    color: var(--text);
    text-decoration: none;
    transition: background var(--dur-fast) var(--ease);
  }
  .goals a:hover {
    background: var(--surface-2);
  }
  .text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .text small {
    color: var(--text-muted);
    font-size: 13px;
  }
  .go {
    margin-left: auto;
    flex: none;
    color: var(--brand);
    font-size: 13.5px;
  }
  .px {
    width: 28px;
    height: 28px;
    image-rendering: pixelated;
    flex: none;
  }
  .mods {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .pill {
    padding: 4px 10px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    color: var(--text);
    font-size: 13.5px;
    text-decoration: none;
  }
  .pill:hover {
    background: var(--surface-2);
  }
  .pill i {
    margin-left: 6px;
    font-style: normal;
    font-size: 12px;
    color: var(--text-faint);
  }
  .pill.more {
    color: var(--brand);
  }
  /* The rows are links with or without the word; in a narrow window the text gets its room. */
  @media (max-width: 1000px) {
    .go {
      display: none;
    }
  }
</style>
