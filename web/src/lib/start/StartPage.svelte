<script lang="ts" module>
  /** One thing a player of the editor may want to do; the app knows how to start it. */
  export interface StartTask {
    id: string;
    /** An item whose picture stands for the task. */
    icon: string;
    /** A path in the area the task writes to, to grey it out without permission; null = reads only. */
    writes: string | null;
  }

  export const START_GROUPS: { id: string; tasks: StartTask[] }[] = [
    {
      id: 'objects',
      tasks: [
        { id: 'item', icon: 'minecraft:emerald', writes: 'startup_scripts/x.js' },
        { id: 'block', icon: 'minecraft:emerald_block', writes: 'startup_scripts/x.js' },
        { id: 'modifyItem', icon: 'minecraft:anvil', writes: 'startup_scripts/x.js' },
        { id: 'tier', icon: 'minecraft:diamond_pickaxe', writes: 'startup_scripts/x.js' },
        { id: 'creative', icon: 'minecraft:chest', writes: 'startup_scripts/x.js' },
      ],
    },
    {
      id: 'recipes',
      tasks: [
        { id: 'recipe', icon: 'minecraft:crafting_table', writes: 'server_scripts/x.js' },
        { id: 'replace', icon: 'minecraft:hopper', writes: 'server_scripts/x.js' },
        { id: 'tag', icon: 'minecraft:name_tag', writes: 'server_scripts/x.js' },
        { id: 'compost', icon: 'minecraft:composter', writes: 'server_scripts/x.js' },
      ],
    },
    {
      id: 'reactions',
      tasks: [
        { id: 'rule', icon: 'minecraft:redstone', writes: 'server_scripts/x.js' },
        { id: 'command', icon: 'minecraft:command_block', writes: 'server_scripts/x.js' },
        { id: 'keybind', icon: 'minecraft:lever', writes: 'startup_scripts/x.js' },
      ],
    },
    {
      id: 'world',
      tasks: [
        { id: 'ore', icon: 'minecraft:diamond_ore', writes: 'data/x.json' },
        { id: 'biome', icon: 'minecraft:oak_sapling', writes: 'data/x.json' },
        { id: 'blockDrops', icon: 'minecraft:iron_pickaxe', writes: 'server_scripts/x.js' },
        { id: 'entityDrops', icon: 'minecraft:bone', writes: 'server_scripts/x.js' },
        { id: 'lootmod', icon: 'minecraft:chest_minecart', writes: 'data/x.json' },
        { id: 'spawn', icon: 'minecraft:zombie_head', writes: 'server_scripts/x.js' },
      ],
    },
    {
      id: 'progress',
      tasks: [
        { id: 'advancement', icon: 'minecraft:knowledge_book', writes: 'data/x.json' },
        { id: 'enchantment', icon: 'minecraft:enchanted_book', writes: 'data/x.json' },
        { id: 'damage', icon: 'minecraft:cactus', writes: 'data/x.json' },
        { id: 'trim', icon: 'minecraft:coast_armor_trim_smithing_template', writes: 'data/x.json' },
      ],
    },
    {
      id: 'looks',
      tasks: [
        { id: 'painting', icon: 'minecraft:painting', writes: 'data/x.json' },
        { id: 'sound', icon: 'minecraft:music_disc_cat', writes: 'data/x.json' },
        { id: 'tooltip', icon: 'minecraft:writable_book', writes: 'client_scripts/x.js' },
        { id: 'viewer', icon: 'minecraft:spyglass', writes: 'client_scripts/x.js' },
        { id: 'translations', icon: 'minecraft:book', writes: null },
      ],
    },
    {
      id: 'look',
      tasks: [
        { id: 'pack', icon: 'minecraft:chest', writes: null },
        { id: 'recipeBrowser', icon: 'minecraft:knowledge_book', writes: null },
        { id: 'tagBrowser', icon: 'minecraft:name_tag', writes: null },
        { id: 'wiki', icon: 'minecraft:bookshelf', writes: null },
        { id: 'code', icon: 'minecraft:command_block', writes: null },
      ],
    },
  ];
</script>

<script lang="ts">
  import { itemIcon } from '../api';
  import { t } from '../i18n.svelte';

  interface Props {
    /** Starts a task: opens the right file and form, or the right page. */
    onstart: (id: string) => void;
    canWrite: (path: string) => boolean;
  }
  let { onstart, canWrite }: Props = $props();

  let filter = $state('');
  const words = $derived(filter.toLowerCase().split(/\s+/).filter(Boolean));
  const matches = (task: StartTask) => {
    const text = `${t(`start.task.${task.id}` as 'start.task.item')} ${t(`start.hint.${task.id}` as 'start.hint.item')}`.toLowerCase();
    return words.every((w) => text.includes(w));
  };
  const groups = $derived(START_GROUPS.map((g) => ({ ...g, tasks: g.tasks.filter(matches) })).filter((g) => g.tasks.length));
</script>

<div class="start">
  <header>
    <h1>{t('start.title')}</h1>
    <p class="intro">{t('start.intro')}</p>
    <!-- svelte-ignore a11y_autofocus -->
    <input class="search" bind:value={filter} placeholder={t('start.search')} spellcheck="false" autofocus />
  </header>

  {#each groups as group (group.id)}
    <section>
      <h2>{t(`start.group.${group.id}` as 'start.group.objects')}</h2>
      <div class="tiles">
        {#each group.tasks as task (task.id)}
          {@const allowed = task.writes === null || canWrite(task.writes)}
          <button type="button" class="tile" disabled={!allowed} title={allowed ? '' : t('start.noPermission')} onclick={() => onstart(task.id)}>
            <!-- An icon the server cannot draw (no flat texture) stays an empty square. -->
            <img src={itemIcon(task.icon)} alt="" width="32" height="32" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')} />
            <span class="text">
              <span class="name">{t(`start.task.${task.id}` as 'start.task.item')}</span>
              <span class="hint">{t(`start.hint.${task.id}` as 'start.hint.item')}</span>
            </span>
          </button>
        {/each}
      </div>
    </section>
  {/each}
  {#if groups.length === 0}<p class="intro">{t('start.nothing')}</p>{/if}
</div>

<style>
  .start {
    max-width: 1100px;
    margin: 0 auto;
    padding: 24px 24px 48px;
    display: flex;
    flex-direction: column;
    gap: 22px;
  }
  header {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  h1 {
    margin: 0;
    font-size: 22px;
    font-weight: 600;
  }
  .intro {
    margin: 0;
    color: var(--muted);
  }
  .search {
    max-width: 420px;
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 7px 10px;
  }
  h2 {
    margin: 0 0 8px;
    font-size: 13px;
    font-weight: 600;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: 8px;
  }
  .tile {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 12px;
    text-align: left;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 8px;
    color: var(--text);
    cursor: pointer;
  }
  .tile:hover:not(:disabled) {
    border-color: var(--accent);
    background: var(--hover);
  }
  .tile:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .tile img {
    image-rendering: pixelated;
    flex: none;
  }
  .text {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .name {
    font-weight: 600;
  }
  .hint {
    font-size: 12px;
    color: var(--muted);
  }
</style>
