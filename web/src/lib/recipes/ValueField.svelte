<script lang="ts">
  import { t } from '../i18n.svelte';
  import type { Pick, PickKind } from '../Picker.svelte';
  import IdInput from './IdInput.svelte';
  import ItemStackEditor from './ItemStackEditor.svelte';
  import ValueField from './ValueField.svelte';
  import { emptyValue, isExpression, type Value, type Widget } from './model';

  interface Props {
    widget: Widget;
    value: Value;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
    /** Constants of the enums the dump knows, by class name. */
    enums: Map<string, string[]>;
  }

  let { widget, value = $bindable(), pick, enums }: Props = $props();

  /** The item data dialog is open. */
  let editingStack = $state(false);

  const of = $derived(widget.kind === 'list' || widget.kind === 'pattern' ? widget.of : widget);

  function addItem() {
    if (value.kind === 'list') value.items = [...value.items, emptyValue(of)];
  }
  function addEntry() {
    if (value.kind !== 'pattern') return;
    const used = new Set(value.entries.map((e) => e.key));
    const key = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].find((c) => !used.has(c)) ?? '';
    value.entries = [...value.entries, { key, value: emptyValue(of) }];
  }
</script>

{#if value.kind === 'code'}
  <span class="row">
    <input class="code" class:bad={value.code.trim() !== '' && !isExpression(value.code)} bind:value={value.code} spellcheck="false" title={t('recipe.form.raw')} />
    {#if widget.kind !== 'code'}
      <button type="button" class="quiet small" onclick={() => (value = emptyValue(widget))} title={t('recipe.form.toForm')}>↺</button>
    {/if}
  </span>
{:else if value.kind === 'item'}
  <span class="row">
    <IdInput bind:value={value.id} kind="item" {pick} />
    <input class="count" type="number" min="1" max="64" bind:value={value.count} title={t('recipe.form.count')} aria-label={t('recipe.form.count')} />
    <button type="button" class="quiet small data" class:set={value.components !== ''} onclick={() => (editingStack = true)} title={value.components || t('item.open')} aria-label={t('item.open')}>⚙{#if value.components}<span class="dot"></span>{/if}</button>
  </span>
  {#if editingStack}
    <ItemStackEditor
      id={value.id}
      components={value.components}
      {pick}
      onsave={(components) => {
        if (value.kind === 'item') value.components = components;
        editingStack = false;
      }}
      oncancel={() => (editingStack = false)}
    />
  {/if}
{:else if value.kind === 'ingredient'}
  <IdInput bind:value={value.id} kind={widget.kind === 'ingredient' ? widget.pick : 'item'} registry={widget.kind === 'ingredient' ? widget.registry : undefined} {pick} placeholder={widget.kind !== 'ingredient' || widget.pick === 'item' ? t('recipe.form.ingredientHint') : ''} />
{:else if value.kind === 'bool'}
  <select
    value={value.value === null ? '' : String(value.value)}
    onchange={(e) => {
      const v = (e.currentTarget as HTMLSelectElement).value;
      if (value.kind === 'bool') value.value = v === '' ? null : v === 'true';
    }}
  >
    <option value="">{t('recipe.form.unset')}</option>
    <option value="true">{t('recipe.form.yes')}</option>
    <option value="false">{t('recipe.form.no')}</option>
  </select>
{:else if value.kind === 'number'}
  <input
    type="number"
    step={widget.kind === 'number' && widget.integer ? 1 : 'any'}
    min={widget.kind === 'number' ? widget.min : undefined}
    max={widget.kind === 'number' ? widget.max : undefined}
    value={value.value}
    oninput={(e) => {
      // Kept as text, so an empty field stays empty instead of becoming 0.
      if (value.kind === 'number') value.value = (e.currentTarget as HTMLInputElement).value;
    }}
  />
{:else if value.kind === 'text'}
  <input bind:value={value.value} spellcheck="false" />
{:else if value.kind === 'enum'}
  <select bind:value={value.value}>
    <option value="">{t('recipe.form.unset')}</option>
    {#each widget.kind === 'enum' ? (enums.get(widget.className) ?? []) : [] as option (option)}
      <option value={option}>{option}</option>
    {/each}
    {#if value.value && widget.kind === 'enum' && !(enums.get(widget.className) ?? []).includes(value.value)}
      <option value={value.value}>{value.value}</option>
    {/if}
  </select>
{:else if value.kind === 'list'}
  <span class="column">
    {#each value.items as _, i (i)}
      <span class="row">
        <ValueField widget={of} bind:value={value.items[i]} {pick} {enums} />
        <button type="button" class="quiet small" onclick={() => value.kind === 'list' && (value.items = value.items.filter((_, j) => j !== i))} title={t('recipe.form.remove')} aria-label={t('recipe.form.remove')}>×</button>
      </span>
    {/each}
    <button type="button" class="quiet small add" onclick={addItem}>+ {t('recipe.form.add')}</button>
  </span>
{:else if value.kind === 'pattern'}
  <span class="column">
    {#each value.entries as entry, i (i)}
      <span class="row">
        <input class="key" maxlength="1" bind:value={entry.key} spellcheck="false" aria-label={t('recipe.form.letter')} />
        <ValueField widget={of} bind:value={entry.value} {pick} {enums} />
        <button type="button" class="quiet small" onclick={() => value.kind === 'pattern' && (value.entries = value.entries.filter((_, j) => j !== i))} title={t('recipe.form.remove')} aria-label={t('recipe.form.remove')}>×</button>
      </span>
    {/each}
    <button type="button" class="quiet small add" onclick={addEntry}>+ {t('recipe.form.add')}</button>
  </span>
{/if}

<style>
  .row {
    display: flex;
    align-items: center;
    gap: 4px;
    flex: 1;
    min-width: 0;
  }
  .column {
    display: flex;
    flex-direction: column;
    gap: 4px;
    flex: 1;
    min-width: 0;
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
  :global(.recipe-form .id input),
  .code,
  .key {
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
  }
  .code {
    flex: 1;
  }
  .bad {
    border-color: var(--error);
  }
  .count {
    width: 56px;
    flex: none;
  }
  .key {
    width: 28px;
    flex: none;
    text-align: center;
  }
  .small {
    padding: 2px 8px;
  }
  .add {
    align-self: flex-start;
  }
  .data {
    position: relative;
    flex: none;
  }
  .data.set {
    color: var(--brand);
  }
  .dot {
    position: absolute;
    top: 1px;
    right: 2px;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--brand);
  }
</style>
