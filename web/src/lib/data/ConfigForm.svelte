<script lang="ts" module>
  export interface ConfigFormRequest {
    /** The JSON read from each file, or null where the file is not there yet. */
    common: Record<string, unknown> | null;
    client: Record<string, unknown> | null;
    /** Shows the files and writes them; resolves false to go back to the form. */
    save: (files: { path: string; content: string }[]) => Promise<boolean>;
    close: () => void;
  }
</script>

<script lang="ts">
  import FormShell from '../ui/FormShell.svelte';
  import { formMode } from '../nav/formMode.svelte';
  import { t } from '../i18n.svelte';
  import { helpFor } from '../help.svelte';
  import HelpButton from '../help/HelpButton.svelte';
  import HelpText from '../help/HelpText.svelte';
  import HelpToggle from '../help/HelpToggle.svelte';
  import type { Pick, PickKind } from '../Picker.svelte';
  import IdInput from '../recipes/IdInput.svelte';
  import { CONFIG_FIELDS, configPath, MAX_STACK_SIZE, readConfig, worthWriting, writeConfig, type ConfigFile, type ConfigValues } from './kubejsconfig';

  interface Props {
    request: ConfigFormRequest;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
  }
  let { request, pick }: Props = $props();

  // svelte-ignore state_referenced_locally
  const start = request;
  const FILES: ConfigFile[] = ['common', 'client'];
  let values = $state<Record<ConfigFile, ConfigValues>>({ common: readConfig('common', start.common), client: readConfig('client', start.client) });
  const h = (key: string) => helpFor([`help.kjsconfig.${key}`]);

  /** The files that change: one that does not exist and holds only defaults is not made. */
  const files = $derived(
    FILES.flatMap((file) => {
      const before = file === 'common' ? start.common : start.client;
      return worthWriting(file, values[file], before) ? [{ path: configPath(file), content: writeConfig(file, values[file], before) }] : [];
    }),
  );

  let saving = $state(false);
  async function save() {
    if (saving || files.length === 0) return;
    saving = true;
    try {
      if (await start.save(files)) start.close();
    } finally {
      saving = false;
    }
  }
  const cancel = () => start.close();
  const label = (key: string) => t(`kjsconfig.key.${key}` as 'kjsconfig.key.packmode');
</script>

<FormShell mode={formMode.current} icon="minecraft:comparator" title={t('kjsconfig.title')} onclose={cancel}>
  <div class="form-tools">
    <HelpToggle />
  </div>
  <HelpText entry={h('intro')} />

  {#each FILES as file (file)}
    <h3>{t(`kjsconfig.file.${file}` as 'kjsconfig.file.common')}</h3>
    {#each CONFIG_FIELDS[file] as field (field.key)}
      <div class="field">
        <span class="label">{label(field.key)} <HelpButton entry={h(field.key)} /></span>
        {#if field.kind === 'bool'}
          <input type="checkbox" checked={values[file][field.key] as boolean} onchange={(e) => (values[file][field.key] = e.currentTarget.checked)} />
        {:else if field.kind === 'int'}
          <input class="num" type="number" min="0" max={MAX_STACK_SIZE} step="1" bind:value={values[file][field.key] as number} />
        {:else if field.kind === 'item'}
          <IdInput bind:value={values[file][field.key] as string} kind="item" {pick} placeholder="minecraft:diamond" />
        {:else}
          <input bind:value={values[file][field.key] as string} spellcheck="false" />
        {/if}
        <HelpText entry={h(field.key)} />
      </div>
    {/each}
    <p class="hint">{t('data.file', { path: configPath(file) })}</p>
  {/each}

  <p class="hint">{t('kjsconfig.effect')}</p>

  {#snippet footer()}
    <button type="button" class="secondary" onclick={cancel}>{t('dialog.cancel')}</button>
    <button type="button" onclick={save} disabled={saving || files.length === 0}>{t('data.save')}</button>
  {/snippet}
</FormShell>
