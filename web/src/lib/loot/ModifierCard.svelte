<script lang="ts">
  // One loot function or condition: its type, then a field per setting from its spec. Types the
  // form does not know are shown as JSON. Functions can carry conditions of their own.
  import { t } from '../i18n.svelte';
  import { helpFor } from '../help.svelte';
  import HelpButton from '../help/HelpButton.svelte';
  import HelpText from '../help/HelpText.svelte';
  import type { Pick, PickKind } from '../Picker.svelte';
  import JsonField from './JsonField.svelte';
  import ModifierField from './ModifierField.svelte';
  import ModifierList from './ModifierList.svelte';
  import { create, CONDITIONS, FUNCTIONS, missingFields, shortName, specOf, typeKey, type ModifierKind } from './modifiers';
  import { typeOf, type Json } from './model';

  interface Props {
    node: Json;
    kind: ModifierKind;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
    onremove: () => void;
  }

  let { node = $bindable(), kind, pick, onremove }: Props = $props();

  const specs = $derived(kind === 'function' ? FUNCTIONS : CONDITIONS);
  const type = $derived(typeOf(node, typeKey(kind)));
  const spec = $derived(specOf(kind, node));
  const missing = $derived(spec ? missingFields(spec, node) : []);
  const prefix = $derived(kind === 'function' ? 'fn' : 'cond');
  let conditionsOpen = $state(false);

  function setType(id: string) {
    const next = specs.find((s) => s.id === id);
    if (!next) return;
    const replaced = create(next);
    // A function's own conditions do not depend on its type.
    if (kind === 'function' && Array.isArray(node.conditions)) replaced.conditions = node.conditions;
    node = replaced;
  }
  const typeHelp = $derived(helpFor([`help.loot.${prefix}.${shortName(type)}`]));
  const label = (id: string) => t(`loot.${prefix}.${shortName(id)}` as 'loot.fn.set_count');
</script>

<div class="card" class:bad={missing.length > 0}>
  <div class="head">
    <select value={type} onchange={(e) => setType((e.currentTarget as HTMLSelectElement).value)} aria-label={kind === 'function' ? t('loot.functionType') : t('loot.conditionType')}>
      {#each specs as s (s.id)}<option value={s.id}>{label(s.id)}</option>{/each}
      {#if !spec}<option value={type}>{type}</option>{/if}
    </select>
    <HelpButton entry={typeHelp} quiet />
    <span class="grow"></span>
    <button type="button" class="quiet small" onclick={onremove} title={t('recipe.form.remove')} aria-label={t('recipe.form.remove')}>×</button>
    <HelpText entry={typeHelp} quiet />
  </div>

  {#if spec}
    {#each spec.fields.filter((f) => !f.when || f.when(node)) as f (f.label)}
      <ModifierField {node} field={f} {pick} />
    {/each}
  {:else}
    <p class="muted">{t('loot.unknownModifier')}</p>
    <JsonField value={node} onchange={(v) => v && typeof v === 'object' && (node = v)} />
  {/if}

  {#if missing.length}
    <p class="warn">{t('loot.modifierMissing', { fields: missing.map((f) => t(`loot.field.${f.label}` as 'loot.field.count')).join(', ') })}</p>
  {/if}

  {#if kind === 'function' && spec}
    <button type="button" class="quiet small toggle" onclick={() => (conditionsOpen = !conditionsOpen)} aria-expanded={conditionsOpen}>
      {conditionsOpen ? '▾' : '▸'} {t('loot.functionConditions', { count: String(node.conditions?.length ?? 0) })}
    </button>
    {#if conditionsOpen}
      <div class="nested">
        <ModifierList {node} field="conditions" kind="condition" {pick} />
      </div>
    {/if}
  {/if}
</div>

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 6px 8px;
    border: 1px solid var(--line);
    border-left: 3px solid var(--brand);
    border-radius: var(--radius);
    background: var(--bg);
  }
  .card.bad {
    border-left-color: var(--error);
  }
  .head {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  .head select {
    font: inherit;
    font-weight: 600;
    color: var(--text);
    background: var(--bar);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 2px 4px;
  }
  .grow {
    flex: 1;
  }
  .small {
    padding: 0 6px;
  }
  .muted {
    margin: 0;
    color: var(--text-muted);
    font-size: 12px;
  }
  .warn {
    margin: 0;
    color: var(--error);
    font-size: 12px;
  }
  .toggle {
    align-self: flex-start;
    font-size: 12px;
  }
  .nested {
    padding-left: 10px;
    border-left: 1px dashed var(--line);
  }
</style>
