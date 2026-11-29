<script lang="ts" module>
  import type { Painting } from './painting';

  export interface PaintingFormRequest {
    /** The painting read from its files, or null for a new one. */
    painting: Painting | null;
    /** A file's text, or null if there is none; the form merges into what is there. */
    readText: (path: string) => Promise<string | null>;
    /** Shows the files and writes them; resolves false to go back to the form. */
    save: (files: { path: string; content: string }[]) => Promise<boolean>;
    close: () => void;
  }
</script>

<script lang="ts">
  import { readAsset } from '../api';
  import { t } from '../i18n.svelte';
  import { helpFor } from '../help.svelte';
  import EffectNote from '../help/EffectNote.svelte';
  import HelpButton from '../help/HelpButton.svelte';
  import HelpText from '../help/HelpText.svelte';
  import HelpToggle from '../help/HelpToggle.svelte';
  import type { Pick, PickKind } from '../Picker.svelte';
  import TextureEditor, { type TextureRequest } from '../texture/TextureEditor.svelte';
  import { langPath, newPainting, paintingPath, paintingTexture, PIXELS_PER_BLOCK, PLACEABLE_PATH, validPaintingId, writePainting } from './painting';

  interface Props {
    request: PaintingFormRequest;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
  }

  let { request, pick }: Props = $props();

  // Mounted fresh per request: the start values are read once on purpose.
  // svelte-ignore state_referenced_locally
  const start = request;
  const editing = start.painting !== null;
  let painting = $state<Painting>(start.painting ? { ...start.painting } : newPainting());
  const valid = $derived(validPaintingId(painting.id));
  const h = (key: string) => helpFor([`help.painting.${key}`]);

  // ---- the picture
  let pictureUrl = $state<string | null>(null);
  let textureRequest = $state<TextureRequest | null>(null);
  let stamp = $state(0);
  $effect(() => {
    const path = valid ? paintingTexture(painting.id) : null;
    void stamp;
    let url: string | null = null;
    let live = true;
    pictureUrl = null;
    if (!path) return;
    const timer = setTimeout(() => {
      readAsset(path)
        .then((blob) => {
          if (!live || !blob) return;
          url = URL.createObjectURL(blob);
          pictureUrl = url;
        })
        .catch(() => {});
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    };
  });
  function paint() {
    if (!valid) return;
    textureRequest = {
      path: paintingTexture(painting.id),
      blankSize: [painting.width * PIXELS_PER_BLOCK, painting.height * PIXELS_PER_BLOCK],
      resolve: (saved) => {
        textureRequest = null;
        if (saved) stamp++;
      },
    };
  }

  let saving = $state(false);
  async function save() {
    if (!valid || saving) return;
    saving = true;
    try {
      const ns = painting.id.split(':')[0];
      const before = { variant: await start.readText(paintingPath(painting.id)), placeable: await start.readText(PLACEABLE_PATH), lang: await start.readText(langPath(ns)) };
      if (await start.save(writePainting(painting, before))) start.close();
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
<div class="backdrop" onmousedown={cancel} onkeydown={(e) => e.key === 'Escape' && !textureRequest && cancel()}>
  <div class="data-form" role="dialog" aria-modal="true" tabindex="-1" aria-label={t('painting.title')} onmousedown={(e) => e.stopPropagation()}>
    <header>
      <h2>{editing ? t('painting.edit') : t('painting.title')}</h2>
      <HelpToggle />
    </header>
    <HelpText entry={h('intro')} />

    <div class="field">
      <span class="label">{t('painting.id')} <HelpButton entry={h('id')} /></span>
      <input class="mono" bind:this={idInput} bind:value={painting.id} disabled={editing} placeholder="kubejs:sunset" spellcheck="false" />
      <HelpText entry={h('id')} />
    </div>
    <div class="field">
      <span class="label">{t('painting.size')} <HelpButton entry={h('size')} /></span>
      <span class="row">
        <input class="num" type="number" min="1" max="16" bind:value={painting.width} aria-label={t('painting.width')} />
        <span class="muted">×</span>
        <input class="num" type="number" min="1" max="16" bind:value={painting.height} aria-label={t('painting.height')} />
        <span class="muted">{t('painting.blocks')}</span>
      </span>
      <HelpText entry={h('size')} />
    </div>
    <div class="field top">
      <span class="label">{t('painting.picture')} <HelpButton entry={h('picture')} /></span>
      <span class="row">
        <span class="frame" style:aspect-ratio="{painting.width} / {painting.height}">
          {#if pictureUrl}<img src={pictureUrl} alt="" />{:else}<span class="muted">?</span>{/if}
        </span>
        <span class="column">
          <button type="button" class="quiet" onclick={paint} disabled={!valid}>{pictureUrl ? t('texture.edit') : t('painting.paint')}</button>
          {#if valid}<code class="hint">{paintingTexture(painting.id)}</code>{/if}
          {#if valid && !pictureUrl}<span class="muted">{t('painting.noPicture')}</span>{/if}
        </span>
      </span>
      <HelpText entry={h('picture')} />
    </div>
    <div class="field">
      <span class="label">{t('painting.name')} <HelpButton entry={h('name')} /></span>
      <input bind:value={painting.title} placeholder={t('painting.nameHint')} />
      <HelpText entry={h('name')} />
    </div>
    <div class="field">
      <span class="label">{t('painting.author')}</span>
      <input bind:value={painting.author} placeholder={t('painting.authorHint')} />
    </div>
    <div class="field">
      <span class="label">{t('painting.placeable')} <HelpButton entry={h('placeable')} /></span>
      <input type="checkbox" bind:checked={painting.placeable} />
      <HelpText entry={h('placeable')} />
    </div>

    <EffectNote effect="dataRestart" />
    <p class="hint">{t('painting.assetsNote')}</p>
    {#if !valid}<p class="warn">{t('painting.missing')}</p>{/if}
    <div class="buttons">
      <button type="button" class="quiet" onclick={cancel}>{t('dialog.cancel')}</button>
      <button type="button" onclick={save} disabled={!valid || saving}>{t('data.save')}</button>
    </div>
  </div>
</div>

{#if textureRequest}<TextureEditor request={textureRequest} {pick} />{/if}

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
    width: min(640px, calc(100vw - 32px));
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
    min-width: 0;
  }
  .column {
    display: flex;
    flex-direction: column;
    gap: 4px;
    align-items: flex-start;
    min-width: 0;
  }
  .frame {
    width: 96px;
    max-height: 96px;
    display: grid;
    place-items: center;
    flex: none;
    border: 4px solid #6b4a2b;
    background: repeating-conic-gradient(#3a3a3a 0% 25%, #2a2a2a 0% 50%) 0 0 / 8px 8px;
  }
  .frame img {
    width: 100%;
    height: 100%;
    image-rendering: pixelated;
  }
  .mono {
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
  }
  input:not([type='checkbox']) {
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 4px 6px;
    min-width: 0;
  }
  input[type='checkbox'] {
    justify-self: start;
  }
  .num {
    width: 64px;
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
