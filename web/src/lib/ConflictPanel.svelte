<script lang="ts">
  import DiffView from './DiffView.svelte';
  import { t } from './i18n.svelte';
  import type { monaco } from './monaco';

  interface Props {
    path: string;
    model: monaco.editor.ITextModel;
    /** What is on disk now, or null if the file was deleted there. */
    diskText: string | null;
    /** Saves the editor's text over whatever is on disk. */
    onkeep: () => void;
    /** Replaces the editor's text with the one on disk. */
    onload: () => void;
    /** For a file deleted on disk: close it without saving. */
    onclosefile: () => void;
    onsave: () => void;
    /** Others who have this file open in their editor: most likely who changed it. */
    others?: string[];
  }

  let { path, model, diskText, onkeep, onload, onclosefile, onsave, others = [] }: Props = $props();
  const by = $derived(others.length ? 'By' : '');
</script>

<section class="diff-panel">
  <div class="diff-bar conflict">
    <span class="diff-title">
      {diskText === null
        ? t(`conflict.deleted${by}` as 'conflict.deleted', { path, names: others.join(', ') })
        : t(`conflict.changed${by}` as 'conflict.changed', { path, names: others.join(', ') })}
    </span>
    <span class="diff-hint">{t('conflict.hint')}</span>
    <button onclick={onkeep}>{t('conflict.keep')}</button>
    {#if diskText === null}
      <button class="quiet" onclick={onclosefile}>{t('conflict.closeFile')}</button>
    {:else}
      <button class="quiet" onclick={onload}>{t('conflict.load')}</button>
    {/if}
  </div>
  <div class="diff-body">
    <DiffView original={diskText ?? ''} {path} {model} {onsave} />
  </div>
</section>

<style>
  .conflict {
    border-bottom-color: var(--error);
  }
  .conflict .diff-title {
    color: var(--error);
  }
</style>
