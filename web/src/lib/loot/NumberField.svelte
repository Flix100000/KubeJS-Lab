<script lang="ts">
  // A loot number provider: a number, a range (uniform), a binomial, or JSON for anything else.
  import { t } from '../i18n.svelte';
  import JsonField from './JsonField.svelte';
  import { constantOf, providerMode, switchProvider, type Json, type ProviderMode } from './model';

  interface Props {
    value: Json;
    onchange: (value: Json) => void;
  }

  let { value, onchange }: Props = $props();

  const mode = $derived(providerMode(value));
  const num = (e: Event) => {
    const text = (e.currentTarget as HTMLInputElement).value;
    return text === '' ? 0 : Number(text);
  };
</script>

<span class="provider">
  <select value={mode} onchange={(e) => onchange(switchProvider(value, (e.currentTarget as HTMLSelectElement).value as ProviderMode))} aria-label={t('loot.number.mode')} title={t('help.loot.number.mode')}>
    <option value="constant">{t('loot.number.constant')}</option>
    <option value="uniform">{t('loot.number.uniform')}</option>
    <option value="binomial">{t('loot.number.binomial')}</option>
    <option value="raw">JSON</option>
  </select>
  {#if mode === 'constant'}
    <input type="number" step="any" value={constantOf(value)} oninput={(e) => onchange(num(e))} />
  {:else if mode === 'uniform'}
    <input type="number" step="any" value={value.min} oninput={(e) => onchange({ ...value, min: num(e) })} aria-label={t('lootmod.min')} />
    <span class="muted">–</span>
    <input type="number" step="any" value={value.max} oninput={(e) => onchange({ ...value, max: num(e) })} aria-label={t('lootmod.max')} />
  {:else if mode === 'binomial'}
    <span class="muted">n</span>
    <input type="number" step="1" value={value.n} oninput={(e) => onchange({ ...value, n: num(e) })} aria-label="n" />
    <span class="muted">p</span>
    <input type="number" step="any" min="0" max="1" value={value.p} oninput={(e) => onchange({ ...value, p: num(e) })} aria-label="p" />
  {:else}
    <JsonField {value} {onchange} />
  {/if}
</span>

<style>
  .provider {
    display: flex;
    align-items: center;
    gap: 4px;
    flex-wrap: wrap;
  }
  input[type='number'] {
    width: 70px;
  }
  .muted {
    color: var(--text-muted);
  }
</style>
