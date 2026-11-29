<script lang="ts" module>
  import type { CompostCall, ReplaceCall } from './small';

  export type SmallFormRequest = (
    | { kind: 'compost'; call: CompostCall | null }
    | { kind: 'replace'; call: ReplaceCall | null }
  ) & {
    receiver: string;
    wrap: boolean;
    confirm?: (code: string) => Promise<boolean>;
    resolve: (code: string | null) => void;
  };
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
  import { COMPOST_EVENT, newCompost, newReplace, RECIPES_EVENT, REPLACE_FILTERS, wrapEvent, writeCompost, writeReplace } from './small';

  interface Props {
    request: SmallFormRequest;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
  }

  let { request, pick }: Props = $props();

  // Mounted fresh per request: the start values are read once on purpose.
  // svelte-ignore state_referenced_locally
  const start = request;
  const editing = start.call !== null;
  // svelte-ignore state_referenced_locally
  let compost = $state<CompostCall>(start.kind === 'compost' && start.call ? { ...start.call, items: [...start.call.items] } : newCompost(start.receiver));
  // svelte-ignore state_referenced_locally
  let replace = $state<ReplaceCall>(start.kind === 'replace' && start.call ? { ...start.call } : newReplace(start.receiver));

  const written = $derived.by(() => {
    const w = start.kind === 'compost' ? writeCompost(compost) : writeReplace(replace);
    return { code: start.wrap ? wrapEvent(start.kind === 'compost' ? COMPOST_EVENT : RECIPES_EVENT, start.receiver, w.code) : w.code, missing: w.missing };
  });
  const h = (key: string) => helpFor([`help.small.${key}`]);
  const filterKind = $derived<PickKind>(replace.filter === 'output' ? 'item' : replace.filter === 'id' ? 'recipe' : 'other');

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
  <div class="small-form" role="dialog" aria-modal="true" tabindex="-1" aria-label={t(`small.${start.kind}.title`)} onmousedown={(e) => e.stopPropagation()}>
    <header>
      <h2>{t(`small.${start.kind}.title`)}{editing ? ` – ${t('small.edit')}` : ''}</h2>
      <HelpToggle />
    </header>
    <HelpText entry={h(start.kind)} />

    {#if start.kind === 'compost'}
      <div class="field">
        <span class="label">{t('small.compost.op')}</span>
        <select bind:value={compost.op} disabled={editing}>
          <option value="add">{t('small.compost.add')}</option>
          <option value="remove">{t('small.compost.remove')}</option>
        </select>
      </div>
      <div class="field top">
        <span class="label">{t('small.items')}</span>
        <span class="column">
          {#each compost.items as _, i (i)}
            <span class="row">
              <IdInput bind:value={compost.items[i]} kind="item" {pick} placeholder={t('recipe.form.ingredientHint')} />
              {#if compost.items.length > 1}<button type="button" class="quiet small" onclick={() => compost.items.splice(i, 1)} aria-label={t('recipe.form.remove')}>×</button>{/if}
            </span>
          {/each}
          <button type="button" class="quiet small add" onclick={() => compost.items.push('')}>+ {t('recipe.form.add')}</button>
        </span>
      </div>
      {#if compost.op === 'add'}
        <div class="field">
          <span class="label">{t('small.compost.chance')} <HelpButton entry={h('chance')} /></span>
          <input class="num" type="number" min="0" max="1" step="0.05" bind:value={compost.chance} />
          <HelpText entry={h('chance')} />
        </div>
      {/if}
    {:else}
      <div class="field">
        <span class="label">{t('small.replace.op')}</span>
        <select bind:value={replace.op}>
          <option value="replaceInput">{t('small.replace.input')}</option>
          <option value="replaceOutput">{t('small.replace.output')}</option>
        </select>
      </div>
      <div class="field">
        <span class="label">{t('small.replace.from')} <HelpButton entry={h('from')} /></span>
        <IdInput bind:value={replace.from} kind="item" {pick} placeholder={replace.op === 'replaceInput' ? 'minecraft:iron_ingot, #c:ingots/iron' : 'minecraft:iron_ingot'} />
        <HelpText entry={h('from')} />
      </div>
      <div class="field">
        <span class="label">{t('small.replace.to')}</span>
        <IdInput bind:value={replace.to} kind="item" {pick} placeholder="minecraft:copper_ingot" />
      </div>
      <div class="field">
        <span class="label">{t('small.replace.in')} <HelpButton entry={h('filter')} /></span>
        <span class="row">
          <select bind:value={replace.filter}>
            {#each REPLACE_FILTERS as f (f)}<option value={f}>{t(`small.filter.${f}` as 'small.filter.all')}</option>{/each}
          </select>
          {#if replace.filter === 'mod' || replace.filter === 'type'}
            <input class="grow mono" bind:value={replace.filterValue} placeholder={replace.filter === 'mod' ? 'create' : 'minecraft:crafting_shaped'} spellcheck="false" />
          {:else if replace.filter !== 'all'}
            <IdInput bind:value={replace.filterValue} kind={filterKind} {pick} />
          {/if}
        </span>
        <HelpText entry={h('filter')} />
      </div>
    {/if}

    <pre class="preview">{written.code}</pre>
    <EffectNote effect="reload" />
    {#if written.missing}<p class="warn">{t('small.missing')}</p>{/if}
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
  .small-form {
    width: min(600px, calc(100vw - 32px));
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
  .num {
    width: 80px;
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
