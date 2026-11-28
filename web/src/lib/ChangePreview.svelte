<script lang="ts" module>
  /** A change a form or tool is about to make to a file, shown before it is made. */
  export interface ChangeRequest {
    path: string;
    before: string;
    after: string;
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

  onMount(() => {
    const language = languageFor(request.path);
    const before = monaco.editor.createModel(request.before, language);
    const after = monaco.editor.createModel(request.after, language);
    const diff = monaco.editor.createDiffEditor(container, {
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
    const listener = diff.onDidUpdateDiff(() => (changes = diff.getLineChanges()?.length ?? 0));
    return () => {
      listener.dispose();
      diff.setModel(null);
      diff.dispose();
      before.dispose();
      after.dispose();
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
      <code>{request.path}</code>
      <span class="muted">{changes === null ? '' : changes === 0 ? t('preview.none') : changes === 1 ? t('preview.change') : t('preview.changes', { count: String(changes) })}</span>
    </header>
    <p class="hint">{t('preview.hint')}</p>
    <div class="diff" bind:this={container}></div>
    <div class="buttons">
      <button type="button" class="quiet" onclick={back}>{t('preview.back')}</button>
      <!-- svelte-ignore a11y_autofocus -->
      <button type="button" onclick={apply} autofocus>{t('preview.apply')}</button>
    </div>
  </div>
</div>

<style>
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
