<script lang="ts" module>
  /** Each entry keeps its own open help texts. */
  let nextEntry = 0;
</script>

<script lang="ts">
  // One loot entry: what drops (item, tag, another table, ...), how likely, how many. Group-like
  // entries hold more entries and show them nested.
  import { t } from '../i18n.svelte';
  import type { Pick, PickKind } from '../Picker.svelte';
  import IdInput from '../recipes/IdInput.svelte';
  import EntryEditor from './EntryEditor.svelte';
  import ModifierList from './ModifierList.svelte';
  import NumberField from './NumberField.svelte';
  import { helpFor } from '../help.svelte';
  import HelpButton from '../help/HelpButton.svelte';
  import HelpText from '../help/HelpText.svelte';
  import { commonTag } from '../target/tags';
  import {
    chanceOf,
    COMPOSITE,
    countEditable,
    countOf,
    ENTRY_TYPES,
    hasCondition,
    newEntry,
    others,
    conditionShortcut,
    SHORTCUT_CONDITIONS,
    setChance,
    setCount,
    toggleCondition,
    typeOf,
    type Json,
  } from './model';

  interface Props {
    entry: Json;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
    onremove: () => void;
    /** The first entry of the table: only its help texts start open for beginners. */
    first?: boolean;
  }

  let { entry = $bindable(), pick, onremove, first = false }: Props = $props();
  const uid = nextEntry++;
  const h = (name: string) => helpFor([`help.loot.${name}`], undefined, `help.loot.${name}.entry${uid}`);

  let more = $state(false);
  const type = $derived(typeOf(entry));
  /** 1.21 names the table of a loot_table entry `value`; items and tags use `name`. */
  const idKey = $derived(type === 'minecraft:loot_table' ? 'value' : 'name');
  const idKind = $derived<PickKind>(type === 'minecraft:tag' ? 'tag' : type === 'minecraft:loot_table' ? 'loot' : 'item');
  const hasId = $derived(type === 'minecraft:item' || type === 'minecraft:tag' || type === 'minecraft:loot_table');

  function setType(next: string) {
    const old = idKey;
    entry.type = next;
    const key = next === 'minecraft:loot_table' ? 'value' : 'name';
    if (old !== key && typeof entry[old] === 'string') {
      entry[key] = entry[old];
      delete entry[old];
    }
    if (COMPOSITE.has(next) && !Array.isArray(entry.children)) entry.children = [newEntry()];
    if (next === 'minecraft:tag' && entry.expand === undefined) entry.expand = true;
  }
  const num = (e: Event) => {
    const text = (e.currentTarget as HTMLInputElement).value;
    return text === '' ? undefined : Number(text);
  };
  /** The plain count is the Count field above (items only), so it gets no card. */
  const countShown = $derived(type === 'minecraft:item' && countEditable(entry));
  const countShortcut = (item: Json) => countShown && others([item], 'function').length === 0;

  function setOptional(key: 'weight' | 'quality', value: number | undefined) {
    if (value === undefined) delete entry[key];
    else entry[key] = value;
  }
</script>

