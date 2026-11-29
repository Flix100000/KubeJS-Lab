<script lang="ts" module>
  /** One file of a change: as it is, and as it will be ('' before = a new file). */
  export interface FileChange {
    path: string;
    before: string;
    after: string;
  }

  /** A change a form or tool is about to make to a file, shown before it is made. */
  export interface ChangeRequest extends FileChange {
    /** Further files changed together with the first (an ore needs three), one tab each. */
    more?: FileChange[];
    /** The files are written to disk right away (data forms), not put into the editor unsaved. */
    direct?: boolean;
    resolve: (apply: boolean) => void;
  }
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from './i18n.svelte';
  import { languageFor, monaco } from './monaco';

  interface Props {
    request: ChangeRequest;
  }

  let { request }: Props = $props();

  let container: HTMLDivElement;
  let changes = $state<number | null>(null);
  // svelte-ignore state_referenced_locally
  const files: FileChange[] = [request, ...(request.more ?? [])];
  let shown = $state(0);
  let diff: monaco.editor.IStandaloneDiffEditor | undefined;
  let models: { before: monaco.editor.ITextModel; after: monaco.editor.ITextModel }[] = [];

  function show(index: number) {
    shown = index;
    changes = null;
    diff?.setModel({ original: models[index].before, modified: models[index].after });
  }

  onMount(() => {
    models = files.map((f) => ({
      before: monaco.editor.createModel(f.before, languageFor(f.path)),
      after: monaco.editor.createModel(f.after, languageFor(f.path)),
    }));
    const before = models[0].before;
    const after = models[0].after;
    diff = monaco.editor.createDiffEditor(container, {
      theme: 'vs-dark',
      automaticLayout: true,
      readOnly: true,
      originalEditable: false,
      minimap: { enabled: false },
      fontSize: 13,
      // Only the changed parts and a little around them: a form changes a few lines of a long file.
      hideUnchangedRegions: { enabled: true, contextLineCount: 3, minimumLineCount: 3, revealLineCount: 10 },
      renderSideBySide: true,
      // Recipes and item chains are long lines; the change must be visible without scrolling sideways.
      wordWrap: 'on',
      diffWordWrap: 'on',
      useInlineViewWhenSpaceIsLimited: true,
    });
    diff.setModel({ original: before, modified: after });
    const listener = diff.onDidUpdateDiff(() => (changes = diff?.getLineChanges()?.length ?? 0));
    return () => {
      listener.dispose();
      diff?.setModel(null);
      diff?.dispose();
      for (const m of models) {
        m.before.dispose();
        m.after.dispose();
      }
    };
  });

  const apply = () => request.resolve(true);
  const back = () => request.resolve(false);
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="backdrop" onmousedown={back} onkeydown={(e) => e.key === 'Escape' && back()}>
  <div class="preview" role="dialog" aria-modal="true" tabindex="-1" aria-label={t('preview.title')} onmousedown={(e) => e.stopPropagation()}>
    <header>
      <h2>{t('preview.title')}</h2>
      <code>{files[shown].path}</code>
      <span class="muted">{changes === null ? '' : changes === 0 ? t('preview.none') : changes === 1 ? t('preview.change') : t('preview.changes', { count: String(changes) })}</span>
    </header>
    <p class="hint">{request.direct ? t('preview.hintDirect') : t('preview.hint')}</p>
    {#if files.length > 1}
      <div class="files" role="tablist">
        {#each files as f, i (f.path)}
          <button type="button" role="tab" class="file" class:on={i === shown} aria-selected={i === shown} onclick={() => show(i)}>
            {f.path.split('/').slice(-3).join('/')}{f.before === '' ? ` (${t('preview.new')})` : ''}
          </button>
        {/each}
      </div>
    {/if}
    <div class="diff" bind:this={container}></div>
    <div class="buttons">
      <button type="button" class="quiet" onclick={back}>{t('preview.back')}</button>
      <!-- svelte-ignore a11y_autofocus -->
      <button type="button" onclick={apply} autofocus>{t('preview.apply')}</button>
    </div>
  </div>
</div>

<style>
  .files {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .file {
    background: none;
    color: var(--muted);
    border: 1px solid var(--border);
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    font-size: 12px;
  }
  .file.on {
    color: var(--text);
    border-color: var(--accent);
  }
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.55);
    display: grid;
    place-items: center;
    z-index: 40;
  }
  .preview {
    width: min(1100px, calc(100vw - 32px));
    height: min(640px, calc(100vh - 48px));
    display: flex;
    flex-direction: column;
    gap: 8px;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 14px 16px;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.6);
  }
  header {
    display: flex;
    align-items: baseline;
    gap: 10px;
  }
  h2 {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
  }
  code {
    color: var(--accent);
  }
  .muted,
  .hint {
    color: var(--muted);
    font-size: 12px;
  }
  .hint {
    margin: 0;
  }
  .diff {
    flex: 1;
    min-height: 0;
    border: 1px solid var(--border);
  }
  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
</style>
