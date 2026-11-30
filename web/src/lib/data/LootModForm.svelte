<script lang="ts" module>
  import type { LootMod } from './lootmod';

  export interface LootModFormRequest {
    /** The modifier read from its files, or null for a new one. */
    mod: LootMod | null;
    readText: (path: string) => Promise<string | null>;
    /** Shows the files and writes them; resolves false to go back to the form. */
    save: (files: { path: string; content: string }[]) => Promise<boolean>;
    close: () => void;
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
  import { COMMON_TABLES, extraTablePath, GLOBAL_LIST_PATH, lootModMissing, modifierPath, newLootAdd, newLootMod, writeLootMod } from './lootmod';

  interface Props {
    request: LootModFormRequest;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
  }
  let { request, pick }: Props = $props();

  // svelte-ignore state_referenced_locally
  const start = request;
  const editing = start.mod !== null;
  let mod = $state<LootMod>(start.mod ? structuredClone($state.snapshot(start.mod) as LootMod) : newLootMod());
  const missing = $derived(lootModMissing(mod));
  const h = (key: string) => helpFor([`help.lootmod.${key}`]);
  const shortTable = (id: string) => id.replace(/^minecraft:/, '').replace(/^chests\//, '').replace(/^entities\//, '');

  function addPreset(table: string) {
    if (!table || mod.targets.includes(table)) return;
    const empty = mod.targets.findIndex((x) => !x.trim());
    if (empty >= 0) mod.targets[empty] = table;
    else mod.targets.push(table);
  }

  let saving = $state(false);
  async function save() {
    if (missing || saving) return;
    saving = true;
    try {
      const before = { modifier: await start.readText(modifierPath(mod.id)), table: await start.readText(extraTablePath(mod.id)), list: await start.readText(GLOBAL_LIST_PATH) };
      if (await start.save(writeLootMod(mod, before))) start.close();
    } finally {
      saving = false;
    }
  }
  const cancel = () => start.close();
</script>

<FormShell mode={formMode.current} icon="minecraft:chest_minecart" title={editing ? t('lootmod.edit') : t('lootmod.title')} onclose={cancel}>
    <div class="form-tools">
        <HelpToggle />
    </div>
    <HelpText entry={h('intro')} />

    <div class="field">
      <span class="label">{t('lootmod.id')} <HelpButton entry={h('id')} /></span>
      <input class="mono" bind:value={mod.id} disabled={editing} placeholder="kubejs:dungeon_rubies" spellcheck="false" />
      <HelpText entry={h('id')} />
    </div>

    <div class="field top">
      <span class="label">{t('lootmod.targets')} <HelpButton entry={h('targets')} /></span>
      <span class="column">
        {#each mod.targets as _, i (i)}
          <span class="row">
            <IdInput bind:value={mod.targets[i]} kind="loot" {pick} placeholder="minecraft:chests/simple_dungeon" />
            {#if mod.targets.length > 1}<button type="button" class="quiet small" onclick={() => mod.targets.splice(i, 1)} aria-label={t('recipe.form.remove')}>×</button>{/if}
          </span>
        {/each}
        <span class="row">
          <button type="button" class="quiet small" onclick={() => mod.targets.push('')}>+ {t('recipe.form.add')}</button>
          <select value="" onchange={(e) => { const s = e.currentTarget as HTMLSelectElement; addPreset(s.value); s.value = ''; }}>
            <option value="">{t('lootmod.presets')}</option>
            {#each COMMON_TABLES as table (table)}<option value={table}>{shortTable(table)}</option>{/each}
          </select>
        </span>
      </span>
      <HelpText entry={h('targets')} />
    </div>

    <div class="field top">
      <span class="label">{t('lootmod.items')} <HelpButton entry={h('items')} /></span>
      <span class="column">
        <span class="row heads">
          <span class="grow">{t('lootmod.item')}</span>
          <span class="count-head">{t('lootmod.count')}</span>
          <span class="num-head">{t('lootmod.chance')}</span>
        </span>
        {#each mod.adds as add, i (i)}
          <span class="row">
            <IdInput bind:value={add.item} kind="item" {pick} placeholder="minecraft:diamond" />
            <input class="num" type="number" min="1" max="64" bind:value={add.min} aria-label={t('lootmod.min')} />
            <span class="muted">–</span>
            <input class="num" type="number" min="1" max="64" bind:value={add.max} aria-label={t('lootmod.max')} />
            <input class="num" type="number" min="0" max="1" step="0.05" bind:value={add.chance} aria-label={t('lootmod.chance')} />
            {#if mod.adds.length > 1}<button type="button" class="quiet small" onclick={() => mod.adds.splice(i, 1)} aria-label={t('recipe.form.remove')}>×</button>{/if}
          </span>
        {/each}
        <button type="button" class="quiet small add" onclick={() => mod.adds.push(newLootAdd())}>+ {t('recipe.form.add')}</button>
      </span>
      <HelpText entry={h('items')} />
    </div>

    <EffectNote effect="dataReload" />
    {#if missing}<p class="warn">{t('lootmod.missing')}</p>{/if}

  {#snippet footer()}
    <button type="button" class="secondary" onclick={cancel}>{t('dialog.cancel')}</button>
    <button type="button" onclick={save} disabled={missing || saving}>{t('data.save')}</button>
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
  .column {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
  .row {
    display: flex;
    gap: 6px;
    align-items: center;
    min-width: 0;
  }
  .row > :global(.id) {
    flex: 1 1 200px;
  }
  .heads {
    font-size: 11px;
    color: var(--text-muted);
  }
  .grow {
    flex: 1;
  }
  .count-head {
    width: 130px;
  }
  .num-head {
    width: 64px;
  }
  .mono {
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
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
  .num {
    width: 58px;
  }
  .muted {
    color: var(--text-muted);
  }
  .small {
    padding: 2px 8px;
  }
  .add {
    align-self: flex-start;
  }
  .warn {
    margin: 0;
    color: var(--error);
    font-size: 12px;
  }
</style>
