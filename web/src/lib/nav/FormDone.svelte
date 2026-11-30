<script lang="ts">
  import { t } from '../i18n.svelte';
  import { itemIcon } from '../icons';

  interface Props {
    paths: string[];
    /** The task's picture. */
    icon?: string;
    canReload: boolean;
    reloading: boolean;
    onreload: () => void;
    oneditor: () => void;
    onback: () => void;
    onagain: () => void;
  }

  let { paths, icon, canReload, reloading, onreload, oneditor, onback, onagain }: Props = $props();
</script>

<div class="done">
  <div class="card">
    {#if icon}<img class="px" src={itemIcon(icon)} alt="" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')} />{/if}
    <h2 class="pixel">{t('form.done.title')}</h2>
    <p>{t('form.done.text')}</p>
    <ul>
      {#each paths as path (path)}<li class="mono">{path}</li>{/each}
    </ul>
    <p class="hint">{t('form.done.hint')}</p>
    <div class="buttons">
      {#if canReload}<button onclick={onreload} disabled={reloading}>⟳ {reloading ? t('action.reloading') : t('form.done.reload')}</button>{/if}
      <button class="secondary" onclick={onagain}>{t('form.done.again')}</button>
      <button class="secondary" onclick={oneditor}>{t('form.done.openEditor')}</button>
      <button class="quiet" onclick={onback}>{t('form.done.back')}</button>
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
    width: min(560px, 100%);
    padding: 28px 30px;
    background: var(--surface);
    border-top: 3px solid var(--ok);
    animation: pop-in var(--dur-slow) var(--ease);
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
    font-size: 13px;
  }

  .hint {
    font-size: 13px;
  }

  .buttons {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin-top: 16px;
  }
</style>
