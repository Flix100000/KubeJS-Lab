<script lang="ts" module>
  import type { Ore, OreFiles } from './ore';

  export interface OreFormRequest {
    /** The ore read from its files, or null for a new one. */
    ore: Ore | null;
    /** The files as they are, so unknown keys survive. */
    files: OreFiles;
    /** Shows the three files and writes them; resolves false to go back to the form. */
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
  import { BIOME_PRESETS, newOre, oreMissing, orePaths, REPLACES, writeOre } from './ore';

  interface Props {
    request: OreFormRequest;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
  }

  let { request, pick }: Props = $props();

  // Mounted fresh per request: the start values are read once on purpose.
  // svelte-ignore state_referenced_locally
  const start = request;
  const editing = start.ore !== null;
  let ore = $state<Ore>(start.ore ? structuredClone($state.snapshot(start.ore) as Ore) : newOre());
  const presetKeys = REPLACES.map((r) => r.key);
  const biomePreset = $derived(BIOME_PRESETS.includes(ore.biomes) ? ore.biomes : 'other');

  const missing = $derived(oreMissing(ore));
  const h = (key: string) => helpFor([`help.ore.${key}`]);

  let saving = $state(false);
  async function save() {
    if (missing.length || saving) return;
    saving = true;
    try {
      const paths = orePaths(ore.id);
      const text = writeOre(ore, start.files);
      const done = await start.save([
        { path: paths.configured, content: text.configured },
        { path: paths.placed, content: text.placed },
        { path: paths.modifier, content: text.modifier },
      ]);
      if (done) start.close();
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
<div class="backdrop" onmousedown={cancel} onkeydown={(e) => e.key === 'Escape' && cancel()}>
  <div class="data-form" role="dialog" aria-modal="true" tabindex="-1" aria-label={t('ore.title')} onmousedown={(e) => e.stopPropagation()}>
    <header>
      <h2>{editing ? t('ore.edit') : t('ore.title')}</h2>
      <HelpToggle />
    </header>
    <HelpText entry={h('intro')} />

    <div class="field">
      <span class="label">{t('ore.id')} <HelpButton entry={h('id')} /></span>
      <input class="mono" bind:this={idInput} bind:value={ore.id} disabled={editing} placeholder="kubejs:ruby_ore" spellcheck="false" />
      <HelpText entry={h('id')} />
    </div>

    <div class="field top">
      <span class="label">{t('ore.targets')} <HelpButton entry={h('targets')} /></span>
      <span class="column">
        {#each ore.targets as target, i (i)}
          <span class="row">
            <select
              value={presetKeys.includes(target.replaces) ? target.replaces : 'other'}
              onchange={(e) => {
                const v = (e.currentTarget as HTMLSelectElement).value;
                target.replaces = v === 'other' ? '#' : v;
              }}
              aria-label={t('ore.replaces')}
            >
              {#each presetKeys as key (key)}<option value={key}>{t(`ore.replaces.${key}` as 'ore.replaces.stone')}</option>{/each}
              <option value="other">{t('ore.replaces.other')}</option>
            </select>
            {#if !presetKeys.includes(target.replaces)}
              <input class="mono narrow" bind:value={target.replaces} placeholder="#minecraft:dirt" spellcheck="false" aria-label={t('ore.replaces')} />
            {/if}
            <span class="arrow">→</span>
            <IdInput bind:value={target.block} kind="block" {pick} placeholder="kubejs:ruby_ore" />
            {#if ore.targets.length > 1}<button type="button" class="quiet small" onclick={() => ore.targets.splice(i, 1)} aria-label={t('recipe.form.remove')}>×</button>{/if}
          </span>
        {/each}
        <button type="button" class="quiet small add" onclick={() => ore.targets.push({ replaces: 'stone', block: '' })}>+ {t('recipe.form.add')}</button>
      </span>
      <HelpText entry={h('targets')} />
    </div>

    <div class="field">
      <span class="label">{t('ore.size')} <HelpButton entry={h('size')} /></span>
      <span class="row"><input class="num" type="number" min="1" max="64" bind:value={ore.size} /><span class="muted">{t('ore.size.example')}</span></span>
      <HelpText entry={h('size')} />
    </div>
    <div class="field">
      <span class="label">{t('ore.frequency')} <HelpButton entry={h('frequency')} /></span>
      <span class="row">
        <select bind:value={ore.frequency}>
          <option value="count">{t('ore.frequency.count')}</option>
          <option value="rarity">{t('ore.frequency.rarity')}</option>
        </select>
        {#if ore.frequency === 'count'}
          <input class="num" type="number" min="1" bind:value={ore.count} />
        {:else}
          <input class="num" type="number" min="1" bind:value={ore.rarity} />
        {/if}
      </span>
      <HelpText entry={h('frequency')} />
    </div>
    <div class="field">
      <span class="label">{t('ore.height')} <HelpButton entry={h('height')} /></span>
      <span class="row">
        <select bind:value={ore.shape}>
          <option value="trapezoid">{t('ore.shape.trapezoid')}</option>
          <option value="uniform">{t('ore.shape.uniform')}</option>
        </select>
        <span class="muted">Y</span>
        <input class="num" type="number" min="-64" max="320" bind:value={ore.min} aria-label={t('ore.min')} />
        <span class="muted">–</span>
        <input class="num" type="number" min="-64" max="320" bind:value={ore.max} aria-label={t('ore.max')} />
      </span>
      <HelpText entry={h('height')} />
    </div>
    <div class="field">
      <span class="label">{t('ore.discard')} <HelpButton entry={h('discard')} /></span>
      <input class="num" type="number" min="0" max="1" step="0.1" bind:value={ore.discard} />
      <HelpText entry={h('discard')} />
    </div>
    <div class="field">
      <span class="label">{t('ore.biomes')} <HelpButton entry={h('biomes')} /></span>
      <span class="row">
        <select
          value={biomePreset}
          onchange={(e) => {
            const v = (e.currentTarget as HTMLSelectElement).value;
            ore.biomes = v === 'other' ? '#' : v;
          }}
        >
          {#each BIOME_PRESETS as preset (preset)}<option value={preset}>{t(`ore.biomes.${preset.split('_').pop()}` as 'ore.biomes.overworld')}</option>{/each}
          <option value="other">{t('ore.biomes.other')}</option>
        </select>
        {#if biomePreset === 'other'}
          <input class="mono grow" bind:value={ore.biomes} placeholder="#minecraft:is_mountain, minecraft:plains" spellcheck="false" />
        {/if}
      </span>
      <HelpText entry={h('biomes')} />
    </div>

    <p class="hint">{t('ore.files', { files: Object.values(orePaths(ore.id)).join(', ') })}</p>
    <EffectNote effect="dataRestart" />
    <p class="hint">{t('ore.newChunks')}</p>
    {#if missing.length}<p class="warn">{t('ore.missing')}</p>{/if}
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
    gap: 6px;
    align-items: center;
    min-width: 0;
  }
  .column {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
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
  select {
    justify-self: start;
  }
  .num {
    width: 80px;
  }
  .narrow {
    width: 150px;
  }
  .arrow,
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
