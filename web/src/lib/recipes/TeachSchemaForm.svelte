<script lang="ts" module>
  import type { SchemaKey } from './schemaGen';

  export interface TeachSchemaRequest {
    /** The recipe type, e.g. `create:mixing`. */
    type: string;
    /** How many loaded recipes of that type the keys were read from. */
    samples: number;
    keys: SchemaKey[];
    /** Shows the file and writes it; resolves false to go back to the form. */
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
  import HelpText from '../help/HelpText.svelte';
  import HelpToggle from '../help/HelpToggle.svelte';
  import { COMPONENTS, schemaScript, schemaPath, type SchemaRole } from './schemaGen';

  interface Props {
    request: TeachSchemaRequest;
  }
  let { request }: Props = $props();

  // svelte-ignore state_referenced_locally
  const start = request;
  let keys = $state(start.keys.map((k) => ({ ...k })));
  const h = (key: string) => helpFor([`help.teach.${key}`]);
  const path = schemaPath(start.type);
  const json = $derived(schemaScript(start.type, keys));
  const ROLES: SchemaRole[] = ['output', 'input', 'other'];
  /** Required keys first: KubeJS refuses a required key behind an optional one. */
  const orderOk = $derived(!keys.some((k, i) => !k.optional && keys.slice(0, i).some((before) => before.optional)));

  let saving = $state(false);
  async function save() {
    if (saving || keys.length === 0 || !orderOk) return;
    saving = true;
    try {
      if (await start.save([{ path, content: json }])) start.close();
    } finally {
      saving = false;
    }
  }
  const cancel = () => start.close();
</script>

<FormShell mode={formMode.current} icon="minecraft:enchanted_book" title={t('teach.title', { type: start.type })} onclose={cancel}>
  <div class="form-tools">
    <HelpToggle />
  </div>
  <HelpText entry={h('intro')} />
  <p class="hint">{t('teach.samples', { count: String(start.samples) })}</p>

  {#each keys as key, i (key.name)}
    <div class="field">
      <span class="label"><code>{key.name}</code></span>
      <span class="row">
        <select bind:value={key.role} aria-label={t('teach.role')}>
          {#each ROLES as r (r)}<option value={r}>{t(`teach.role.${r}` as 'teach.role.input')}</option>{/each}
        </select>
        <select bind:value={key.component} aria-label={t('teach.component')}>
          {#each COMPONENTS as c (c)}<option value={c}>{c}</option>{/each}
        </select>
        <label class="check"><input type="checkbox" bind:checked={key.list} /> {t('teach.list')}</label>
        <label class="check"><input type="checkbox" bind:checked={key.optional} /> {t('teach.optional')}</label>
      </span>
      {#if key.mixed}<p class="warn">{t('teach.mixed')}</p>{/if}
    </div>
  {/each}
  <HelpText entry={h('keys')} />

  <h3>{t('teach.preview')}</h3>
  <pre class="preview">{json}</pre>
  <p class="hint">{t('data.file', { path })}</p>
  <EffectNote effect="restart" />
  {#if !orderOk}<p class="warn">{t('teach.order')}</p>{/if}

  {#snippet footer()}
    <button type="button" class="secondary" onclick={cancel}>{t('dialog.cancel')}</button>
    <button type="button" onclick={save} disabled={saving || keys.length === 0 || !orderOk}>{t('data.save')}</button>
  {/snippet}
</FormShell>

<style>
  .check {
    display: inline-flex;
    gap: 4px;
    align-items: center;
    font-size: 13px;
  }
</style>
