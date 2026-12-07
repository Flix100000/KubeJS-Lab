<script lang="ts">
  import { t } from '../i18n.svelte';
  import { itemIcon } from '../icons';
  import { needsRestart } from '../reloadScope';

  interface Props {
    paths: string[];
    /** The task's picture. */
    icon?: string;
    canReload: boolean;
    reloading: boolean;
    onreload: () => void;
    oneditor: () => void;
    onback: () => void;
    /** Back-button text; the start page by default. */
    backLabel?: string;
    /** "Make another"; left out where the form edited something that was there. */
    onagain?: () => void;
  }

  let { paths, icon, canReload, reloading, onreload, oneditor, onback, backLabel, onagain }: Props = $props();
  // Startup scripts and registry data (ores, biomes, enchantments …) are only read when the game
  // starts, so a reload would do nothing for them. Pictures and sounds next to them do not count.
  const startupOnly = $derived(paths.length > 0 && paths.every((path) => path.startsWith('startup_scripts/')));
  const restartOnly = $derived(paths.some(needsRestart) && paths.every((path) => needsRestart(path) || path.startsWith('assets/')));
</script>

<div class="done">
  <div class="card">
    <span class="burst" aria-hidden="true">
      {#each Array.from({ length: 10 }, (_, i) => i) as i (i)}<i style:--a={`${i * 36}deg`} style:--d={`${(i % 3) * 40}ms`}></i>{/each}
    </span>
    {#if icon}<img class="px" src={itemIcon(icon)} alt="" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')} />{/if}
    <h2 class="pixel">{t('form.done.title')}</h2>
    <p>{t('form.done.text')}</p>
    <ul>
      {#each paths as path (path)}<li class="mono">{path}</li>{/each}
    </ul>
    <p class="hint">{t(startupOnly ? 'form.done.hint.startup' : restartOnly ? 'form.done.hint.restart' : 'form.done.hint')}</p>
    <div class="buttons">
      {#if canReload && !restartOnly}<button onclick={onreload} disabled={reloading}>⟳ {reloading ? t('action.reloading') : t('form.done.reload')}</button>{/if}
      {#if onagain}<button class="secondary" onclick={onagain}>{t('form.done.again')}</button>{/if}
      <button class="secondary" onclick={oneditor}>{t('form.done.openEditor')}</button>
      <button class="quiet" onclick={onback}>{backLabel ?? t('form.done.back')}</button>
    </div>
  </div>
</div>

<style>
  .done {
    display: grid;
    place-items: start center;
    padding: 48px 24px;
    height: 100%;
    box-sizing: border-box;
    overflow: auto;
  }

  .card {
    position: relative;
    width: min(560px, 100%);
    padding: 28px 30px;
    background: var(--surface);
    border-top: 3px solid var(--ok);
    animation: pop-in var(--dur-slow) var(--ease);
  }

  /* Shards fly out from behind the item once, then fade. */
  .burst {
    position: absolute;
    left: 54px;
    top: 52px;
    pointer-events: none;
  }

  .burst i {
    position: absolute;
    width: 6px;
    height: 6px;
    background: var(--brand);
    box-shadow: 0 0 6px var(--brand);
    opacity: 0;
    animation: shard 700ms var(--ease) var(--d) forwards;
  }

  .burst i:nth-child(even) {
    background: var(--ok);
    box-shadow: 0 0 6px var(--ok);
    width: 4px;
    height: 4px;
  }

  @keyframes shard {
    0% {
      opacity: 1;
      transform: rotate(var(--a)) translateX(0);
    }
    100% {
      opacity: 0;
      transform: rotate(var(--a)) translateX(46px);
    }
  }

  img {
    width: 48px;
    height: 48px;
    animation: item-pop var(--dur-slow) var(--ease);
  }

  h2 {
    margin: 10px 0 4px;
    font-size: 26px;
  }

  p {
    margin: 0 0 10px;
    color: var(--text-muted);
  }

  ul {
    margin: 0 0 12px;
    padding: 8px 12px;
    list-style: none;
    background: var(--bg-sunken);
    color: var(--text);
    font-size: 14px;
  }

  .hint {
    font-size: 14px;
  }

  .buttons {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin-top: 16px;
  }
</style>
