<script lang="ts" module>
  import type { CreativeCall } from './creative';

  export interface CreativeFormRequest {
    call: CreativeCall | null;
    /** The tab of the event at the cursor; null outside one (then the form also offers a new tab). */
    tab: string | null;
    receiver: string;
    indent: string;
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
  import { loadRegistry } from '../wiki/data';
  import { CREATIVE_OPS, newCreativeCall, wrapCreative, writeCreative } from './creative';

  interface Props {
    request: CreativeFormRequest;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
  }

  let { request, pick }: Props = $props();

  // Mounted fresh per request: the start values are read once on purpose.
  // svelte-ignore state_referenced_locally
  const start = request;
  const editing = start.call !== null;
  let call = $state<CreativeCall>(start.call ? structuredClone($state.snapshot(start.call) as CreativeCall) : newCreativeCall('add', start.receiver, start.tab ?? 'minecraft:building_blocks'));
  let tabs = $state<string[]>([]);
  $effect(() => {
    loadRegistry('minecraft:creative_mode_tab')
      .then((r) => (tabs = r.entries.map((e) => e.id).filter((id) => !['minecraft:hotbar', 'minecraft:inventory', 'minecraft:search'].includes(id))))
      .catch(() => {});
  });

  // Inside an event the tab is fixed and a new tab makes no sense there.
  const ops = $derived(start.wrap ? CREATIVE_OPS : CREATIVE_OPS.filter((o) => o !== 'newTab'));
  const usesItems = $derived(call.op !== 'setDisplayName');
  const written = $derived.by(() => {
    const { code, missing } = writeCreative(call);
    return { code: start.wrap ? wrapCreative(call, code) : code, missing: missing || !call.tab.trim() };
  });
  const h = (key: string) => helpFor([`help.creative.${key}`]);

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
  <div class="creative-form" role="dialog" aria-modal="true" tabindex="-1" aria-label={t('creative.title')} onmousedown={(e) => e.stopPropagation()}>
    <header>
      <h2>{editing ? t('creative.edit') : t('creative.title')}</h2>
      <HelpToggle />
    </header>

    <div class="field">
      <span class="label">{t('creative.op')} <HelpButton entry={h(`op.${call.op}`)} /></span>
      <select bind:value={call.op} disabled={editing}>
        {#each ops as op (op)}<option value={op}>{t(`creative.op.${op}` as 'creative.op.add')}</option>{/each}
      </select>
      <HelpText entry={h(`op.${call.op}`)} />
    </div>

    <div class="field">
      <span class="label">{call.op === 'newTab' ? t('creative.newTabId') : t('creative.tab')} <HelpButton entry={h(call.op === 'newTab' ? 'newTabId' : 'tab')} /></span>
      {#if call.op === 'newTab'}
        <input class="mono" bind:value={call.tab} placeholder="mypack:gems" spellcheck="false" />
      {:else}
        <select bind:value={call.tab} disabled={!start.wrap}>
          {#each tabs as tab (tab)}<option value={tab}>{tab}</option>{/each}
          {#if !tabs.includes(call.tab)}<option value={call.tab}>{call.tab}</option>{/if}
        </select>
      {/if}
      <HelpText entry={h(call.op === 'newTab' ? 'newTabId' : 'tab')} />
    </div>

    {#if call.op === 'addBefore' || call.op === 'addAfter'}
      <div class="field">
        <span class="label">{call.op === 'addBefore' ? t('creative.before') : t('creative.after')}</span>
        <IdInput bind:value={call.anchor} kind="item" {pick} placeholder="minecraft:stone" />
      </div>
    {/if}

    {#if call.op === 'setDisplayName' || call.op === 'newTab'}
      <div class="field">
        <span class="label">{t('creative.name')}</span>
        <input bind:value={call.text} placeholder={t('creative.nameHint')} spellcheck="false" />
      </div>
    {/if}

    {#if usesItems}
      <div class="field top">
        <span class="label">{call.op === 'setIcon' ? t('creative.icon') : call.op === 'newTab' ? t('creative.contents') : t('creative.items')} <HelpButton entry={h(call.op === 'newTab' ? 'contents' : 'items')} /></span>
        <span class="column">
          {#each call.items as _, i (i)}
            <span class="row">
              <IdInput bind:value={call.items[i]} kind="item" {pick} placeholder={call.op === 'remove' || call.op === 'removeFromSearch' ? t('recipe.form.ingredientHint') : 'minecraft:diamond'} />
              {#if call.items.length > 1}<button type="button" class="quiet small" onclick={() => call.items.splice(i, 1)} aria-label={t('recipe.form.remove')}>×</button>{/if}
            </span>
          {/each}
          {#if call.op !== 'setIcon'}<button type="button" class="quiet small add" onclick={() => call.items.push('')}>+ {t('recipe.form.add')}</button>{/if}
        </span>
        <HelpText entry={h(call.op === 'newTab' ? 'contents' : 'items')} />
      </div>
    {/if}

    <pre class="preview">{written.code}</pre>
    <EffectNote effect="restart" />
    {#if written.missing}<p class="warn">{t('creative.missing')}</p>{/if}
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
  .creative-form {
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
