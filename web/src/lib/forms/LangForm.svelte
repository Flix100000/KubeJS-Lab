<script lang="ts" module>
  import type { LangCall } from './lang';

  export interface LangFormRequest {
    call: LangCall | null;
    confirm?: (code: string) => Promise<boolean>;
    resolve: (code: string | null) => void;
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
  import IdInput from '../recipes/IdInput.svelte';
  import type { Pick, PickKind } from '../Picker.svelte';
  import { LANG_KINDS, newLangCall, newLangEntry, writeLang, type LangKind } from './lang';

  interface Props {
    request: LangFormRequest;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
  }

  let { request, pick }: Props = $props();

  // Mounted fresh per request: the start values are read once on purpose.
  // svelte-ignore state_referenced_locally
  const start = request;
  const editing = start.call !== null;
  let l = $state<LangCall>(start.call ? structuredClone($state.snapshot(start.call) as LangCall) : newLangCall());
  const written = $derived(writeLang(l));
  const ID_KIND: Partial<Record<LangKind, 'item' | 'block' | 'entity'>> = { item: 'item', block: 'block', entity: 'entity' };

  let applying = $state(false);
  async function apply() {
    if (written.missing || applying) return;
    applying = true;
    try {
      if (start.confirm && !(await start.confirm(written.code))) return;
    } finally {
      applying = false;
    }
    start.resolve(written.code);
  }
  const cancel = () => start.resolve(null);
</script>

<FormShell mode={formMode.current} icon="minecraft:name_tag" title={editing ? t('lang.edit') : t('lang.title')} onclose={cancel}>
  <div class="form-tools">
    <HelpToggle />
  </div>
  <HelpText entry={helpFor(['help.lang.intro'])} />
  <div class="field">
    <span class="label">{t('lang.lang')}</span>
    <input class="mono short" bind:value={l.lang} list="lang-codes" placeholder="en_us" spellcheck="false" />
    <datalist id="lang-codes">
      {#each ['en_us', 'de_de', 'fr_fr', 'es_es', 'it_it', 'pt_br', 'ru_ru', 'zh_cn', 'ja_jp', 'ko_kr', 'pl_pl', 'nl_nl'] as code (code)}<option value={code}></option>{/each}
    </datalist>
  </div>
  <div class="field top">
    <span class="label">{t('lang.entries')}</span>
    <span class="column">
      {#each l.entries as e, i (i)}
        <span class="row">
          <select bind:value={e.kind} aria-label={t('lang.kindLabel')}>
            {#each LANG_KINDS as k (k)}<option value={k}>{t(`lang.kind.${k}`)}</option>{/each}
          </select>
          {#key e.kind}
            {#if ID_KIND[e.kind]}
              <IdInput bind:value={e.target} kind={ID_KIND[e.kind]!} {pick} placeholder={e.kind === 'entity' ? 'minecraft:zombie' : 'minecraft:diamond'} />
            {:else}
              <input class="mono" bind:value={e.target} placeholder={e.kind === 'biome' ? 'minecraft:plains' : 'gui.kubejs.hello'} spellcheck="false" />
            {/if}
          {/key}
          <span class="muted">→</span>
          <input class="grow" bind:value={e.text} placeholder={t('lang.textHint')} />
          {#if l.entries.length > 1}<button type="button" class="quiet small" onclick={() => l.entries.splice(i, 1)} aria-label={t('recipe.form.remove')}>×</button>{/if}
        </span>
      {/each}
      <button type="button" class="quiet small add" onclick={() => l.entries.push(newLangEntry())}>+ {t('recipe.form.add')}</button>
    </span>
  </div>
  {#if l.extra.length > 0}<p class="muted">{t('lang.extra', { count: String(l.extra.length) })}</p>{/if}
  <pre class="preview">{written.code}</pre>
  <EffectNote effect="assets" />
  {#if written.missing}<p class="warn">{t('lang.missing')}</p>{/if}

  {#snippet footer()}
    <button type="button" class="secondary" onclick={cancel}>{t('dialog.cancel')}</button>
    <button type="button" onclick={apply} disabled={written.missing || applying}>{formMode.current === 'page' ? t('form.save') : editing ? t('recipe.form.apply') : t('recipe.form.insert')}</button>
  {/snippet}
</FormShell>

<style>
  .short {
    width: 110px;
  }
</style>
