<script lang="ts">
  import { t } from './i18n.svelte';

  interface Props {
    path: string;
    scriptType: 'startup' | 'server' | 'client' | null;
    dirty: boolean;
    readOnly: boolean;
    showBlocks: boolean;
    canBlocks: boolean;
    canForm: boolean;
    canOptions: boolean;
    historyOpen: boolean;
    /** The file takes effect with a reload (server scripts, data). */
    reloadable: boolean;
    /** Only its own script type can be reloaded, so a full reload is offered too. */
    quick: boolean;
    busy: boolean;
    reloading: boolean;
    keySaveReload: string;
    ontoggleblocks: () => void;
    onform: () => void;
    onpick: () => void;
    onoptions: () => void;
    onhistory: () => void;
    onsave: () => void;
    onsavereload: (full: boolean) => void;
  }

  let p: Props = $props();

  const name = $derived(p.path.split('/').pop() ?? p.path);
  const folder = $derived(p.path.includes('/') ? p.path.slice(0, p.path.lastIndexOf('/')) : '');
</script>

<div class="toolbar" role="toolbar" aria-label={t('tools.label')}>
  <span class="file" title={p.path}>
    <span class="name">{name}</span>
    {#if p.scriptType}<span class="tag {p.scriptType}">{t(`tools.type.${p.scriptType}` as 'tools.type.server')}</span>{/if}
    {#if p.readOnly}<span class="tag ro">{t('status.readOnly')}</span>{/if}
    {#if folder}<span class="folder">{folder}</span>{/if}
  </span>

  <span class="group">
    <button type="button" class="quiet" class:active={p.showBlocks} onclick={p.ontoggleblocks} disabled={!p.canBlocks || p.readOnly} title={t('action.blocks.title')}>
      <span class="ic" aria-hidden="true">{p.showBlocks ? '‹›' : '▦'}</span>{p.showBlocks ? t('tools.code') : t('tools.blocks')}
    </button>
    <button type="button" class="quiet" onclick={p.onform} disabled={!p.canForm || p.showBlocks} title={t('action.form.title')}>
      <span class="ic" aria-hidden="true">☰</span>{t('tools.form')}
    </button>
  </span>
  <span class="sep" aria-hidden="true"></span>
  <span class="group">
    <button type="button" class="quiet" onclick={p.onpick} disabled={p.readOnly} title={`${t('tools.insertId.title')} (Ctrl+Alt+I)`}>
      <span class="ic" aria-hidden="true">⌕</span>{t('tools.insertId')}
    </button>
    <button type="button" class="quiet" onclick={p.onoptions} disabled={!p.canOptions || p.readOnly || p.showBlocks} title={t('action.scriptOptions.title')}>
      <span class="ic" aria-hidden="true">⚙</span>{t('tools.options')}
    </button>
    <button type="button" class="quiet" class:active={p.historyOpen} onclick={p.onhistory} title={t('tools.history.title')}>
      <span class="ic" aria-hidden="true">↺</span>{t('tools.history')}
    </button>
  </span>

  <span class="save">
    <button type="button" class="secondary" onclick={p.onsave} disabled={p.busy || p.readOnly || !p.dirty} title="Ctrl+S">{t('action.save')}</button>
    {#if p.reloadable}
      {#if p.quick}
        <button type="button" class="quiet" onclick={() => p.onsavereload(true)} disabled={p.reloading || p.busy}>{t('action.fullReload')}</button>
      {/if}
      <button type="button" onclick={() => p.onsavereload(false)} disabled={p.reloading || p.busy} title={p.quick ? t('action.saveReloadScripts.title', { key: p.keySaveReload }) : p.keySaveReload}>
        {p.quick ? t('action.saveReloadScripts') : t('action.saveReload')}
      </button>
    {/if}
  </span>
</div>

<style>
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 6px;
    padding: 5px 10px;
    background: var(--bar);
    border-bottom: 1px solid var(--line);
    min-width: 0;
  }

  .file {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin-right: 8px;
    min-width: 0;
  }

  .name {
    font-weight: 600;
    white-space: nowrap;
  }

  .folder {
    color: var(--text-faint);
    font: 12px var(--font-mono);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .tag {
    padding: 0 7px;
    border-radius: 9px;
    font-size: 12px;
    line-height: 18px;
    white-space: nowrap;
    background: var(--surface-2);
    color: var(--text-muted);
  }

  .tag.server {
    background: var(--server-tint);
    color: var(--server);
  }

  .tag.startup {
    background: var(--startup-tint);
    color: var(--startup);
  }

  .tag.client {
    background: var(--client-tint);
    color: var(--client);
  }

  .group {
    display: flex;
    gap: 2px;
  }

  .group button {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 9px;
    font-size: 13px;
    white-space: nowrap;
  }

  .ic {
    width: 14px;
    text-align: center;
    color: var(--text-faint);
  }

  .group button:hover:not(:disabled) .ic,
  .group button.active .ic {
    color: var(--brand);
  }

  .sep {
    width: 1px;
    height: 18px;
    background: var(--line);
    margin: 0 2px;
  }

  .save {
    margin-left: auto;
    display: flex;
    gap: 6px;
  }

  .save button {
    white-space: nowrap;
  }
</style>
