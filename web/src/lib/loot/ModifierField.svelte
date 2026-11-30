<script lang="ts">
  // One setting of a loot function or condition, read from and written to its path in the node.
  import { t } from '../i18n.svelte';
  import { helpFor } from '../help.svelte';
  import HelpButton from '../help/HelpButton.svelte';
  import HelpText from '../help/HelpText.svelte';
  import type { Pick, PickKind } from '../Picker.svelte';
  import IdInput from '../recipes/IdInput.svelte';
  import JsonField from './JsonField.svelte';
  import ModifierCard from './ModifierCard.svelte';
  import ModifierList from './ModifierList.svelte';
  import NumberField from './NumberField.svelte';
  import {
    getAt,
    idsOf,
    idsValue,
    readLevelValue,
    readProperties,
    readRange,
    readText,
    setAt,
    simpleText,
    TEXT_COLORS,
    writeLevelValue,
    writeProperties,
    writeRange,
    writeText,
    type FieldSpec,
    type PlainText,
  } from './modifiers';
  import type { Json } from './model';

  interface Props {
    node: Json;
    field: FieldSpec;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
  }

  let { node, field, pick }: Props = $props();

  const value = $derived(getAt(node, field.path));
  const set = (v: Json) => setAt(node, field.path, v);
  const help = $derived(helpFor([`help.loot.field.${field.label}`]));
  const label = $derived(t(`loot.field.${field.label}` as 'loot.field.count'));

  /** The picker on the field's registry: enchantments, biomes, potions … */
  const pickHere = (kind: PickKind) => pick(kind, 'registry' in field ? field.registry : undefined);

  const num = (e: Event): number | '' => {
    const text = (e.currentTarget as HTMLInputElement).value;
    return text === '' ? '' : Number(text);
  };

  // Lists keep their own rows while editing, so an empty new row does not vanish at once.
  // svelte-ignore state_referenced_locally
  let ids = $state<string[]>(field.kind === 'ids' ? idsOf(value) : []);
  // svelte-ignore state_referenced_locally
  let texts = $state<PlainText[]>(field.kind === 'texts' && Array.isArray(value) && value.every(simpleText) ? value.map(readText) : []);
  // svelte-ignore state_referenced_locally
  let enchants = $state<{ id: string; level: Json }[]>(
    field.kind === 'enchantMap' && value && typeof value === 'object' ? Object.entries(value).map(([id, level]) => ({ id, level })) : [],
  );
  // svelte-ignore state_referenced_locally
  let properties = $state(field.kind === 'properties' ? readProperties(value) : '');

  const writeIds = () => set(idsValue(ids));
  const writeTexts = () => set(texts.length ? texts.map(writeText) : field.required ? [] : undefined);
  function writeEnchants() {
    const out: Json = {};
    for (const e of enchants) if (e.id.trim()) out[e.id.trim()] = e.level;
    set(out);
  }
</script>

