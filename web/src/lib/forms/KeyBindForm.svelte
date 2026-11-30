<script lang="ts" module>
  import type { KeyBind } from './keybind';

  export interface KeyBindFormRequest {
    /** The key read from the script, or null for a new one. */
    key: KeyBind | null;
    /** Writes the startup (and client) script; resolves false to go back to the form. */
    save: (key: KeyBind) => Promise<boolean>;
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
  import { CLIENT_KEYS, CONTEXTS, keyLabel, KEYS, MODIFIERS, newKeyBind, registerCode, STARTUP_KEYS, validKeyId } from './keybind';

  interface Props {
    request: KeyBindFormRequest;
  }

  let { request }: Props = $props();

  // Mounted fresh per request: the start values are read once on purpose.
  // svelte-ignore state_referenced_locally
  const start = request;
  const editing = start.key !== null;
  let k = $state<KeyBind>(start.key ? { ...start.key } : newKeyBind());
  const valid = $derived(validKeyId(k.id));
  const h = (key: string) => helpFor([`help.key.${key}`]);

  let saving = $state(false);
  async function save() {
    if (!valid || saving) return;
    saving = true;
    try {
      if (await start.save({ ...k })) start.close();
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

<FormShell mode={formMode.current} icon="minecraft:lever" title={editing ? t('key.edit') : t('key.title')} onclose={cancel}>
    <div class="form-tools">
        <HelpToggle />
    </div>
    <HelpText entry={h('intro')} />

    <div class="field">
      <span class="label">{t('key.id')} <HelpButton entry={h('id')} /></span>
      <input class="mono" bind:this={idInput} bind:value={k.id} oninput={() => (k.id = k.id.toLowerCase().replace(/[^a-z0-9_]/g, ''))} disabled={editing} placeholder="open_map" spellcheck="false" />
      <HelpText entry={h('id')} />
    </div>
    <div class="field">
      <span class="label">{t('key.key')} <HelpButton entry={h('key')} /></span>
      <span class="row">
        <select bind:value={k.modifier} aria-label={t('key.modifier')}>
          {#each MODIFIERS as m (m)}<option value={m}>{m ? t(`key.modifier.${m}` as 'key.modifier.shift') : t('key.modifier.none')}</option>{/each}
        </select>
        <span class="muted">+</span>
        <select bind:value={k.key}>
          <option value="">{t('key.unbound')}</option>
          {#each KEYS as key (key)}<option value={key}>{keyLabel(key, t('key.mouse'))}</option>{/each}
          {#if k.key && !KEYS.includes(k.key)}<option value={k.key}>{k.key}</option>{/if}
        </select>
      </span>
      <HelpText entry={h('key')} />
    </div>
    <div class="field">
      <span class="label">{t('key.context')} <HelpButton entry={h('context')} /></span>
      <select bind:value={k.context}>
        {#each CONTEXTS as c (c)}<option value={c}>{t(`key.context.${c || 'always'}` as 'key.context.always')}</option>{/each}
      </select>
      <HelpText entry={h('context')} />
    </div>
    {#if !editing}
      <label class="check"><input type="checkbox" bind:checked={k.sendToServer} /> {t('key.send')}</label>
      <HelpText entry={h('send')} />
    {/if}

    <pre class="preview">{registerCode(k)}</pre>
    <p class="hint">{t('key.files', { startup: STARTUP_KEYS, client: CLIENT_KEYS })}</p>
    <p class="hint">{t('key.next', { name: k.id || '…' })}</p>
    <EffectNote effect="restart" />
    {#if !valid}<p class="warn">{t('key.missing')}</p>{/if}

  {#snippet footer()}
    <button type="button" class="secondary" onclick={cancel}>{t('dialog.cancel')}</button>
    <button type="button" onclick={save} disabled={!valid || saving}>{t('data.save')}</button>
  {/snippet}
</FormShell>

<style>
  .form-tools {
    display: flex;
    align-items: center;
    gap: 8px;
    justify-content: flex-end;
    margin-bottom: 6px;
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
    gap: 6px;
    align-items: center;
  }
  .check {
    display: flex;
    gap: 6px;
    align-items: center;
  }
  .mono,
  .preview {
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
  }
  input:not([type='checkbox']),
  select {
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 4px 6px;
    min-width: 0;
  }
  select {
    justify-self: start;
  }
  .preview {
    margin: 0;
    padding: 8px;
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    font-size: 12px;
    white-space: pre-wrap;
  }
  .muted,
  .hint {
    color: var(--text-muted);
    font-size: 12px;
  }
  .hint {
    margin: 0;
  }
  .warn {
    margin: 0;
    color: var(--error);
    font-size: 12px;
  }
</style>
