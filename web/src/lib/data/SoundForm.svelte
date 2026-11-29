<script lang="ts" module>
  import type { Sound } from './sound';

  export interface SoundFormRequest {
    /** The sound read from its files, or null for a new one. */
    sound: Sound | null;
    /** A file's text, or null if there is none; the form merges into what is there. */
    readText: (path: string) => Promise<string | null>;
    /** Shows the text files and writes them; resolves false to go back to the form. */
    save: (files: { path: string; content: string }[]) => Promise<boolean>;
    close: () => void;
  }
</script>

<script lang="ts">
  import { itemIcon, readAsset, writeAsset } from '../api';
  import { t } from '../i18n.svelte';
  import { helpFor } from '../help.svelte';
  import EffectNote from '../help/EffectNote.svelte';
  import HelpButton from '../help/HelpButton.svelte';
  import HelpText from '../help/HelpText.svelte';
  import HelpToggle from '../help/HelpToggle.svelte';
  import { DISC_LOOKS, DISC_SCRIPT, discId, newSound, oggPath, oggSeconds, songPath, soundsJsonPath, validSoundId, writeSound } from './sound';

  let { request }: { request: SoundFormRequest } = $props();

  /** The server takes sounds up to 8 MB. */
  const MAX_BYTES = 8 * 1024 * 1024;

  // Mounted fresh per request: the start values are read once on purpose.
  // svelte-ignore state_referenced_locally
  const start = request;
  const editing = start.sound !== null;
  let sound = $state<Sound>(start.sound ? { ...start.sound } : newSound());
  const valid = $derived(validSoundId(sound.id));
  const h = (key: string) => helpFor([`help.sound.${key}`]);

  // ---- the sound file: one already on the server, or one picked now
  let chosen = $state<File | null>(null);
  let existingUrl = $state<string | null>(null);
  let chosenUrl = $state<string | null>(null);
  let fileError = $state('');
  let fileInput: HTMLInputElement | undefined = $state();
  $effect(() => {
    const path = valid ? oggPath(sound.id) : null;
    let url: string | null = null;
    let live = true;
    existingUrl = null;
    if (!path) return;
    const timer = setTimeout(() => {
      readAsset(path)
        .then((blob) => {
          if (!live || !blob) return;
          url = URL.createObjectURL(blob);
          existingUrl = url;
        })
        .catch(() => {});
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    };
  });

  function choose(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    fileError = '';
    if (!/\.ogg$/i.test(file.name)) return void (fileError = t('sound.notOgg'));
    if (file.size > MAX_BYTES) return void (fileError = t('sound.tooLarge'));
    chosen = file;
    if (chosenUrl) URL.revokeObjectURL(chosenUrl);
    chosenUrl = URL.createObjectURL(file);
    // The length for the jukebox, read from the file's own headers.
    file
      .arrayBuffer()
      .then((buffer) => {
        const seconds = oggSeconds(new Uint8Array(buffer));
        if (seconds) sound.seconds = seconds;
      })
      .catch(() => {});
    // A file named like a sound gives the id a start.
    if (!editing && sound.id === 'kubejs:') sound.id = `kubejs:${file.name.replace(/\.ogg$/i, '').toLowerCase().replace(/[^a-z0-9_.-]/g, '_')}`;
  }

  const hasSound = $derived(!!chosen || !!existingUrl);
  const missing = $derived(!valid || !hasSound || (sound.disc && !(Number(sound.seconds) > 0)));

  let saving = $state(false);
  let saveError = $state('');
  async function save() {
    if (missing || saving) return;
    saving = true;
    saveError = '';
    try {
      const ns = sound.id.split(':')[0];
      const before = {
        sounds: await start.readText(soundsJsonPath(ns)),
        song: sound.disc ? await start.readText(songPath(sound.id)) : null,
        script: sound.disc ? await start.readText(DISC_SCRIPT) : null,
      };
      if (!(await start.save(writeSound(sound, before)))) return;
      // The text files are written; now the sound itself, which needs no preview.
      if (chosen) await writeAsset(oggPath(sound.id), chosen);
      start.close();
    } catch (error) {
      saveError = t('sound.saveFailed', { error: String(error instanceof Error ? error.message : error) });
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
  <div class="data-form" role="dialog" aria-modal="true" tabindex="-1" aria-label={t('sound.title')} onmousedown={(e) => e.stopPropagation()}>
    <header>
      <h2>{editing ? t('sound.edit') : t('sound.title')}</h2>
      <HelpToggle />
    </header>
    <HelpText entry={h('intro')} />

    <div class="field top">
      <span class="label">{t('sound.file')} <HelpButton entry={h('file')} /></span>
      <span class="column">
        <span class="row">
          <button type="button" class="quiet" onclick={() => fileInput?.click()}>{hasSound ? t('sound.replace') : t('sound.upload')}</button>
          <input bind:this={fileInput} type="file" accept=".ogg,audio/ogg" hidden onchange={choose} />
          {#if chosen}<span class="muted">{chosen.name} · {(chosen.size / 1024 / 1024).toFixed(1)} MB</span>{/if}
        </span>
        {#if chosenUrl || existingUrl}<audio controls src={chosenUrl ?? existingUrl}></audio>{/if}
        {#if fileError}<span class="warn">{fileError}</span>{/if}
      </span>
      <HelpText entry={h('file')} />
    </div>

    <div class="field">
      <span class="label">{t('sound.id')} <HelpButton entry={h('id')} /></span>
      <input class="mono" bind:this={idInput} bind:value={sound.id} disabled={editing} placeholder="kubejs:my_song" spellcheck="false" />
      <HelpText entry={h('id')} />
    </div>
    <div class="field">
      <span class="label">{t('sound.music')} <HelpButton entry={h('music')} /></span>
      <input type="checkbox" bind:checked={sound.music} />
      <HelpText entry={h('music')} />
    </div>
    <div class="field">
      <span class="label">{t('sound.disc')} <HelpButton entry={h('disc')} /></span>
      <input type="checkbox" bind:checked={sound.disc} />
      <HelpText entry={h('disc')} />
    </div>

    {#if sound.disc}
      <div class="disc">
        <div class="field">
          <span class="label">{t('sound.songTitle')}</span>
          <input bind:value={sound.title} placeholder={t('sound.songTitleHint')} />
        </div>
        <div class="field">
          <span class="label">{t('sound.length')} <HelpButton entry={h('length')} /></span>
          <span class="row"><input class="num" type="number" min="1" step="0.1" bind:value={sound.seconds} /><span class="muted">{t('rule.seconds')}</span></span>
          <HelpText entry={h('length')} />
        </div>
        <div class="field">
          <span class="label">{t('sound.comparator')} <HelpButton entry={h('comparator')} /></span>
          <input class="num" type="number" min="0" max="15" bind:value={sound.comparator} />
          <HelpText entry={h('comparator')} />
        </div>
        <div class="field">
          <span class="label">{t('sound.look')}</span>
          <span class="row">
            <img src={itemIcon(`minecraft:music_disc_${sound.look}`)} alt="" width="24" height="24" />
            <select bind:value={sound.look}>
              {#each DISC_LOOKS as look (look)}<option value={look}>{look}</option>{/each}
            </select>
            {#if valid}<code class="hint">{discId(sound.id).includes(':') ? discId(sound.id) : `kubejs:${discId(sound.id)}`}</code>{/if}
          </span>
        </div>
      </div>
    {/if}

    <p class="hint">{t('sound.use', { id: valid ? sound.id : 'kubejs:…' })}</p>
    <EffectNote effect="assets" />
    {#if sound.disc}<EffectNote effect="restart" />{/if}
    <p class="hint">{t('texture.serverNote')}</p>
    {#if saveError}<p class="warn">{saveError}</p>{/if}
    {#if missing}<p class="warn">{t('sound.missing')}</p>{/if}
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
  .disc {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 8px 10px;
    border: 1px solid var(--border);
    border-left: 3px solid var(--accent);
    border-radius: 4px;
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
    gap: 6px;
    min-width: 0;
  }
  audio {
    width: 100%;
    max-width: 360px;
    height: 32px;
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
  input[type='checkbox'],
  select {
    justify-self: start;
  }
  .num {
    width: 80px;
    justify-self: start;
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
