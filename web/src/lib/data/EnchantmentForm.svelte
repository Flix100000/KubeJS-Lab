<script lang="ts" module>
  import type { EnchantmentRead, FoundIn } from './enchantment';

  export interface EnchantmentFormRequest {
    read: EnchantmentRead | null;
    before: Record<string, unknown> | null;
    /** The enchantment tag files as they are, to add or remove the id. */
    tags: Record<FoundIn, Record<string, unknown> | null>;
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
  import { DEFAULT_EFFECT, EFFECTS, enchantmentMissing, enchantmentPath, FOUND_IN, foundInPath, ITEM_TAGS, newEnchantment, SLOTS, writeEnchantment, writeFoundIn, type EffectKey, type Enchantment } from './enchantment';

  interface Props {
    request: EnchantmentFormRequest;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
  }

  let { request }: Props = $props();

  // Mounted fresh per request: the start values are read once on purpose.
  // svelte-ignore state_referenced_locally
  const start = request;
  const editing = start.read !== null;
  let e = $state<Enchantment>(start.read ? structuredClone($state.snapshot(start.read.enchantment) as Enchantment) : newEnchantment());
  const kept = start.read?.keptEffects ?? {};
  const keptCount = Object.values(kept).reduce((sum, list) => sum + list.length, 0);
  const keepDescription = start.read?.keepDescription ?? false;
  const missing = $derived(enchantmentMissing(e, keepDescription));
  const h = (key: string) => helpFor([`help.ench.${key}`]);
  const supportedPreset = $derived(ITEM_TAGS.includes(e.supported) ? e.supported : 'other');

  function toggleSlot(slot: string) {
    e.slots = e.slots.includes(slot) ? e.slots.filter((s) => s !== slot) : [...e.slots, slot];
  }
  function addEffect(key: EffectKey) {
    e.effects.push({ key, base: DEFAULT_EFFECT[key][0], perLevel: DEFAULT_EFFECT[key][1] });
  }

  let saving = $state(false);
  async function save() {
    if (missing.length || saving) return;
    saving = true;
    try {
      const id = e.id.trim();
      const files = [{ path: enchantmentPath(id), content: writeEnchantment({ enchantment: e, keptEffects: kept, keepDescription }, start.before) }];
      for (const tag of FOUND_IN) {
        const content = writeFoundIn(start.tags[tag], id, e.found[tag]);
        if (content) files.push({ path: foundInPath(tag), content });
      }
      if (await start.save(files)) start.close();
    } finally {
      saving = false;
    }
  }
  const cancel = () => start.close();
  let idInput: HTMLInputElement | undefined = $state();
  $effect(() => {
    if (!editing) idInput?.focus();
  });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="backdrop" onmousedown={cancel} onkeydown={(ev) => ev.key === 'Escape' && cancel()}>
  <div class="data-form" role="dialog" aria-modal="true" tabindex="-1" aria-label={t('ench.title')} onmousedown={(ev) => ev.stopPropagation()}>
    <header>
      <h2>{editing ? t('ench.edit') : t('ench.title')}</h2>
      <HelpToggle />
    </header>
    <HelpText entry={h('intro')} />

    <div class="field">
      <span class="label">{t('ench.id')}</span>
      <input class="mono" bind:this={idInput} bind:value={e.id} disabled={editing} placeholder="kubejs:lifesteal" spellcheck="false" />
    </div>
    <div class="field">
      <span class="label">{t('ench.name')} <HelpButton entry={h('name')} /></span>
      {#if keepDescription}<span class="muted">{t('adv.keptText')}</span>{:else}<input bind:value={e.description} placeholder={t('ench.nameHint')} />{/if}
      <HelpText entry={h('name')} />
    </div>
    <div class="field">
      <span class="label">{t('ench.supported')} <HelpButton entry={h('supported')} /></span>
      <span class="row">
        <select
          value={supportedPreset}
          onchange={(ev) => {
            const v = (ev.currentTarget as HTMLSelectElement).value;
            e.supported = v === 'other' ? '' : v;
          }}
        >
          {#each ITEM_TAGS as tag (tag)}<option value={tag}>{t(`ench.items.${tag.split('/').pop()}` as 'ench.items.weapon')}</option>{/each}
          <option value="other">{t('ench.items.other')}</option>
        </select>
        {#if supportedPreset === 'other'}<input class="mono grow" bind:value={e.supported} placeholder="#c:tools, minecraft:stick" spellcheck="false" />{/if}
      </span>
      <HelpText entry={h('supported')} />
    </div>
    <div class="field">
      <span class="label">{t('ench.maxLevel')}</span>
      <input class="num" type="number" min="1" max="255" bind:value={e.maxLevel} />
    </div>
    <div class="field top">
      <span class="label">{t('ench.slots')} <HelpButton entry={h('slots')} /></span>
      <span class="row wrap">
        {#each SLOTS as slot (slot)}
          <label><input type="checkbox" checked={e.slots.includes(slot)} onchange={() => toggleSlot(slot)} /> {t(`ench.slot.${slot}` as 'ench.slot.any')}</label>
        {/each}
      </span>
      <HelpText entry={h('slots')} />
    </div>

    <h3>{t('ench.effects')} <HelpButton entry={h('effects')} /></h3>
    <HelpText entry={h('effects')} />
    {#each e.effects as effect, i (i)}
      <div class="effect">
        <select bind:value={effect.key} aria-label={t('ench.effects')}>
          {#each EFFECTS as key (key)}<option value={key}>{t(`ench.effect.${key}` as 'ench.effect.damage')}</option>{/each}
        </select>
        <label class="small-label">{t('ench.base')} <input class="num" type="number" step="0.1" bind:value={effect.base} /></label>
        <label class="small-label">{t('ench.perLevel')} <input class="num" type="number" step="0.1" bind:value={effect.perLevel} /></label>
        <span class="muted">{t(`ench.unit.${effect.key}` as 'ench.unit.damage')}</span>
        <button type="button" class="quiet small" onclick={() => e.effects.splice(i, 1)} aria-label={t('recipe.form.remove')}>×</button>
      </div>
    {/each}
    <span class="row">
      <select
        value=""
        onchange={(ev) => {
          const v = (ev.currentTarget as HTMLSelectElement).value as EffectKey;
          if (v) addEffect(v);
          (ev.currentTarget as HTMLSelectElement).value = '';
        }}
      >
        <option value="">+ {t('ench.addEffect')}</option>
        {#each EFFECTS as key (key)}<option value={key}>{t(`ench.effect.${key}` as 'ench.effect.damage')}</option>{/each}
      </select>
      {#if keptCount}<span class="muted">{t('ench.keptEffects', { count: String(keptCount) })}</span>{/if}
    </span>

    <h3>{t('ench.found')} <HelpButton entry={h('found')} /></h3>
    <HelpText entry={h('found')} />
    <span class="row wrap">
      {#each FOUND_IN as tag (tag)}
        <label><input type="checkbox" bind:checked={e.found[tag]} /> {t(`ench.found.${tag}` as 'ench.found.tradeable')}</label>
      {/each}
    </span>

    <h3>{t('ench.costs')} <HelpButton entry={h('costs')} /></h3>
    <HelpText entry={h('costs')} />
    <div class="field">
      <span class="label">{t('ench.weight')}</span>
      <input class="num" type="number" min="1" max="1024" bind:value={e.weight} />
    </div>
    <div class="field">
      <span class="label">{t('ench.minCost')}</span>
      <span class="row"><input class="num" type="number" bind:value={e.minBase} /><span class="muted">+</span><input class="num" type="number" bind:value={e.minPer} /><span class="muted">{t('ench.perLevelShort')}</span></span>
    </div>
    <div class="field">
      <span class="label">{t('ench.maxCost')}</span>
      <span class="row"><input class="num" type="number" bind:value={e.maxBase} /><span class="muted">+</span><input class="num" type="number" bind:value={e.maxPer} /><span class="muted">{t('ench.perLevelShort')}</span></span>
    </div>
    <div class="field">
      <span class="label">{t('ench.anvilCost')}</span>
      <input class="num" type="number" min="0" bind:value={e.anvilCost} />
    </div>
    <div class="field">
      <span class="label">{t('ench.exclusive')} <HelpButton entry={h('exclusive')} /></span>
      <input class="mono" bind:value={e.exclusive} placeholder="#minecraft:exclusive_set/damage" spellcheck="false" />
      <HelpText entry={h('exclusive')} />
    </div>

    <p class="hint">{t('data.file', { path: enchantmentPath(e.id) })}</p>
    <EffectNote effect="dataRestart" />
    {#if missing.length}<p class="warn">{t('ench.missing')}</p>{/if}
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
    width: min(700px, calc(100vw - 32px));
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
  .effect {
    display: flex;
    gap: 8px;
    align-items: center;
    flex-wrap: wrap;
  }
  .small-label {
    display: flex;
    gap: 4px;
    align-items: center;
    color: var(--muted);
    font-size: 12px;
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
  .grow {
    flex: 1;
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
  .num {
    width: 80px;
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
