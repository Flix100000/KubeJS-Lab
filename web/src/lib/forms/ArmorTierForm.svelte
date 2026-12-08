<script lang="ts" module>
  import type { ArmorTierCall } from './armorTier';

  export interface ArmorTierFormRequest {
    call: ArmorTierCall | null;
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
  import { ARMOR_SLOTS, newArmorTier, VANILLA_ARMOR, wrapArmorTier, writeArmorTier, type ArmorProp } from './armorTier';
  import { commonTag } from '../target/tags';

  interface Props {
    request: ArmorTierFormRequest;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
  }

  let { request, pick }: Props = $props();

  // Mounted fresh per request: the start values are read once on purpose.
  // svelte-ignore state_referenced_locally
  const start = request;
  const editing = start.call !== null;
  let tier = $state<ArmorTierCall>(start.call ? structuredClone($state.snapshot(start.call) as ArmorTierCall) : newArmorTier(start.receiver));

  const written = $derived.by(() => {
    const w = writeArmorTier(tier, start.wrap ? '' : start.indent);
    return { code: start.wrap ? wrapArmorTier(tier.receiver, w.code) : w.code, missing: w.missing };
  });
  const h = (key: string) => helpFor([`help.armorTier.${key}`]);
  const NUMBER_FIELDS: { prop: ArmorProp; step: string }[] = [
    { prop: 'durabilityMultiplier', step: '1' },
    { prop: 'enchantmentValue', step: '1' },
    { prop: 'toughness', step: '0.5' },
    { prop: 'knockbackResistance', step: '0.1' },
  ];
  const baseKnown = $derived(!tier.base || VANILLA_ARMOR.includes(tier.base));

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

<FormShell mode={formMode.current} icon="minecraft:diamond_chestplate" title={t('armorTier.title') + (editing ? ` – ${t('small.edit')}` : '')} onclose={cancel}>
    <div class="form-tools">
        <HelpToggle />
    </div>
    <HelpText entry={h('intro')} />

    <div class="field">
      <span class="label">{t('tier.name')} <HelpButton entry={h('name')} /></span>
      <input class="mono" bind:this={nameInput} bind:value={tier.name} oninput={() => (tier.name = tier.name.toLowerCase().replace(/[^a-z0-9_.:-]/g, ''))} placeholder="ruby" spellcheck="false" />
      <HelpText entry={h('name')} />
    </div>
    <div class="field">
      <span class="label">{t('tier.base')} <HelpButton entry={h('base')} /></span>
      <select bind:value={tier.base}>
        <option value="">{t('armorTier.base.default')}</option>
        {#each VANILLA_ARMOR as m (m)}<option value={m}>{t(`armorTier.vanilla.${m}` as 'armorTier.vanilla.iron')}</option>{/each}
        {#if !baseKnown}<option value={tier.base}>{tier.base}</option>{/if}
      </select>
      <HelpText entry={h('base')} />
    </div>
    <div class="field">
      <span class="label">{t('armorTier.protection')} <HelpButton entry={h('protection')} /></span>
      <span class="row">
        {#each ARMOR_SLOTS as slot, i (slot)}
          <label class="slot">
            <span class="muted">{t(`armorTier.slot.${slot}` as 'armorTier.slot.boots')}</span>
            <input class="num" type="number" min="0" step="1" value={tier.slots[i]} oninput={(e) => (tier.slots[i] = (e.currentTarget as HTMLInputElement).value)} />
          </label>
        {/each}
      </span>
      <HelpText entry={h('protection')} />
    </div>
    {#each NUMBER_FIELDS as f (f.prop)}
      <div class="field">
        <span class="label">{t(`armorTier.prop.${f.prop}` as 'armorTier.prop.toughness')} <HelpButton entry={h(f.prop)} /></span>
        <span class="row">
          <input class="num" type="number" min="0" step={f.step} value={tier.values[f.prop]} oninput={(e) => (tier.values[f.prop] = (e.currentTarget as HTMLInputElement).value)} />
          <span class="muted">{t(`armorTier.example.${f.prop}` as 'armorTier.example.toughness')}</span>
        </span>
        <HelpText entry={h(f.prop)} />
      </div>
    {/each}
    <div class="field">
      <span class="label">{t('armorTier.prop.repairIngredient')} <HelpButton entry={h('repairIngredient')} /></span>
      <IdInput bind:value={tier.values.repairIngredient} kind="item" {pick} placeholder={`#${commonTag('gems', 'ruby')}`} />
      <HelpText entry={h('repairIngredient')} />
    </div>
    <div class="field">
      <span class="label">{t('armorTier.prop.equipSound')} <HelpButton entry={h('equipSound')} /></span>
      <IdInput bind:value={tier.values.equipSound} kind="other" pick={(k) => pick(k, 'minecraft:sound_event')} placeholder="minecraft:item.armor.equip_diamond" />
      <HelpText entry={h('equipSound')} />
    </div>
    {#if tier.extra.length}
      <div class="field top">
        <span class="label">{t('recipe.form.extra')}</span>
        <code class="extra">{tier.extra.join('\n')}</code>
      </div>
    {/if}

    <p class="hint">{t('armorTier.useHint', { name: tier.name.trim() || 'ruby' })}</p>
    <pre class="preview">{written.code}</pre>
    <EffectNote effect="restart" />
    {#if written.missing}<p class="warn">{t('tier.missing')}</p>{/if}

  {#snippet footer()}
    <button type="button" class="secondary" onclick={cancel}>{t('dialog.cancel')}</button>
    <button type="button" onclick={apply} disabled={written.missing || applying}>{formMode.current === 'page' ? t('form.save') : editing ? t('recipe.form.apply') : t('recipe.form.insert')}</button>
  {/snippet}
</FormShell>

<style>
  .slot {
    display: inline-flex;
    flex-direction: column;
    gap: 2px;
  }
</style>
