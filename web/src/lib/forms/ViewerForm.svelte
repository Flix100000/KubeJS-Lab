<script lang="ts" module>
  import type { ViewerAction, ViewerCall } from './viewer';

  export interface ViewerFormRequest {
    call: ViewerCall | null;
    /** The event at the cursor decides the action; null lets the form choose it. */
    action: ViewerAction | null;
    receiver: string;
    indent: string;
    /** No event at the cursor: the form writes it around the call. */
    wrap: boolean;
    confirm?: (code: string) => Promise<boolean>;
    resolve: (code: string | null) => void;
  }
</script>

<script lang="ts">
  import { t } from '../i18n.svelte';
  import { helpFor } from '../help.svelte';
  import EffectNote from '../help/EffectNote.svelte';
  import HelpButton from '../help/HelpButton.svelte';
  import HelpText from '../help/HelpText.svelte';
  import HelpToggle from '../help/HelpToggle.svelte';
  import type { Pick, PickKind } from '../Picker.svelte';
  import IdInput from '../recipes/IdInput.svelte';
  import { hasEntryType, newViewerCall, VIEWER_ACTIONS, wrapViewer, writeViewer } from './viewer';

  interface Props {
    request: ViewerFormRequest;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
  }

  let { request, pick }: Props = $props();

  // Mounted fresh per request: the start values are read once on purpose.
  // svelte-ignore state_referenced_locally
  const start = request;
  const editing = start.call !== null;
  let call = $state<ViewerCall>(start.call ? structuredClone($state.snapshot(start.call) as ViewerCall) : newViewerCall(start.action ?? 'removeEntries', start.receiver));

  const written = $derived.by(() => {
    const { code, missing } = writeViewer(call);
    return { code: start.wrap ? wrapViewer(call, code) : code, missing };
  });
  /** What the id fields hold for this action, so the picker opens on the right tab. */
  const idKind = $derived<PickKind>(call.action === 'removeRecipes' ? 'recipe' : call.action === 'removeCategories' ? 'other' : call.entryType === 'fluid' ? 'fluid' : 'item');
  const h = (key: string) => helpFor([`help.viewer.${key}`]);

  let applying = $state(false);
  async function apply() {
    if (written.missing || applying) return;
    const code = written.code;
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
  <div class="viewer-form" role="dialog" aria-modal="true" tabindex="-1" aria-label={t('viewer.title')} onmousedown={(e) => e.stopPropagation()}>
    <header>
      <h2>{editing ? t('viewer.edit') : t('viewer.title')}</h2>
      <HelpToggle />
    </header>
    <HelpText entry={h('form')} />

    <div class="field">
      <span class="label">{t('viewer.action')} <HelpButton entry={h(`action.${call.action}`)} /></span>
      <select bind:value={call.action} disabled={editing || start.action !== null}>
        {#each VIEWER_ACTIONS as a (a)}<option value={a}>{t(`viewer.action.${a}` as 'viewer.action.removeEntries')}</option>{/each}
      </select>
      <HelpText entry={h(`action.${call.action}`)} />
    </div>

    {#if hasEntryType(call.action)}
      <div class="field">
        <span class="label">{t('viewer.entryType')}</span>
        <select bind:value={call.entryType} disabled={!start.wrap}>
          <option value="item">{t('viewer.entryType.item')}</option>
          <option value="fluid">{t('viewer.entryType.fluid')}</option>
        </select>
      </div>
    {/if}

    <div class="field top">
      <span class="label">{t(`viewer.ids.${call.action === 'removeRecipes' ? 'recipes' : call.action === 'removeCategories' ? 'categories' : 'entries'}` as 'viewer.ids.entries')} <HelpButton entry={h('ids')} /></span>
      <span class="column">
        {#each call.ids as _, i (i)}
          <span class="row">
            {#if call.action === 'removeCategories'}
              <input class="grow mono" bind:value={call.ids[i]} placeholder="minecraft:smelting" spellcheck="false" />
            {:else}
              <IdInput bind:value={call.ids[i]} kind={idKind} {pick} placeholder={idKind === 'item' ? t('recipe.form.ingredientHint') : ''} />
            {/if}
            {#if call.ids.length > 1}<button type="button" class="quiet small" onclick={() => call.ids.splice(i, 1)} aria-label={t('recipe.form.remove')}>×</button>{/if}
          </span>
        {/each}
        <button type="button" class="quiet small add" onclick={() => call.ids.push('')}>+ {t('recipe.form.add')}</button>
      </span>
      <HelpText entry={h('ids')} />
    </div>

    {#if call.action === 'addInformation'}
      <div class="field top">
        <span class="label">{t('viewer.lines')} <HelpButton entry={h('lines')} /></span>
        <span class="column">
          {#each call.lines as _, i (i)}
            <span class="row">
              <input class="grow" bind:value={call.lines[i]} spellcheck="false" />
              {#if call.lines.length > 1}<button type="button" class="quiet small" onclick={() => call.lines.splice(i, 1)} aria-label={t('recipe.form.remove')}>×</button>{/if}
            </span>
          {/each}
          <button type="button" class="quiet small add" onclick={() => call.lines.push('')}>+ {t('recipe.form.add')}</button>
        </span>
        <HelpText entry={h('lines')} />
      </div>
    {/if}

    {#if call.action === 'groupEntries'}
      <div class="field">
        <span class="label">{t('viewer.groupId')} <HelpButton entry={h('group')} /></span>
        <input class="mono" bind:value={call.groupId} placeholder="mypack:all_gems" spellcheck="false" />
        <HelpText entry={h('group')} />
      </div>
      <div class="field">
        <span class="label">{t('viewer.groupTitle')}</span>
        <input bind:value={call.title} placeholder={t('viewer.groupTitleHint')} spellcheck="false" />
      </div>
    {/if}

    <pre class="preview">{written.code}</pre>
    <EffectNote effect="reload" />
    {#if written.missing}<p class="warn">{t('viewer.missing')}</p>{/if}
    <div class="buttons">
      <button type="button" class="quiet" onclick={cancel}>{t('dialog.cancel')}</button>
      <button type="button" onclick={apply} disabled={written.missing || applying}>{editing ? t('recipe.form.apply') : t('recipe.form.insert')}</button>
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
    padding-top: 6vh;
    z-index: 25;
  }
  .viewer-form {
    width: min(620px, calc(100vw - 32px));
    max-height: 86vh;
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
    grid-template-columns: 150px 1fr;
    align-items: center;
    gap: 4px 8px;
  }
  .field.top {
    align-items: start;
  }
  .label {
    display: flex;
    gap: 4px;
    align-items: center;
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
    min-width: 0;
  }
  .grow {
    flex: 1;
  }
  .mono {
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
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
  .warn {
    margin: 0;
    color: var(--error);
    font-size: 12px;
  }
  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
</style>
