<script lang="ts" module>
  import type { TrimMaterial } from './trim';

  export interface TrimFormRequest {
    /** The material read from its file, or null for a new one. */
    trim: TrimMaterial | null;
    readText: (path: string) => Promise<string | null>;
    /** Shows the text files and writes them; resolves false to go back to the form. */
    save: (files: { path: string; content: string }[]) => Promise<boolean>;
    close: () => void;
  }
</script>

<script lang="ts">
  import { writeAsset } from '../api';
  import { t } from '../i18n.svelte';
  import { helpFor } from '../help.svelte';
  import EffectNote from '../help/EffectNote.svelte';
  import HelpButton from '../help/HelpButton.svelte';
  import HelpText from '../help/HelpText.svelte';
  import HelpToggle from '../help/HelpToggle.svelte';
  import type { Pick, PickKind } from '../Picker.svelte';
  import IdInput from '../recipes/IdInput.svelte';
  import { newTrim, palettePath, shades, TRIM_ATLAS_PATH, TRIM_TAG_PATH, trimPath, validTrimId, writeTrim } from './trim';

  interface Props {
    request: TrimFormRequest;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
  }
  let { request, pick }: Props = $props();

  // svelte-ignore state_referenced_locally
  const start = request;
  const editing = start.trim !== null;
  let trim = $state<TrimMaterial>(start.trim ? { ...start.trim } : newTrim());
  const palette = $derived(shades(trim.color));
  const missing = $derived(!validTrimId(trim.id) || !trim.ingredient.trim());
  const h = (key: string) => helpFor([`help.trim.${key}`]);

  /** The 8×1 palette as a PNG. */
  function palettePng(): Promise<Blob | null> {
    const c = document.createElement('canvas');
    c.width = 8;
    c.height = 1;
    const ctx = c.getContext('2d')!;
    palette.forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.fillRect(i, 0, 1, 1);
    });
    return new Promise((ok) => c.toBlob(ok, 'image/png'));
  }

  let saving = $state(false);
  let saveError = $state('');
  async function save() {
    if (missing || saving) return;
    saving = true;
    saveError = '';
    try {
      const before = { material: await start.readText(trimPath(trim.id)), tag: await start.readText(TRIM_TAG_PATH), atlas: await start.readText(TRIM_ATLAS_PATH) };
      if (!(await start.save(writeTrim(trim, before)))) return;
      const png = await palettePng();
      if (png) await writeAsset(palettePath(trim.id), png);
      start.close();
    } catch (error) {
      saveError = String(error instanceof Error ? error.message : error);
    } finally {
      saving = false;
    }
  }
  const cancel = () => start.close();
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="backdrop" onmousedown={cancel} onkeydown={(e) => e.key === 'Escape' && cancel()}>
  <div class="data-form" role="dialog" aria-modal="true" tabindex="-1" aria-label={t('trim.title')} onmousedown={(e) => e.stopPropagation()}>
    <header>
      <h2>{editing ? t('trim.edit') : t('trim.title')}</h2>
      <HelpToggle />
    </header>
    <HelpText entry={h('intro')} />

    <div class="field">
      <span class="label">{t('trim.id')} <HelpButton entry={h('id')} /></span>
      <input class="mono" bind:value={trim.id} disabled={editing} placeholder="kubejs:ruby" spellcheck="false" />
      <HelpText entry={h('id')} />
    </div>
    <div class="field">
      <span class="label">{t('trim.ingredient')} <HelpButton entry={h('ingredient')} /></span>
      <IdInput bind:value={trim.ingredient} kind="item" {pick} placeholder="kubejs:ruby" />
      <HelpText entry={h('ingredient')} />
    </div>
    <div class="field">
      <span class="label">{t('trim.name')}</span>
      <input bind:value={trim.name} placeholder={t('trim.nameHint')} />
    </div>
    <div class="field">
      <span class="label">{t('trim.color')} <HelpButton entry={h('color')} /></span>
      <span class="row">
        <input type="color" bind:value={trim.color} />
        <span class="palette">
          {#each palette as c, i (i)}<span class="shade" style:background={c} title={c}></span>{/each}
        </span>
        <span class="preview" style:color={trim.color}>{trim.name || t('trim.nameHint')}</span>
      </span>
      <HelpText entry={h('color')} />
    </div>

    <p class="hint">{t('trim.iconNote')}</p>
    <EffectNote effect="dataRestart" />
    <p class="hint">{t('painting.assetsNote')}</p>
    {#if saveError}<p class="warn">{saveError}</p>{/if}
    {#if missing}<p class="warn">{t('trim.missing')}</p>{/if}
    <div class="buttons">
      <button type="button" class="quiet" onclick={cancel}>{t('dialog.cancel')}</button>
      <button type="button" onclick={save} disabled={missing || saving}>{t('data.save')}</button>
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
    width: min(620px, calc(100vw - 32px));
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
    grid-template-columns: 150px 1fr;
    align-items: center;
    gap: 4px 8px;
  }
  .label {
    display: flex;
    gap: 4px;
    align-items: center;
    font-weight: 600;
  }
  .row {
    display: flex;
    gap: 10px;
    align-items: center;
  }
  .palette {
    display: flex;
    border: 1px solid var(--border);
  }
  .shade {
    width: 16px;
    height: 20px;
  }
  .preview {
    font-weight: 600;
  }
  .mono {
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
  }
  input:not([type='color']) {
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 4px 6px;
    min-width: 0;
  }
  input[type='color'] {
    width: 40px;
    height: 28px;
    padding: 0;
    border: 1px solid var(--border);
    background: var(--bg);
  }
  .hint {
    margin: 0;
    color: var(--muted);
    font-size: 12px;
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