<div class="field" class:top={['ids', 'texts', 'enchantMap', 'properties', 'conditions', 'condition', 'json', 'numbers'].includes(field.kind)}>
  <span class="label">{label}{#if !field.required}<span class="optional">{t('recipe.form.optional')}</span>{/if} <HelpButton entry={help} quiet /></span>

  <span class="input">
    {#if field.kind === 'provider'}
      <NumberField value={value ?? 1} onchange={set} />
    {:else if field.kind === 'number'}
      <input type="number" step={field.integer ? 1 : (field.step ?? 'any')} min={field.min} max={field.max} value={value ?? ''} oninput={(e) => set(num(e) === '' ? undefined : num(e))} />
    {:else if field.kind === 'bool'}
      <select value={value === undefined ? '' : String(value)} onchange={(e) => { const v = (e.currentTarget as HTMLSelectElement).value; set(v === '' ? undefined : v === 'true'); }}>
        <option value="">{t('recipe.form.unset')}</option>
        <option value="true">{t('recipe.form.yes')}</option>
        <option value="false">{t('recipe.form.no')}</option>
      </select>
    {:else if field.kind === 'id'}
      <IdInput bind:value={() => (typeof value === 'string' ? value : ''), (v) => set(v === '' && !field.required ? undefined : v)} kind={field.pick} pick={pickHere} />
    {:else if field.kind === 'ids'}
      {#if value !== undefined && typeof value !== 'string' && !Array.isArray(value)}
        <JsonField {value} onchange={set} />
      {:else}
        <span class="column">
          {#each ids as _, i (i)}
            <span class="row">
              <IdInput bind:value={() => ids[i], (v) => { ids[i] = v; writeIds(); }} kind={field.pick} pick={pickHere} />
              <button type="button" class="quiet small" onclick={() => { ids.splice(i, 1); writeIds(); }} aria-label={t('recipe.form.remove')}>×</button>
            </span>
          {/each}
          <button type="button" class="quiet small add" onclick={() => ids.push('')}>+ {t('recipe.form.add')}</button>
        </span>
      {/if}
    {:else if field.kind === 'plain'}
      <input class="grow mono" value={typeof value === 'string' ? value : ''} placeholder={field.placeholder} oninput={(e) => set((e.currentTarget as HTMLInputElement).value)} spellcheck="false" />
    {:else if field.kind === 'select'}
      {@const short = (id: string) => id.replace(/^minecraft:/, '')}
      <select value={typeof value === 'string' ? (field.options.find((o) => short(o) === short(value)) ?? value) : ''} onchange={(e) => { const v = (e.currentTarget as HTMLSelectElement).value; set(v === '' ? undefined : v); }}>
        {#if !field.required}<option value="">{t('recipe.form.unset')}</option>{/if}
        {#each field.options as option (option)}<option value={option}>{t(`loot.opt.${option.replace(/^minecraft:/, '')}` as 'loot.opt.this')}</option>{/each}
        {#if typeof value === 'string' && !field.options.some((o) => short(o) === short(value))}<option value={value}>{value}</option>{/if}
      </select>
    {:else if field.kind === 'text'}
      {#if simpleText(value)}
        {@const text = readText(value)}
        <span class="row">
          <input class="grow" value={text.text} oninput={(e) => set(writeText({ ...text, text: (e.currentTarget as HTMLInputElement).value }))} spellcheck="false" />
          <select value={text.color} onchange={(e) => set(writeText({ ...text, color: (e.currentTarget as HTMLSelectElement).value }))} aria-label={t('form.tooltip.color')}>
            <option value="">{t('form.tooltip.plain')}</option>
            {#each TEXT_COLORS as color (color)}<option value={color}>{color}</option>{/each}
          </select>
          <label class="check"><input type="checkbox" checked={text.italic === true} onchange={(e) => set(writeText({ ...text, italic: (e.currentTarget as HTMLInputElement).checked ? true : text.italic === null ? null : false }))} />{t('loot.text.italic')}</label>
        </span>
      {:else}
        <JsonField {value} onchange={set} />
      {/if}
    {:else if field.kind === 'texts'}
      {#if Array.isArray(value) && !value.every(simpleText)}
        <JsonField {value} onchange={set} />
      {:else}
        <span class="column">
          {#each texts as line, i (i)}
            <span class="row">
              <input class="grow" value={line.text} oninput={(e) => { line.text = (e.currentTarget as HTMLInputElement).value; writeTexts(); }} spellcheck="false" />
              <select value={line.color} onchange={(e) => { line.color = (e.currentTarget as HTMLSelectElement).value; writeTexts(); }} aria-label={t('form.tooltip.color')}>
                <option value="">{t('form.tooltip.plain')}</option>
                {#each TEXT_COLORS as color (color)}<option value={color}>{color}</option>{/each}
              </select>
              <button type="button" class="quiet small" onclick={() => { texts.splice(i, 1); writeTexts(); }} aria-label={t('recipe.form.remove')}>×</button>
            </span>
          {/each}
          <button type="button" class="quiet small add" onclick={() => { texts.push({ text: '', color: '', italic: null, bold: false }); writeTexts(); }}>+ {t('recipe.form.add')}</button>
        </span>
      {/if}
    {:else if field.kind === 'range'}
      {@const range = readRange(value)}
      <span class="row">
        <input type="number" step="1" value={range.min} placeholder={t('loot.range.min')} oninput={(e) => set(writeRange(num(e), range.max))} aria-label={t('loot.range.min')} />
        <span class="muted">–</span>
        <input type="number" step="1" value={range.max} placeholder={t('loot.range.max')} oninput={(e) => set(writeRange(range.min, num(e)))} aria-label={t('loot.range.max')} />
      </span>
    {:else if field.kind === 'numbers'}
      <input
        value={Array.isArray(value) ? value.join(', ') : ''}
        placeholder="0.05, 0.0625, 0.083, 0.1"
        oninput={(e) => {
          const list = (e.currentTarget as HTMLInputElement).value.split(/[,;\s]+/).filter(Boolean).map(Number);
          if (list.every((n) => !Number.isNaN(n))) set(list.length ? list : undefined);
        }}
        spellcheck="false"
      />
    {:else if field.kind === 'enchantMap'}
      <span class="column">
        {#each enchants as e, i (i)}
          <span class="row">
            <IdInput bind:value={() => e.id, (v) => { e.id = v; writeEnchants(); }} kind="other" pick={(k) => pick(k, 'minecraft:enchantment')} />
            <span class="muted">{t('loot.field.level')}</span>
            <NumberField value={e.level} onchange={(v) => { e.level = v; writeEnchants(); }} />
            <button type="button" class="quiet small" onclick={() => { enchants.splice(i, 1); writeEnchants(); }} aria-label={t('recipe.form.remove')}>×</button>
          </span>
        {/each}
        <button type="button" class="quiet small add" onclick={() => enchants.push({ id: '', level: 1 })}>+ {t('recipe.form.add')}</button>
      </span>
    {:else if field.kind === 'levelValue'}
      {@const level = readLevelValue(value)}
      {#if level}
        <span class="row">
          <input type="number" step="0.01" value={level.base} oninput={(e) => set(writeLevelValue(num(e), level.perLevel))} aria-label={t('loot.level.base')} />
          <span class="muted">{t('loot.level.base')}</span>
          <input type="number" step="0.01" value={level.perLevel} oninput={(e) => set(writeLevelValue(level.base, num(e)))} aria-label={t('loot.level.perLevel')} />
          <span class="muted">{t('loot.level.perLevel')}</span>
        </span>
      {:else}
        <JsonField {value} onchange={set} />
      {/if}
    {:else if field.kind === 'properties'}
      <textarea rows="2" value={properties} oninput={(e) => { properties = (e.currentTarget as HTMLTextAreaElement).value; set(writeProperties(properties)); }} placeholder="age=7" spellcheck="false"></textarea>
    {:else if field.kind === 'condition'}
      {#if value && typeof value === 'object'}
        <ModifierCard bind:node={() => getAt(node, field.path), (v) => set(v)} kind="condition" {pick} onremove={() => set({ condition: 'minecraft:killed_by_player' })} />
      {/if}
    {:else if field.kind === 'conditions'}
      <ModifierList node={getAt(node, field.path.slice(0, -1)) ?? node} field={String(field.path[field.path.length - 1])} kind="condition" {pick} />
    {:else}
      <JsonField {value} onchange={set} placeholder={'{}'} />
    {/if}
  </span>
  <HelpText entry={help} quiet />
</div>

<style>
  .field {
    display: grid;
    grid-template-columns: 150px 1fr;
    align-items: center;
    gap: 4px 8px;
    font-size: 13px;
  }
  .field.top {
    align-items: start;
  }
  .label {
    display: flex;
    align-items: center;
    gap: 4px;
    flex-wrap: wrap;
    color: var(--text-muted);
  }
  .optional {
    font-size: 11px;
    opacity: 0.8;
    margin-left: 4px;
  }
  .input {
    display: flex;
    min-width: 0;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 4px;
    flex: 1;
    min-width: 0;
    flex-wrap: wrap;
  }
  .column {
    display: flex;
    flex-direction: column;
    gap: 4px;
    flex: 1;
    min-width: 0;
  }
  .grow {
    flex: 1;
    min-width: 80px;
  }
  input,
  select,
  textarea {
    font: inherit;
    color: var(--text);
    background: var(--bar);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 2px 6px;
    min-width: 0;
  }
  input[type='number'] {
    width: 80px;
  }
  textarea {
    flex: 1;
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
  }
  .mono {
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 3px;
  }
  .muted {
    color: var(--text-muted);
  }
  .small {
    padding: 0 6px;
  }
  .add {
    align-self: flex-start;
  }
</style>
