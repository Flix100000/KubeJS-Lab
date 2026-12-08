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
  import { BIOME_PRESETS, newOre, oreMissing, orePaths, oreScript, REPLACES, writeOre, writeOreScript } from './ore';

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
  /** The files a save writes: on Fabric a startup script in place of the biome modifier. */
  const oreFiles = (id: string) => {
    const paths = orePaths(id);
    return [paths.configured, paths.placed, oreScript() ? paths.script : paths.modifier];
  };
  const h = (key: string) => helpFor([`help.ore.${key}`]);

  let saving = $state(false);
  async function save() {
    if (missing.length || saving) return;
    saving = true;
    try {
      const paths = orePaths(ore.id);
      const text = writeOre(ore, start.files);
      const files = [
        { path: paths.configured, content: text.configured },
        { path: paths.placed, content: text.placed },
        oreScript() ? { path: paths.script, content: writeOreScript(ore) } : { path: paths.modifier, content: text.modifier },
      ];
      const done = await start.save(files);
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

<FormShell mode={formMode.current} icon="minecraft:diamond_ore" title={editing ? t('ore.edit') : t('ore.title')} onclose={cancel}>
    <div class="form-tools">
        <HelpToggle />
    </div>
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
              <IdInput bind:value={target.replaces} kind="block" {pick} placeholder="#minecraft:dirt" />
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
          <IdInput bind:value={ore.biomes} kind="other" registry="minecraft:worldgen/biome" list {pick} placeholder="minecraft:plains, minecraft:forest" />
        {/if}
      </span>
      <HelpText entry={h('biomes')} />
    </div>

    <p class="hint">{t('ore.files', { files: oreFiles(ore.id).join(', ') })}</p>
    <EffectNote effect={oreScript() ? 'restart' : 'dataRestart'} />
    <p class="hint">{t('ore.newChunks')}</p>
    {#if missing.length}<p class="warn">{t('ore.missing')}</p>{/if}

  {#snippet footer()}
    <button type="button" class="secondary" onclick={cancel}>{t('dialog.cancel')}</button>
    <button type="button" onclick={save} disabled={missing.length > 0 || saving}>{t('data.save')}</button>
  {/snippet}
</FormShell>

<style>
  .narrow {
    width: 150px;
  }
  .arrow,
  .muted,
  .hint {
    color: var(--text-muted);
    font-size: 13px;
  }
</style>
