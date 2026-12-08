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
  import { MINES_LIKE, newTier, VANILLA_TIERS, wrapTier, writeTier, type TierProp } from './tier';
  import { commonTag } from '../target/tags';
  import { isLegacy } from '../target';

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

<FormShell mode={formMode.current} icon="minecraft:diamond_pickaxe" title={t('tier.title') + (editing ? ` – ${t('small.edit')}` : '')} onclose={cancel}>
    <div class="form-tools">
        <HelpToggle />
    </div>
    <HelpText entry={h('intro')} />

    <div class="field">
      <span class="label">{t('tier.name')} <HelpButton entry={h('name')} /></span>
      <input class="mono" bind:this={nameInput} bind:value={tier.name} oninput={() => (tier.name = tier.name.toLowerCase().replace(/[^a-z0-9_.:-]/g, ''))} placeholder="ruby" spellcheck="false" />
      <HelpText entry={h('name')} />
    </div>
    <!-- KubeJS 6 starts every tier from iron: no base to pick. -->
    {#if !isLegacy()}<div class="field">
      <span class="label">{t('tier.base')} <HelpButton entry={h('base')} /></span>
      <select bind:value={tier.base}>
        <option value="">{t('tier.base.none')}</option>
        {#each VANILLA_TIERS as base (base)}<option value={base}>{t(`tier.vanilla.${base}` as 'tier.vanilla.iron')}</option>{/each}
        {#if tier.base && !VANILLA_TIERS.includes(tier.base)}<option value={tier.base}>{tier.base}</option>{/if}
      </select>
      <HelpText entry={h('base')} />
    </div>{/if}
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
      <IdInput bind:value={tier.values.repairIngredient} kind="item" {pick} placeholder={`#${commonTag('gems', 'ruby')}`} />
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

  {#snippet footer()}
    <button type="button" class="secondary" onclick={cancel}>{t('dialog.cancel')}</button>
    <button type="button" onclick={apply} disabled={written.missing || applying}>{formMode.current === 'page' ? t('form.save') : editing ? t('recipe.form.apply') : t('recipe.form.insert')}</button>
  {/snippet}
</FormShell>

<style>
</style>