<div class="entry">
  <div class="row">
    <select value={type} onchange={(e) => setType((e.currentTarget as HTMLSelectElement).value)} aria-label={t('loot.entry.type')}>
      {#each ENTRY_TYPES as option (option)}<option value={option}>{t(`loot.entry.${option.split(':')[1]}` as 'loot.entry.item')}</option>{/each}
      {#if !ENTRY_TYPES.includes(type)}<option value={type}>{type}</option>{/if}
    </select>
    <HelpButton entry={h('entry.type')} quiet={!first} />
    {#if hasId && (typeof entry[idKey] === 'string' || entry[idKey] === undefined)}
      <!-- A tag entry names the tag without the # the picker puts in front. -->
      <IdInput
        bind:value={() => entry[idKey] ?? '', (v) => (entry[idKey] = type === 'minecraft:tag' ? v.replace(/^#/, '') : v)}
        kind={idKind}
        {pick}
        placeholder={type === 'minecraft:tag' ? commonTag('gems') : 'minecraft:diamond'}
      />
    {:else if hasId}
      <span class="muted">{t('loot.entry.inline')}</span>
    {/if}
    <button type="button" class="quiet small" onclick={onremove} title={t('recipe.form.remove')} aria-label={t('recipe.form.remove')}>×</button>
    <HelpText entry={h('entry.type')} quiet={!first} />
  </div>
  <div class="row small-row">
    <label>{t('loot.entry.weight')} <input type="number" min="1" step="1" value={entry.weight ?? ''} placeholder="1" oninput={(e) => setOptional('weight', num(e))} /> <HelpButton entry={h('entry.weight')} quiet={!first} /></label>
    <label>{t('loot.entry.quality')} <input type="number" step="1" value={entry.quality ?? ''} placeholder="0" oninput={(e) => setOptional('quality', num(e))} /> <HelpButton entry={h('entry.quality')} quiet={!first} /></label>
    {#if type === 'minecraft:item' && countEditable(entry)}
      <span class="label">{t('loot.entry.count')}</span>
      <HelpButton entry={h('entry.count')} quiet={!first} />
      <NumberField value={countOf(entry) ?? 1} onchange={(v) => setCount(entry, v)} />
    {/if}
    {#if type === 'minecraft:tag'}
      <label><input type="checkbox" checked={entry.expand === true} onchange={(e) => (entry.expand = (e.currentTarget as HTMLInputElement).checked)} /> {t('loot.entry.expand')} <HelpButton entry={h('entry.expand')} quiet={!first} /></label>
    {/if}
    <HelpText entry={h('entry.weight')} quiet={!first} />
    <HelpText entry={h('entry.quality')} quiet={!first} />
    {#if type === 'minecraft:item' && countEditable(entry)}<HelpText entry={h('entry.count')} quiet={!first} />{/if}
    {#if type === 'minecraft:tag'}<HelpText entry={h('entry.expand')} quiet={!first} />{/if}
  </div>
  <div class="row small-row">
    <label>
      {t('loot.chance')}
      <HelpButton entry={h('chance')} quiet={!first} />
      <input type="number" min="0" max="1" step="0.05" value={chanceOf(entry)} placeholder="1" oninput={(e) => setChance(entry, num(e) ?? '')} />
    </label>
    <label>
      <input type="checkbox" checked={hasCondition(entry, 'minecraft:survives_explosion')} onchange={(e) => toggleCondition(entry, 'minecraft:survives_explosion', (e.currentTarget as HTMLInputElement).checked)} />
      {t('loot.survivesExplosion')}
      <HelpButton entry={h('survivesExplosion')} quiet={!first} />
    </label>
    <button type="button" class="quiet small more" onclick={() => (more = !more)} aria-expanded={more}>{more ? '▾' : '▸'} {t('loot.more')}</button>
    <HelpText entry={h('chance')} quiet={!first} />
    <HelpText entry={h('survivesExplosion')} quiet={!first} />
  </div>
  {#if more}
    <div class="json">
      <HelpText entry={h('json')} />
      <span class="label">{t('loot.functions')}</span>
      <ModifierList node={entry} field="functions" kind="function" {pick} skip={countShortcut} hide={countShown ? ['minecraft:set_count'] : []} />
      <span class="label">{t('loot.conditions')}</span>
      <ModifierList node={entry} field="conditions" kind="condition" {pick} skip={conditionShortcut} hide={SHORTCUT_CONDITIONS} />
    </div>
  {/if}
  {#if COMPOSITE.has(type) && Array.isArray(entry.children)}
    <div class="children">
      {#each entry.children as _, i (i)}
        <EntryEditor bind:entry={entry.children[i]} {pick} onremove={() => entry.children.splice(i, 1)} />
      {/each}
      <button type="button" class="quiet small add" onclick={() => entry.children.push(newEntry())}>+ {t('loot.addEntry')}</button>
    </div>
  {/if}
</div>

<style>
  .entry {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 6px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--bg);
  }
  .row {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  .small-row {
    font-size: 13px;
    color: var(--text-muted);
  }
  .small-row label {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  /* The "Functions and conditions" toggle is a text button: the forms' rule for the square × button at
     the end of a row (forms.css) must not squeeze it into a 26 px column. */
  .entry .row.small-row > button.more {
    width: auto;
    height: auto;
    padding: 2px 6px;
    font-size: inherit;
    color: inherit;
    white-space: nowrap;
  }
  .entry .row.small-row > button.more:hover:not(:disabled) {
    background: var(--surface-2);
    color: var(--text);
  }
  .label {
    color: var(--text-muted);
    font-size: 13px;
  }
  input[type='number'] {
    width: 64px;
  }
  input,
  select {
    font: inherit;
    color: var(--text);
    background: var(--bar);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 3px 5px;
  }
  .json {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .children {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-left: 16px;
  }
  .small {
    padding: 2px 8px;
  }
  .add {
    align-self: flex-start;
  }
  .muted {
    color: var(--text-muted);
  }
</style>
