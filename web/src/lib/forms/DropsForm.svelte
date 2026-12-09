<script lang="ts" module>
  import type { DropsCall, DropsKind } from './drops';

  export interface DropsFormRequest {
    call: DropsCall | null;
    kind: DropsKind;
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
  import { DROPS_KINDS, namesTable, newDropsCall, writeDrops } from './drops';

  interface Props {
    request: DropsFormRequest;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
  }

  let { request, pick }: Props = $props();

  // Mounted fresh per request: the start values are read once on purpose.
  // svelte-ignore state_referenced_locally
  const start = request;
  const editing = start.call !== null;
  let call = $state<DropsCall>(start.call ? structuredClone($state.snapshot(start.call) as DropsCall) : newDropsCall(start.kind));
  const written = $derived(writeDrops(call));
  const block = $derived(call.kind === 'block');
  const table = $derived(namesTable(call.kind));
  const PLACEHOLDER: Record<DropsKind, string> = {
    block: 'minecraft:diamond_ore',
    entity: 'minecraft:zombie',
    chest: 'minecraft:chests/simple_dungeon',
    fishing: 'minecraft:gameplay/fishing/treasure',
    gift: 'minecraft:gameplay/hero_of_the_village/cleric_gift',
    generic: 'minecraft:gameplay/piglin_bartering',
  };
  const h = (key: string) => helpFor([`help.drops.${key}`]);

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

<FormShell mode={formMode.current} icon={table ? 'minecraft:chest' : 'minecraft:bone'} title={table ? (editing ? t('drops.editTable') : t('drops.titleTable')) : editing ? t('drops.edit') : t('drops.title')} onclose={cancel}>
    <div class="form-tools">
        <HelpToggle />
    </div>
    <HelpText entry={h('form')} />

    <div class="field">
      <span class="label">{t('drops.kind')}</span>
      <select bind:value={call.kind} disabled={editing}>
        {#each DROPS_KINDS as k (k)}<option value={k}>{t(`drops.kind.${k}`)}</option>{/each}
      </select>
    </div>
    <div class="field">
      <span class="label">{table ? t('drops.table') : block ? t('drops.block') : t('drops.entity')} <HelpButton entry={h(table ? 'table' : 'target')} /></span>
      {#key call.kind}
        <IdInput bind:value={call.target} kind={table ? 'loot' : block ? 'block' : 'entity'} {pick} placeholder={PLACEHOLDER[call.kind]} />
      {/key}
      <HelpText entry={h(table ? 'table' : 'target')} />
    </div>
    <div class="field">
      <span class="label">{t('drops.replace')} <HelpButton entry={h('replace')} /></span>
      <input type="checkbox" bind:checked={call.replace} />
      <HelpText entry={h('replace')} />
    </div>
    {#if !call.replace}
      <div class="field">
        <span class="label">{t('drops.clear')} <HelpButton entry={h('clear')} /></span>
        <input type="checkbox" bind:checked={call.clear} />
        <HelpText entry={h('clear')} />
      </div>
    {/if}

    {#if !table}<h3>{t('drops.when')}</h3>{/if}
    {#if block}
      <div class="field">
        <span class="label">{t('drops.tool')} <HelpButton entry={h('tool')} /></span>
        <IdInput bind:value={call.tool} kind="item" {pick} placeholder="#minecraft:pickaxes" />
        <HelpText entry={h('tool')} />
      </div>
    {/if}
    {#if !table}
      <div class="field">
        <span class="label">{block ? t('drops.playerBroke') : t('drops.playerKilled')} <HelpButton entry={h('player')} /></span>
        <input type="checkbox" bind:checked={call.playerOnly} />
        <HelpText entry={h('player')} />
      </div>
    {/if}

    <h3>{t('drops.changes')}</h3>
    {#if !table}<p class="hint">{t('drops.legacyHint')}</p>{/if}
    <div class="field top">
      <span class="label">{t('drops.add')} <HelpButton entry={h('add')} /></span>
      <span class="column">
        {#each call.add as d, i (i)}
          <span class="row">
            <IdInput bind:value={d.item} kind="item" {pick} placeholder="minecraft:emerald" />
            <input class="num" type="number" min="1" max="64" bind:value={d.count} title={t('recipe.form.count')} aria-label={t('recipe.form.count')} />
            <span class="muted">{t('drops.chance')}</span>
            <input class="num" type="number" min="0" max="1" step="0.05" bind:value={d.chance} aria-label={t('drops.chance')} />
            {#if call.add.length > 1}<button type="button" class="quiet small" onclick={() => call.add.splice(i, 1)} aria-label={t('recipe.form.remove')}>×</button>{/if}
          </span>
        {/each}
        <button type="button" class="quiet small add" onclick={() => call.add.push({ item: '', count: 1, chance: 1 })}>+ {t('recipe.form.add')}</button>
      </span>
      <HelpText entry={h('add')} />
    </div>
    {#if call.extra.length}
      <div class="field top">
        <span class="label">{t('recipe.form.extra')}</span>
        <code class="extra">{call.extra.join('\n')}</code>
      </div>
    {/if}

    <pre class="preview">{written.code}</pre>
    <EffectNote effect="reload" />
    {#if written.missing}<p class="warn">{t('drops.missing')}</p>{/if}

  {#snippet footer()}
    <button type="button" class="secondary" onclick={cancel}>{t('dialog.cancel')}</button>
    <button type="button" onclick={apply} disabled={written.missing || applying}>{formMode.current === 'page' ? t('form.save') : editing ? t('recipe.form.apply') : t('recipe.form.insert')}</button>
  {/snippet}
</FormShell>

<style>
</style>
