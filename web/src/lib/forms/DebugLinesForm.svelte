<script lang="ts" module>
  import type { DebugLines } from './keybind';

  export interface DebugLinesFormRequest {
    lines: DebugLines | null;
    confirm?: (code: string) => Promise<boolean>;
    resolve: (code: string | null) => void;
  }
</script>

<script lang="ts">
  import { t } from '../i18n.svelte';
  import { helpFor } from '../help.svelte';
  import EffectNote from '../help/EffectNote.svelte';
  import HelpText from '../help/HelpText.svelte';
  import HelpToggle from '../help/HelpToggle.svelte';
  import { writeDebugLines } from './keybind';

  interface Props {
    request: DebugLinesFormRequest;
  }

  let { request }: Props = $props();

  // Mounted fresh per request: the start values are read once on purpose.
  // svelte-ignore state_referenced_locally
  const start = request;
  const editing = start.lines !== null;
  let d = $state<DebugLines>(start.lines ? { side: start.lines.side, lines: [...start.lines.lines] } : { side: 'left', lines: [''] });
  const code = $derived(writeDebugLines(d));
  const missing = $derived(!d.lines.some((l) => l.trim()));

  let applying = $state(false);
  async function apply() {
    if (missing || applying) return;
    applying = true;
    try {
      if (start.confirm && !(await start.confirm(code))) return;
    } finally {
      applying = false;
    }
    start.resolve(code);
  }
  const cancel = () => start.resolve(null);
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="backdrop" onmousedown={cancel} onkeydown={(e) => e.key === 'Escape' && cancel()}>
  <div class="debug-form" role="dialog" aria-modal="true" tabindex="-1" aria-label={t('debug.title')} onmousedown={(e) => e.stopPropagation()}>
    <header>
      <h2>{editing ? t('debug.edit') : t('debug.title')}</h2>
      <HelpToggle />
    </header>
    <HelpText entry={helpFor(['help.debug.intro'])} />
    <div class="field">
      <span class="label">{t('debug.side')}</span>
      <select bind:value={d.side}>
        <option value="left">{t('debug.side.left')}</option>
        <option value="right">{t('debug.side.right')}</option>
      </select>
    </div>
    <div class="field top">
      <span class="label">{t('debug.lines')}</span>
      <span class="column">
        {#each d.lines as _, i (i)}
          <span class="row">
            <input class="grow" bind:value={d.lines[i]} placeholder={t('debug.lineHint')} />
            {#if d.lines.length > 1}<button type="button" class="quiet small" onclick={() => d.lines.splice(i, 1)} aria-label={t('recipe.form.remove')}>×</button>{/if}
          </span>
        {/each}
        <button type="button" class="quiet small add" onclick={() => d.lines.push('')}>+ {t('recipe.form.add')}</button>
      </span>
    </div>
    <pre class="preview">{code}</pre>
    <EffectNote effect="assets" />
    <div class="buttons">
      <button type="button" class="quiet" onclick={cancel}>{t('dialog.cancel')}</button>
      <button type="button" onclick={apply} disabled={missing || applying}>{editing ? t('recipe.form.apply') : t('recipe.form.insert')}</button>
    </div>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.45);
    display: grid;
    place-items: start center;
    padding-top: 8vh;
    z-index: 25;
  }
  .debug-form {
    width: min(560px, calc(100vw - 32px));
    max-height: 84vh;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: 10px;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 16px;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
  }
  header {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  h2 {
    margin: 0;
    font-size: 15px;
  }
  .field {
    display: grid;
    grid-template-columns: 120px 1fr;
    align-items: center;
    gap: 8px;
  }
  .field.top {
    align-items: start;
  }
  .label {
    font-weight: 600;
  }
  .row {
    display: flex;
    gap: 4px;
    align-items: center;
  }
  .column {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .grow {
    flex: 1;
  }
  input,
  select {
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 4px 6px;
    min-width: 0;
  }
  select {
    justify-self: start;
  }
  .small {
    padding: 2px 8px;
  }
  .add {
    align-self: flex-start;
  }
  .preview {
    margin: 0;
    padding: 8px;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 4px;
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    font-size: 12px;
    white-space: pre-wrap;
  }
  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
</style>
