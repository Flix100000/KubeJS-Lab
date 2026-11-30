<script lang="ts">
  // The few words a beginner needs before the rest of the wiki makes sense. Each section has an
  // id, so badges and other pages can link straight to it: `#/wiki/basics/server`.
  import { t, type Key } from '../../i18n.svelte';
  import CodeExample from '../CodeExample.svelte';

  interface Props {
    /** The section to scroll to, or '' for the top. */
    id: string;
  }

  let { id }: Props = $props();

  interface Section {
    id: string;
    title: Key;
    text: Key;
    example?: string;
    badge?: 'startup' | 'server' | 'client';
  }

  const SECTIONS: Section[] = $derived([
    { id: 'scripts', title: 'basics.scripts.title', text: 'basics.scripts.text' },
    { id: 'startup', title: 'basics.startup.title', text: 'basics.startup.text', badge: 'startup' },
    { id: 'server', title: 'basics.server.title', text: 'basics.server.text', badge: 'server' },
    { id: 'client', title: 'basics.client.title', text: 'basics.client.text', badge: 'client' },
    { id: 'reload', title: 'basics.reload.title', text: 'basics.reload.text' },
    { id: 'event', title: 'basics.event.title', text: 'basics.event.text', example: `PlayerEvents.loggedIn(event => {\n  event.player.tell('${t('wiki.ex.welcome')}')\n})` },
    { id: 'id', title: 'basics.id.title', text: 'basics.id.text', example: "'minecraft:diamond'\n'farmersdelight:tomato'" },
    { id: 'tag', title: 'basics.tag.title', text: 'basics.tag.text', example: "'#minecraft:logs'\n'#c:gems'" },
    { id: 'ingredient', title: 'basics.ingredient.title', text: 'basics.ingredient.text', example: "'minecraft:coal'\n'#minecraft:coals'\n'@farmersdelight'\n'2x minecraft:stick'" },
    { id: 'errors', title: 'basics.errors.title', text: 'basics.errors.text' },
  ]);

  let page = $state<HTMLElement>();
  $effect(() => {
    if (!id || !page) return;
    page.querySelector(`#basics-${CSS.escape(id)}`)?.scrollIntoView({ block: 'start' });
  });
</script>

<div class="wiki-page" bind:this={page}>
  <h1>{t('basics.title')}</h1>
  <p class="lead">{t('basics.intro')}</p>
  <ul class="toc">
    {#each SECTIONS as section (section.id)}
      <li><a href={`#/wiki/basics/${section.id}`}>{t(section.title)}</a></li>
    {/each}
  </ul>

  {#each SECTIONS as section (section.id)}
    <section id={`basics-${section.id}`} class:focus={section.id === id}>
      <h2>{#if section.badge}<span class="badge {section.badge}">{section.badge}</span>{/if}{t(section.title)}</h2>
      {#each t(section.text).split('\n') as paragraph, i (i)}
        <p>{paragraph}</p>
      {/each}
      {#if section.example}<CodeExample code={section.example} />{/if}
    </section>
  {/each}
</div>

<style>
  .lead {
    font-size: 15px;
  }
  .toc {
    columns: 2 200px;
    margin: 0 0 12px;
    padding-left: 18px;
  }
  section {
    padding: 2px 12px 8px;
    margin: 0 -12px;
    border-left: 3px solid transparent;
    scroll-margin-top: 12px;
  }
  section.focus {
    border-left-color: var(--accent);
    background: var(--panel);
  }
  h2 .badge {
    margin-right: 8px;
  }
</style>
