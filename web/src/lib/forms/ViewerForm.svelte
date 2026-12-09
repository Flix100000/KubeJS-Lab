<script lang="ts" module>
  import type { ViewerAction, ViewerCall } from './viewer';

  export interface ViewerFormRequest {
    call: ViewerCall | null;
    /** The event at the cursor decides the action; null lets the form choose it. */
    action: ViewerAction | null;
    /** The event at the cursor fixes items or fluids too (`JEIEvents.hideFluids`). */
    entryType?: 'item' | 'fluid' | null;
    receiver: string;
    indent: string;
    /** No event at the cursor: the form writes it around the call. */
    wrap: boolean;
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
  import HelpButton from '../help/HelpButton.svelte';
  import HelpText from '../help/HelpText.svelte';
  import HelpToggle from '../help/HelpToggle.svelte';
  import type { Pick, PickKind } from '../Picker.svelte';
  import IdInput from '../recipes/IdInput.svelte';
  import { hasEntryType, legacyViewer, newViewerCall, viewerActions, wrapViewer, writeViewer } from './viewer';

  interface Props {
    request: ViewerFormRequest;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
  }

  let { request, pick }: Props = $props();

  // Mounted fresh per request: the start values are read once on purpose.
  // svelte-ignore state_referenced_locally
  const start = request;
  const editing = start.call !== null;
  let call = $state<ViewerCall>(start.call ? structuredClone($state.snapshot(start.call) as ViewerCall) : newViewerCall(start.action ?? 'removeEntries', start.receiver, start.entryType ?? 'item'));

  const written = $derived.by(() => {
    const { code, missing } = writeViewer(call);
    return { code: start.wrap ? wrapViewer(call, code) : code, missing };
  });
  /** What the id fields hold for this action, so the picker opens on the right tab. */
  const idKind = $derived<PickKind>(call.action === 'removeRecipes' ? 'recipe' : call.action === 'removeCategories' ? 'other' : call.entryType === 'fluid' && call.action !== 'subtypes' ? 'fluid' : 'item');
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

<FormShell mode={formMode.current} icon="minecraft:spyglass" title={editing ? t('viewer.edit') : t('viewer.title')} onclose={cancel}>
    <div class="form-tools">
        <HelpToggle />
    </div>
    <HelpText entry={h('form')} />

    <div class="field">
      <span class="label">{t('viewer.action')} <HelpButton entry={h(`action.${call.action}`)} /></span>
      <select bind:value={call.action} disabled={editing || start.action !== null}>
        {#each viewerActions() as a (a)}<option value={a}>{t(`viewer.action.${a}` as 'viewer.action.removeEntries')}</option>{/each}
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
              <IdInput bind:value={call.ids[i]} kind="other" registry="minecraft:recipe_type" {pick} placeholder="minecraft:smelting" />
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
      {#if legacyViewer() === 'REIEvents'}<p class="hint">{t('viewer.reiTitle')}</p>{/if}
    {/if}

    {#if call.action === 'removeRecipes'}
      <div class="field">
        <span class="label">{t('viewer.category')} <HelpButton entry={h('category')} /></span>
        <IdInput bind:value={call.category} kind="other" registry="minecraft:recipe_type" {pick} placeholder={legacyViewer() === 'REIEvents' ? t('viewer.categoryAll') : 'minecraft:crafting'} />
        <HelpText entry={h('category')} />
      </div>
    {/if}

    {#if call.action === 'subtypes'}
      <div class="field">
        <span class="label">{t('viewer.nbtKey')} <HelpButton entry={h('nbtKey')} /></span>
        <input class="mono" bind:value={call.nbtKey} placeholder={t('viewer.nbtKeyHint')} spellcheck="false" />
        <HelpText entry={h('nbtKey')} />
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
    <!-- A client script: the game reads it again on F3+T, not on /reload. -->
    <EffectNote effect="assets" />
    {#if written.missing}<p class="warn">{t('viewer.missing')}</p>{/if}

  {#snippet footer()}
    <button type="button" class="secondary" onclick={cancel}>{t('dialog.cancel')}</button>
    <button type="button" onclick={apply} disabled={written.missing || applying}>{formMode.current === 'page' ? t('form.save') : editing ? t('recipe.form.apply') : t('recipe.form.insert')}</button>
  {/snippet}
</FormShell>

<style>
</style>
