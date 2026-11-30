<script lang="ts" module>
  import type { DebugLines } from './keybind';

  export interface DebugLinesFormRequest {
    lines: DebugLines | null;
    confirm?: (code: string) => Promise<boolean>;
    resolve: (code: string | null) => void;
  }
</script>

<script lang="ts">
  import FormShell from '../ui/FormShell.svelte';
  import { formMode } from '../nav/formMode.svelte';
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

<FormShell mode={formMode.current} icon="minecraft:writable_book" title={editing ? t('debug.edit') : t('debug.title')} onclose={cancel}>
    <div class="form-tools">
        <HelpToggle />
    </div>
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

  {#snippet footer()}
    <button type="button" class="secondary" onclick={cancel}>{t('dialog.cancel')}</button>
    <button type="button" onclick={apply} disabled={missing || applying}>{formMode.current === 'page' ? t('form.save') : editing ? t('recipe.form.apply') : t('recipe.form.insert')}</button>
  {/snippet}
</FormShell>

<style>
  .form-tools {
    display: flex;
    align-items: center;
    gap: 8px;
    justify-content: flex-end;
    margin-bottom: 6px;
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
    border: 1px solid var(--line);
    border-radius: var(--radius);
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
    border: 1px solid var(--line);
    border-radius: var(--radius);
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    font-size: 12px;
    white-space: pre-wrap;
  }
</style>
