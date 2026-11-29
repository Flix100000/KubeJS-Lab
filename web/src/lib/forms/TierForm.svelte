<script lang="ts" module>
  import type { TierCall } from './tier';

  export interface TierFormRequest {
    call: TierCall | null;
    receiver: string;
    indent: string;
    /** Whether the event must be written around the call (no event at the cursor). */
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
  import { MINES_LIKE, newTier, VANILLA_TIERS, wrapTier, writeTier, type TierProp } from './tier';

  interface Props {
    request: TierFormRequest;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
  }

  let { request, pick }: Props = $props();

  // Mounted fresh per request: the start values are read once on purpose.
  // svelte-ignore state_referenced_locally
  const start = request;
  const editing = start.call !== null;
  let tier = $state<TierCall>(start.call ? structuredClone($state.snapshot(start.call) as TierCall) : newTier(start.receiver));

  const written = $derived.by(() => {
    const w = writeTier(tier, start.wrap ? '' : start.indent);
    return { code: start.wrap ? wrapTier(tier.receiver, w.code) : w.code, missing: w.missing };
  });
  const h = (key: string) => helpFor([`help.tier.${key}`]);
  const NUMBER_FIELDS: { prop: TierProp; step: string }[] = [
    { prop: 'uses', step: '1' },
    { prop: 'speed', step: '0.5' },
    { prop: 'attackDamageBonus', step: '0.5' },
    { prop: 'enchantmentValue', step: '1' },
  ];
  const minesLikeKnown = $derived(!tier.values.incorrectBlocksForDropsTag || MINES_LIKE.some((m) => m.tag === tier.values.incorrectBlocksForDropsTag));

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
  let nameInput: HTMLInputElement | undefined = $state();
  $effect(() => {
    nameInput?.focus();
  });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="backdrop" onmousedown={cancel} onkeydown={(e) => e.key === 'Escape' && cancel()}>
  <div class="tier-form" role="dialog" aria-modal="true" tabindex="-1" aria-label={t('tier.title')} onmousedown={(e) => e.stopPropagation()}>
    <header>
      <h2>{t('tier.title')}{editing ? ` – ${t('small.edit')}` : ''}</h2>
      <HelpToggle />
    </header>
    <HelpText entry={h('intro')} />

    <div class="field">
      <span class="label">{t('tier.name')} <HelpButton entry={h('name')} /></span>
      <input class="mono" bind:this={nameInput} bind:value={tier.name} oninput={() => (tier.name = tier.name.toLowerCase().replace(/[^a-z0-9_.:-]/g, ''))} placeholder="ruby" spellcheck="false" />
      <HelpText entry={h('name')} />
    </div>
    <div class="field">
      <span class="label">{t('tier.base')} <HelpButton entry={h('base')} /></span>
      <select bind:value={tier.base}>
        <option value="">{t('tier.base.none')}</option>
        {#each VANILLA_TIERS as base (base)}<option value={base}>{t(`tier.vanilla.${base}` as 'tier.vanilla.iron')}</option>{/each}
        {#if tier.base && !VANILLA_TIERS.includes(tier.base)}<option value={tier.base}>{tier.base}</option>{/if}
      </select>
      <HelpText entry={h('base')} />
    </div>
    {#each NUMBER_FIELDS as f (f.prop)}
      <div class="field">
        <span class="label">{t(`tier.prop.${f.prop}` as 'tier.prop.uses')} <HelpButton entry={h(f.prop)} /></span>
        <span class="row">
          <input class="num" type="number" min="0" step={f.step} value={tier.values[f.prop]} oninput={(e) => (tier.values[f.prop] = (e.currentTarget as HTMLInputElement).value)} />
          <span class="muted">{t(`tier.example.${f.prop}` as 'tier.example.uses')}</span>
        </span>
        <HelpText entry={h(f.prop)} />
      </div>
    {/each}
    <div class="field">
      <span class="label">{t('tier.prop.repairIngredient')} <HelpButton entry={h('repairIngredient')} /></span>
      <IdInput bind:value={tier.values.repairIngredient} kind="item" {pick} placeholder="#c:gems/ruby" />
      <HelpText entry={h('repairIngredient')} />
    </div>
    <div class="field">
      <span class="label">{t('tier.prop.incorrectBlocksForDropsTag')} <HelpButton entry={h('incorrectBlocksForDropsTag')} /></span>
      <select bind:value={tier.values.incorrectBlocksForDropsTag}>
        <option value="">{tier.base ? t('tier.minesLike.base') : t('recipe.form.unset')}</option>
        {#each MINES_LIKE as m (m.tag)}<option value={m.tag}>{t(`tier.vanilla.${m.tier}` as 'tier.vanilla.iron')}</option>{/each}
        {#if !minesLikeKnown}<option value={tier.values.incorrectBlocksForDropsTag}>{tier.values.incorrectBlocksForDropsTag}</option>{/if}
      </select>
      <HelpText entry={h('incorrectBlocksForDropsTag')} />
    </div>
    {#if tier.extra.length}
      <div class="field top">
        <span class="label">{t('recipe.form.extra')}</span>
        <code class="extra">{tier.extra.join('\n')}</code>
      </div>
    {/if}

    <p class="hint">{t('tier.useHint', { name: tier.name.trim() || 'ruby' })}</p>
    <pre class="preview">{written.code}</pre>
    <EffectNote effect="restart" />
    {#if written.missing}<p class="warn">{t('tier.missing')}</p>{/if}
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
  .tier-form {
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
  .row {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .mono,
  .extra {
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
  }
  .extra {
    color: var(--muted);
    white-space: pre-wrap;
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
