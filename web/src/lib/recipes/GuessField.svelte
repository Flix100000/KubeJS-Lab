<script lang="ts">
  // One field of a guessed recipe form (see guess.ts). Edits its piece of the recipe JSON in place.
  import { t } from '../i18n.svelte';
  import type { Pick, PickKind } from '../Picker.svelte';
  import GuessField from './GuessField.svelte';
  import IdInput from './IdInput.svelte';
  import { registryOfName } from '../registryHints';
  import { emptyFor, fieldsFor, ingredientJson, ingredientText, pickKindFor, stackKey, type Shape } from './guess';

  interface Props {
    shape: Shape;
    value: unknown;
    /** The field's name, for what the picker offers. */
    name: string;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
  }

  let { shape, value = $bindable(), name, pick }: Props = $props();

  /** For the suggestions of a text field. */
  const listId = `guess-${Math.random().toString(36).slice(2)}`;
  const obj = $derived(value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null);

  // ---- raw: the value as JSON text, taken over once it parses
  let rawText = $state('');
  let rawBad = $state(false);
  $effect(() => {
    if (shape.kind !== 'raw') return;
    // Only fill from the value when the text does not already say the same.
    const fresh = JSON.stringify(value);
    try {
      if (JSON.stringify(JSON.parse(rawText)) === fresh) return;
    } catch {
      // The text is being typed: it is rewritten below once valid.
    }
    rawText = fresh ?? '';
  });
  function onRaw(text: string) {
    rawText = text;
    try {
      value = JSON.parse(text);
      rawBad = false;
    } catch {
      rawBad = true;
    }
  }

  const numberOf = (key: string) => (obj && typeof obj[key] === 'number' ? (obj[key] as number) : 1);
  function setNumber(key: string, text: string) {
    if (!obj) return;
    const n = Number(text);
    if (text.trim() !== '' && Number.isFinite(n)) obj[key] = n;
  }
</script>

{#if shape.kind === 'ingredient'}
  <IdInput bind:value={() => ingredientText(value), (text) => (value = ingredientJson(text))} kind={pickKindFor(name)} {pick} placeholder={t('recipe.form.ingredientHint')} />
{:else if (shape.kind === 'stack' || shape.kind === 'fluid') && obj}
  {@const amountKey = shape.kind === 'fluid' ? 'amount' : 'count'}
  {@const idKey = shape.kind === 'fluid' ? 'id' : stackKey(obj)}
  <span class="row">
    <IdInput bind:value={() => String(obj[idKey] ?? ''), (id) => (obj[idKey] = id)} kind={shape.kind === 'fluid' ? 'fluid' : pickKindFor(name)} {pick} />
    {#if shape.kind === 'fluid' || shape.count || obj.count !== undefined}
    <input
      class="count"
      type="number"
      min="1"
      value={numberOf(amountKey)}
      oninput={(e) => setNumber(amountKey, (e.currentTarget as HTMLInputElement).value)}
      title={shape.kind === 'fluid' ? t('recipe.guess.amount') : t('recipe.form.count')}
      aria-label={shape.kind === 'fluid' ? t('recipe.guess.amount') : t('recipe.form.count')}
    />
    {/if}
    {#if obj.components !== undefined}<span class="muted" title={JSON.stringify(obj.components)}>{t('recipe.guess.components')}</span>{/if}
  </span>
{:else if shape.kind === 'number'}
  <input
    type="number"
    step={shape.integer ? 1 : 'any'}
    value={typeof value === 'number' ? value : ''}
    oninput={(e) => {
      const text = (e.currentTarget as HTMLInputElement).value;
      if (text.trim() !== '' && Number.isFinite(Number(text))) value = Number(text);
    }}
  />
{:else if shape.kind === 'bool'}
  <select value={String(value === true)} onchange={(e) => (value = (e.currentTarget as HTMLSelectElement).value === 'true')}>
    <option value="true">{t('recipe.form.yes')}</option>
    <option value="false">{t('recipe.form.no')}</option>
  </select>
{:else if shape.kind === 'id' || (shape.kind === 'text' && !shape.options && registryOfName(name))}
  {@const named = registryOfName(name)}
  <IdInput bind:value={() => String(value ?? ''), (id) => (value = id)} kind={named ? 'other' : pickKindFor(name)} registry={named ?? undefined} {pick} />
{:else if shape.kind === 'text'}
  <input bind:value={() => String(value ?? ''), (text) => (value = text)} spellcheck="false" list={shape.options ? listId : undefined} />
  {#if shape.options}
    <datalist id={listId}>
      {#each shape.options as option (option)}<option value={option}></option>{/each}
    </datalist>
  {/if}
{:else if shape.kind === 'list' && Array.isArray(value)}
  {@const list = value}
  <span class="column">
    {#each list as _, i (i)}
      <span class="row">
        <GuessField shape={shape.of} bind:value={list[i]} {name} {pick} />
        <button type="button" class="quiet small" onclick={() => list.splice(i, 1)} title={t('recipe.form.remove')} aria-label={t('recipe.form.remove')}>×</button>
      </span>
    {/each}
    <button type="button" class="quiet small add" onclick={() => list.push(emptyFor(shape.of))}>+ {t('recipe.form.add')}</button>
  </span>
{:else if shape.kind === 'object' && obj}
  {@const fields = fieldsFor(shape.fields, obj)}
  <span class="nested">
    {#each fields.filter((f) => obj[f.name] !== undefined) as field (field.name)}
      <span class="sub">
        <code class="key">{field.name}</code>
        <GuessField shape={field.shape} bind:value={obj[field.name]} name={field.name} {pick} />
        {#if field.optional}
          <button type="button" class="quiet small" onclick={() => delete obj[field.name]} title={t('recipe.form.remove')} aria-label={t('recipe.form.remove')}>×</button>
        {/if}
      </span>
    {/each}
    {#each fields.filter((f) => obj[f.name] === undefined) as field (field.name)}
      <button type="button" class="quiet small add" onclick={() => (obj[field.name] = emptyFor(field.shape))}>+ {field.name}</button>
    {/each}
  </span>
{:else}
  <span class="column">
    <input class="raw" class:bad={rawBad} value={rawText} oninput={(e) => onRaw((e.currentTarget as HTMLInputElement).value)} spellcheck="false" title={t('recipe.guess.raw')} />
  </span>
{/if}

<style>
  .row,
  .sub {
    display: flex;
    align-items: center;
    gap: 4px;
    flex: 1;
    min-width: 0;
  }
  .column,
  .nested {
    display: flex;
    flex-direction: column;
    gap: 4px;
    flex: 1;
    min-width: 0;
  }
  .nested {
    padding-left: 8px;
    border-left: 2px solid var(--line);
  }
  input,
  select {
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 4px 6px;
    min-width: 0;
  }
  input:focus,
  select:focus {
    outline: 1px solid var(--brand);
  }
  .raw,
  .key {
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
  }
  .raw {
    flex: 1;
  }
  .key {
    flex: none;
    min-width: 70px;
    font-size: 13px;
    color: var(--text-muted);
  }
  .bad {
    border-color: var(--error);
  }
  .count {
    width: 72px;
    flex: none;
  }
  .small {
    padding: 2px 8px;
  }
  .add {
    align-self: flex-start;
  }
  .muted {
    color: var(--text-muted);
    font-size: 12px;
    white-space: nowrap;
  }
</style>
