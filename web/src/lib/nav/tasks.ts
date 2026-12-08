// Everything a player can start from the main menu, the "Build new" page and the Ctrl K search.
import { hasKey, t } from '../i18n.svelte';
import { hasFeature, type Feature } from '../target/features';

/** One thing a player of the editor may want to do; the app knows how to start it. */
export interface StartTask {
  id: string;
  /** An item whose picture stands for the task. */
  icon: string;
  /** A path in the area the task writes to, to grey it out without permission; null = reads only. */
  writes: string | null;
  /** What the game must have for the task; tasks the target game lacks are not offered. */
  needs?: Feature;
}

/** Every task, whether the target game can do it or not (to name and draw any task); `startGroups` lists the ones it can. */
export const START_GROUPS: { id: string; tasks: StartTask[] }[] = [
  {
    id: 'objects',
    tasks: [
      { id: 'item', icon: 'minecraft:emerald', writes: 'startup_scripts/x.js' },
      { id: 'block', icon: 'minecraft:emerald_block', writes: 'startup_scripts/x.js' },
      { id: 'modifyItem', icon: 'minecraft:anvil', writes: 'startup_scripts/x.js' },
      { id: 'tier', icon: 'minecraft:diamond_pickaxe', writes: 'startup_scripts/x.js' },
      { id: 'creative', icon: 'minecraft:chest', writes: 'startup_scripts/x.js' },
      { id: 'effect', icon: 'minecraft:experience_bottle', writes: 'startup_scripts/x.js' },
      { id: 'potion', icon: 'minecraft:potion', writes: 'startup_scripts/x.js' },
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
      { id: 'command', icon: 'minecraft:command_block', writes: 'server_scripts/x.js', needs: 'basicCommands' },
      { id: 'keybind', icon: 'minecraft:lever', writes: 'startup_scripts/x.js', needs: 'keyBinds' },
    ],
  },
  {
    id: 'world',
    tasks: [
      { id: 'ore', icon: 'minecraft:diamond_ore', writes: 'data/x.json', needs: 'biomeModifiers' },
      { id: 'biome', icon: 'minecraft:oak_sapling', writes: 'data/x.json', needs: 'biomeModifiers' },
      { id: 'blockDrops', icon: 'minecraft:iron_pickaxe', writes: 'server_scripts/x.js', needs: 'dropEvents' },
      { id: 'entityDrops', icon: 'minecraft:bone', writes: 'server_scripts/x.js', needs: 'dropEvents' },
      { id: 'lootmod', icon: 'minecraft:chest_minecart', writes: 'data/x.json', needs: 'lootModifiers' },
      { id: 'lootTable', icon: 'minecraft:chest', writes: 'data/x.json' },
      { id: 'spawn', icon: 'minecraft:zombie_head', writes: 'server_scripts/x.js' },
    ],
  },
  {
    id: 'progress',
    tasks: [
      { id: 'advancement', icon: 'minecraft:knowledge_book', writes: 'data/x.json' },
      { id: 'enchantment', icon: 'minecraft:enchanted_book', writes: 'data/x.json', needs: 'dataEnchantments' },
      { id: 'damage', icon: 'minecraft:cactus', writes: 'data/x.json' },
      { id: 'trim', icon: 'minecraft:coast_armor_trim_smithing_template', writes: 'data/x.json' },
    ],
  },
  {
    id: 'looks',
    tasks: [
      { id: 'painting', icon: 'minecraft:painting', writes: 'data/x.json', needs: 'dataPaintings' },
      { id: 'sound', icon: 'minecraft:music_disc_cat', writes: 'data/x.json', needs: 'jukeboxSongs' },
      { id: 'tooltip', icon: 'minecraft:writable_book', writes: 'client_scripts/x.js' },
      { id: 'viewer', icon: 'minecraft:spyglass', writes: 'client_scripts/x.js', needs: 'recipeViewerEvents' },
      { id: 'translations', icon: 'minecraft:book', writes: null },
      { id: 'kubejsConfig', icon: 'minecraft:comparator', writes: 'config/common.json', needs: 'kubejsJsonConfig' },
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

/** Whether the target game can do the task. */
export const taskAvailable = (task: StartTask) => !task.needs || hasFeature(task.needs);

/** Whether the target game can do the task with this id; ids that are no task (a form's own choice) are. */
export function isTaskAvailable(id: string): boolean {
  const task = START_GROUPS.flatMap((g) => g.tasks).find((x) => x.id === id.split(':')[0]);
  return !task || taskAvailable(task);
}

/** The tasks the target game can do, by group. Reactive: the target is known once the meta is loaded. */
export const startGroups = () => START_GROUPS.map((g) => ({ ...g, tasks: g.tasks.filter(taskAvailable) })).filter((g) => g.tasks.length > 0);

/** A task's name and one-line hint, translated. */
/** Unknown ids (an old link, a stale "Continue" entry) come back as they are instead of failing. */
export const taskTitle = (id: string) => {
  const key = `start.task.${id}`;
  return hasKey(key) ? t(key) : id;
};
export const taskHint = (id: string) => {
  const key = `start.hint.${id}`;
  return hasKey(key) ? t(key) : '';
};

/**
 * Whether a task (or a preset of one, `rule:blockBroken`) may start for a player who may write
 * where `canWrite` says: the same rule as the start page. Unknown tasks never start.
 */
export function canStartTask(id: string, canWrite: (path: string) => boolean): boolean {
  const base = id.split(':')[0];
  const task = startGroups().flatMap((g) => g.tasks).find((x) => x.id === base);
  return !!task && (task.writes === null || canWrite(task.writes));
}

/** Every task whose name, hint or extra search words contain all the words, in menu order. */
export function searchTasks(query: string): StartTask[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return startGroups().flatMap((g) => g.tasks).filter((task) => {
    const extra = `start.words.${task.id}`;
    const text = `${taskTitle(task.id)} ${taskHint(task.id)} ${hasKey(extra) ? t(extra) : ''}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

/** Pages Ctrl K finds besides the tasks. `wiki`: needs the wiki permission. */
export interface PageLink {
  id: 'build' | 'pack' | 'recipes' | 'tags' | 'objects' | 'wiki' | 'editor';
  icon: string;
  hash: string;
  wiki: boolean;
}

export const PAGES: PageLink[] = [
  { id: 'build', icon: 'minecraft:emerald', hash: '#/build', wiki: false },
  { id: 'pack', icon: 'minecraft:writable_book', hash: '#/pack', wiki: false },
  { id: 'recipes', icon: 'minecraft:knowledge_book', hash: '#/recipes', wiki: true },
  { id: 'tags', icon: 'minecraft:name_tag', hash: '#/tags', wiki: true },
  { id: 'objects', icon: 'minecraft:book', hash: '#/objects', wiki: true },
  { id: 'wiki', icon: 'minecraft:bookshelf', hash: '#/wiki', wiki: true },
  { id: 'editor', icon: 'minecraft:command_block', hash: '#/', wiki: false },
];

export const pageTitle = (id: PageLink['id']) => t(`page.${id}.title` as 'page.build.title');
export const pageText = (id: PageLink['id']) => t(`page.${id}.text` as 'page.build.text');
