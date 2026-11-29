<script lang="ts" module>
  import type { BiomeChange } from './biome';

  export interface BiomeFormRequest {
    /** The change read from its file, or null for a new one. */
    change: BiomeChange | null;
    /** The file as it is, so unknown keys survive. */
    before: Record<string, unknown> | null;
    /** Shows the file and writes it; resolves false to go back to the form. */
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
  import { BIOME_CHANGE_KINDS, BIOME_TAGS, biomeChangeMissing, biomeChangePath, newBiomeChange, newSpawn, STEPS, writeBiomeChange } from './biome';

  interface Props {
    request: BiomeFormRequest;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
  }

  let { request, pick }: Props = $props();

  // Mounted fresh per request: the start values are read once on purpose.
  // svelte-ignore state_referenced_locally
  const start = request;
  const editing = start.change !== null;
  let change = $state<BiomeChange>(start.change ? structuredClone($state.snapshot(start.change) as BiomeChange) : newBiomeChange());
  const biomePreset = $derived(BIOME_TAGS.includes(change.biomes) ? change.biomes : 'other');
  const missing = $derived(biomeChangeMissing(change));
  const h = (key: string) => helpFor([`help.biome.${key}`]);
  const tagLabel = (tag: string) => t(`biome.tag.${tag.replace(/^#[a-z]+:is_/, '')}` as 'biome.tag.overworld');

  /** Adds a biome from the picker to the list (a tag replaces it: tags cannot be mixed). */
  async function pickBiome() {
    const chosen = await pick('other', 'minecraft:worldgen/biome');
    if (!chosen) return;
    const id = chosen.prefix + chosen.id;
    const now = change.biomes.trim();
    change.biomes = id.startsWith('#') || !now || now.startsWith('#') ? id : `${now}, ${id}`;
  }

  let saving = $state(false);
  async function save() {
    if (missing.length || saving) return;
    saving = true;
    try {
      const done = await start.save([{ path: biomeChangePath(change.id), content: writeBiomeChange(change, start.before) }]);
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
  <div class="data-form" role="dialog" aria-modal="true" tabindex="-1" aria-label={t('biome.title')} onmousedown={(e) => e.stopPropagation()}>
    <header>
      <h2>{editing ? t('biome.edit') : t('biome.title')}</h2>
      <HelpToggle />
    </header>
    <HelpText entry={h('intro')} />

    <div class="field">
      <span class="label">{t('biome.kind')} <HelpButton entry={h(`kind.${change.kind}`)} /></span>
      <select bind:value={change.kind}>
        {#each BIOME_CHANGE_KINDS as kind (kind)}<option value={kind}>{t(`biome.kind.${kind}`)}</option>{/each}
      </select>
      <HelpText entry={h(`kind.${change.kind}`)} />
    </div>

    <div class="field">
      <span class="label">{t('biome.id')} <HelpButton entry={h('id')} /></span>
      <input class="mono" bind:this={idInput} bind:value={change.id} disabled={editing} placeholder="kubejs:more_wolves" spellcheck="false" />
      <HelpText entry={h('id')} />
    </div>

    <div class="field">
      <span class="label">{t('biome.biomes')} <HelpButton entry={h('biomes')} /></span>
      <span class="row">
        <select
          value={biomePreset}
          onchange={(e) => {
            const v = (e.currentTarget as HTMLSelectElement).value;
            change.biomes = v === 'other' ? '' : v;
          }}
        >
          {#each BIOME_TAGS as tag (tag)}<option value={tag}>{tagLabel(tag)}</option>{/each}
          <option value="other">{t('biome.biomes.other')}</option>
        </select>
        {#if biomePreset === 'other'}
          <input class="mono grow" bind:value={change.biomes} placeholder="minecraft:plains, minecraft:forest" spellcheck="false" />
          <button type="button" class="quiet small" onclick={pickBiome} title={t('biome.pickBiome')} aria-label={t('biome.pickBiome')}>⌕</button>
        {/if}
      </span>
      <HelpText entry={h('biomes')} />
    </div>

    {#if change.kind === 'addSpawns'}
      <div class="field top">
        <span class="label">{t('biome.spawns')} <HelpButton entry={h('spawns')} /></span>
        <span class="column">
          <span class="row heads">
            <span class="grow">{t('biome.mob')}</span>
            <span class="num-head">{t('biome.weight')}</span>
            <span class="num-head group-head">{t('biome.group')}</span>
          </span>
          {#each change.spawns as spawn, i (i)}
            <span class="row">
              <IdInput bind:value={spawn.entity} kind="entity" {pick} placeholder="minecraft:wolf" />
              <input class="num" type="number" min="1" bind:value={spawn.weight} aria-label={t('biome.weight')} title={t('biome.weight')} />
              <input class="num small-num" type="number" min="1" bind:value={spawn.min} aria-label={t('biome.min')} title={t('biome.min')} />
              <span class="muted">–</span>
              <input class="num small-num" type="number" min="1" bind:value={spawn.max} aria-label={t('biome.max')} title={t('biome.max')} />
              {#if change.spawns.length > 1}<button type="button" class="quiet small" onclick={() => change.spawns.splice(i, 1)} aria-label={t('recipe.form.remove')}>×</button>{/if}
            </span>
          {/each}
          <button type="button" class="quiet small add" onclick={() => change.spawns.push(newSpawn())}>+ {t('recipe.form.add')}</button>
        </span>
        <HelpText entry={h('spawns')} />
      </div>
    {:else}
      {@const features = change.kind === 'removeFeatures'}
      <div class="field top">
        <span class="label">{features ? t('biome.features') : t('biome.mobs')} <HelpButton entry={h(features ? 'features' : 'mobs')} /></span>
        <span class="column">
          {#each change.ids as _, i (i)}
            <span class="row">
              {#if features}
                <IdInput bind:value={change.ids[i]} kind="other" pick={(k) => pick(k, 'minecraft:worldgen/placed_feature')} placeholder="minecraft:ore_diamond" />
              {:else}
                <IdInput bind:value={change.ids[i]} kind="entity" {pick} placeholder="minecraft:phantom" />
              {/if}
              {#if change.ids.length > 1}<button type="button" class="quiet small" onclick={() => change.ids.splice(i, 1)} aria-label={t('recipe.form.remove')}>×</button>{/if}
            </span>
          {/each}
          <button type="button" class="quiet small add" onclick={() => change.ids.push('')}>+ {t('recipe.form.add')}</button>
        </span>
        <HelpText entry={h(features ? 'features' : 'mobs')} />
      </div>
      {#if features}
        <div class="field">
          <span class="label">{t('biome.step')} <HelpButton entry={h('step')} /></span>
          <select bind:value={change.step}>
            <option value="">{t('biome.step.all')}</option>
            {#each STEPS as step (step)}<option value={step}>{step}</option>{/each}
          </select>
          <HelpText entry={h('step')} />
        </div>
      {/if}
    {/if}

    <p class="hint">{t('biome.file', { file: biomeChangePath(change.id) })}</p>
    <EffectNote effect="dataRestart" />
    <p class="hint">{change.kind === 'removeFeatures' ? t('biome.newChunks') : t('biome.spawnNote')}</p>
    {#if missing.length}<p class="warn">{t(missing.includes('biomes') ? 'biome.missingBiomes' : 'biome.missing')}</p>{/if}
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
  .row > :global(.id) {
    flex: 1 1 200px;
  }
  .heads {
    font-size: 11px;
    color: var(--muted);
  }
  .num-head {
    width: 80px;
  }
  /* Over the two inputs "from – to" of the group size. */
  .group-head {
    width: 140px;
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
  .small-num {
    width: 56px;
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
