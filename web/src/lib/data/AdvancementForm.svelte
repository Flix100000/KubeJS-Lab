<script lang="ts" module>
  import type { AdvancementRead } from './advancement';

  export interface AdvancementFormRequest {
    /** The advancement read from its file, or null for a new one. */
    read: AdvancementRead | null;
    before: Record<string, unknown> | null;
    save: (files: { path: string; content: string }[]) => Promise<boolean>;
    close: () => void;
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
  import { advancementMissing, advancementPath, FRAMES, newAdvancement, TRIGGERS, writeAdvancement, type Advancement, type TriggerKey } from './advancement';

  interface Props {
    request: AdvancementFormRequest;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
  }

  let { request, pick }: Props = $props();

  // Mounted fresh per request: the start values are read once on purpose.
  // svelte-ignore state_referenced_locally
  const start = request;
  const editing = start.read !== null;
  let a = $state<Advancement>(start.read ? structuredClone($state.snapshot(start.read.advancement) as Advancement) : newAdvancement());
  const keep = { title: start.read?.keepTitle ?? false, description: start.read?.keepDescription ?? false };
  const triggerKeys = Object.keys(TRIGGERS) as (keyof typeof TRIGGERS)[];
  /** The picker list for what a trigger needs. */
  const valueKind = (key: TriggerKey): PickKind | null => {
    if (key === 'other') return null;
    const v = TRIGGERS[key].value;
    return v === 'item' || v === 'block' || v === 'entity' || v === 'recipe' ? v : null;
  };

  const missing = $derived(advancementMissing(a));
  const h = (key: string) => helpFor([`help.adv.${key}`]);

  let saving = $state(false);
  async function save() {
    if (missing.length || saving) return;
    saving = true;
    try {
      const done = await start.save([{ path: advancementPath(a.id), content: writeAdvancement(a, start.before, keep) }]);
      if (done) start.close();
    } finally {
      saving = false;
    }
  }
  const cancel = () => start.close();
  function addCriterion() {
    let n = a.criteria.length + 1;
    while (a.criteria.some((c) => c.name === `step${n}`)) n++;
    a.criteria.push({ name: `step${n}`, trigger: 'has_item', value: '' });
  }
  let idInput: HTMLInputElement | undefined = $state();
  $effect(() => {
    if (!editing) idInput?.focus();
  });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="backdrop" onmousedown={cancel} onkeydown={(e) => e.key === 'Escape' && cancel()}>
  <div class="data-form" role="dialog" aria-modal="true" tabindex="-1" aria-label={t('adv.title')} onmousedown={(e) => e.stopPropagation()}>
    <header>
      <h2>{editing ? t('adv.edit') : t('adv.title')}</h2>
      <HelpToggle />
    </header>
    <HelpText entry={h('intro')} />

    <div class="field">
      <span class="label">{t('adv.id')} <HelpButton entry={h('id')} /></span>
      <input class="mono" bind:this={idInput} bind:value={a.id} disabled={editing} placeholder="kubejs:story/get_ruby" spellcheck="false" />
      <HelpText entry={h('id')} />
    </div>
    <div class="field">
      <span class="label">{t('adv.parent')} <HelpButton entry={h('parent')} /></span>
      <IdInput bind:value={a.parent} kind="advancement" {pick} placeholder={t('adv.parent.none')} />
      <HelpText entry={h('parent')} />
    </div>

    <h3>{t('adv.look')}</h3>
    <div class="field">
      <span class="label">{t('adv.icon')}</span>
      <IdInput bind:value={a.icon} kind="item" {pick} placeholder="minecraft:diamond" />
    </div>
    <div class="field">
      <span class="label">{t('adv.titleText')}</span>
      {#if keep.title}<span class="muted">{t('adv.keptText')}</span>{:else}<input bind:value={a.title} placeholder={t('adv.titleHint')} />{/if}
    </div>
    <div class="field">
      <span class="label">{t('adv.description')}</span>
      {#if keep.description}<span class="muted">{t('adv.keptText')}</span>{:else}<input bind:value={a.description} placeholder={t('adv.descriptionHint')} />{/if}
    </div>
    <div class="field">
      <span class="label">{t('adv.frame')} <HelpButton entry={h('frame')} /></span>
      <select bind:value={a.frame}>
        {#each FRAMES as frame (frame)}<option value={frame}>{t(`adv.frame.${frame}` as 'adv.frame.task')}</option>{/each}
      </select>
      <HelpText entry={h('frame')} />
    </div>
    {#if !a.parent.trim()}
      <div class="field">
        <span class="label">{t('adv.background')} <HelpButton entry={h('background')} /></span>
        <input class="mono" bind:value={a.background} placeholder="minecraft:textures/gui/advancements/backgrounds/stone.png" spellcheck="false" />
        <HelpText entry={h('background')} />
      </div>
    {/if}
    <div class="field">
      <span class="label">{t('adv.show')}</span>
      <span class="row wrap">
        <label><input type="checkbox" bind:checked={a.showToast} /> {t('adv.toast')}</label>
        <label><input type="checkbox" bind:checked={a.announce} /> {t('adv.announce')}</label>
        <label><input type="checkbox" bind:checked={a.hidden} /> {t('adv.hidden')}</label>
      </span>
    </div>

    <h3>{t('adv.todo')} <HelpButton entry={h('criteria')} /></h3>
    <HelpText entry={h('criteria')} />
    {#each a.criteria as c, i (i)}
      <div class="criterion">
        <select
          value={c.trigger}
          onchange={(e) => {
            c.trigger = (e.currentTarget as HTMLSelectElement).value as TriggerKey;
            c.value = '';
          }}
          aria-label={t('adv.trigger')}
        >
          {#each triggerKeys as key (key)}<option value={key}>{t(`adv.trigger.${key}` as 'adv.trigger.tick')}</option>{/each}
          {#if c.trigger === 'other'}<option value="other">{String(c.raw?.trigger ?? t('adv.trigger.other'))}</option>{/if}
        </select>
        {#if c.trigger !== 'other' && TRIGGERS[c.trigger].value === 'dimension'}
          <select bind:value={c.value} aria-label={t('adv.value.dimension')}>
            <option value="">{t('adv.value.dimension')}</option>
            {#each ['minecraft:overworld', 'minecraft:the_nether', 'minecraft:the_end'] as dim (dim)}<option value={dim}>{t(`adv.dimension.${dim.split(':')[1]}` as 'adv.dimension.overworld')}</option>{/each}
            {#if c.value && !['minecraft:overworld', 'minecraft:the_nether', 'minecraft:the_end'].includes(c.value)}<option value={c.value}>{c.value}</option>{/if}
          </select>
        {:else if c.trigger !== 'other' && valueKind(c.trigger)}
          <IdInput bind:value={c.value} kind={valueKind(c.trigger)!} {pick} placeholder={t(`adv.value.${TRIGGERS[c.trigger].value}` as 'adv.value.item')} />
        {:else if c.trigger === 'other'}
          <span class="muted">{t('adv.keptCriterion')}</span>
        {:else}
          <span></span>
        {/if}
        <input class="mono name" bind:value={c.name} aria-label={t('adv.criterionName')} title={t('adv.criterionName')} spellcheck="false" />
        {#if a.criteria.length > 1}<button type="button" class="quiet small" onclick={() => a.criteria.splice(i, 1)} aria-label={t('recipe.form.remove')}>×</button>{/if}
      </div>
    {/each}
    <span class="row">
      <button type="button" class="quiet small" onclick={addCriterion}>+ {t('recipe.form.add')}</button>
      {#if a.criteria.length > 1}
        <label><input type="checkbox" bind:checked={a.anyOf} /> {t('adv.anyOf')}</label>
      {/if}
    </span>

    <h3>{t('adv.rewards')}</h3>
    <div class="field">
      <span class="label">{t('adv.xp')}</span>
      <input class="num" type="number" min="0" bind:value={a.xp} />
    </div>
    <div class="field top">
      <span class="label">{t('adv.loot')} <HelpButton entry={h('loot')} /></span>
      <span class="column">
        {#each a.loot as _, i (i)}
          <span class="row"><IdInput bind:value={a.loot[i]} kind="loot" {pick} /><button type="button" class="quiet small" onclick={() => a.loot.splice(i, 1)} aria-label={t('recipe.form.remove')}>×</button></span>
        {/each}
        <button type="button" class="quiet small add" onclick={() => a.loot.push('')}>+ {t('recipe.form.add')}</button>
      </span>
      <HelpText entry={h('loot')} />
    </div>
    <div class="field top">
      <span class="label">{t('adv.recipes')} <HelpButton entry={h('recipes')} /></span>
      <span class="column">
        {#each a.recipes as _, i (i)}
          <span class="row"><IdInput bind:value={a.recipes[i]} kind="recipe" {pick} /><button type="button" class="quiet small" onclick={() => a.recipes.splice(i, 1)} aria-label={t('recipe.form.remove')}>×</button></span>
        {/each}
        <button type="button" class="quiet small add" onclick={() => a.recipes.push('')}>+ {t('recipe.form.add')}</button>
      </span>
      <HelpText entry={h('recipes')} />
    </div>

    <p class="hint">{t('data.file', { path: advancementPath(a.id) })}</p>
    <EffectNote effect="dataReload" />
    {#if missing.length}<p class="warn">{t('adv.missing')}</p>{/if}
    <div class="buttons">
      <button type="button" class="quiet" onclick={cancel}>{t('dialog.cancel')}</button>
      <button type="button" onclick={save} disabled={missing.length > 0 || saving}>{t('data.save')}</button>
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
    padding-top: 5vh;
    z-index: 25;
  }
  .data-form {
    width: min(680px, calc(100vw - 32px));
    max-height: 88vh;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: 8px;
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
  h3 {
    margin: 6px 0 0;
    font-size: 13px;
    display: flex;
    gap: 4px;
    align-items: center;
  }
  .field {
    display: grid;
    grid-template-columns: 170px 1fr;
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
  .criterion {
    display: grid;
    grid-template-columns: 200px 1fr 110px auto;
    gap: 6px;
    align-items: center;
  }
  .row {
    display: flex;
    gap: 6px;
    align-items: center;
    min-width: 0;
  }
  .wrap {
    flex-wrap: wrap;
    gap: 4px 14px;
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
  input:not([type='checkbox']),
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
  .criterion select {
    justify-self: stretch;
  }
  .num {
    width: 90px;
  }
  .muted,
  .hint {
    color: var(--muted);
    font-size: 12px;
  }
  .hint {
    margin: 0;
    word-break: break-all;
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
  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
</style>
