<script lang="ts">
  // The functions or conditions of an entry, pool, table or function, each as a card with fields.
  // Edits the list in place; `skip` leaves out what the form shows as a shortcut (count, chance …).
  import { t } from '../i18n.svelte';
  import type { Pick, PickKind } from '../Picker.svelte';
  import ModifierCard from './ModifierCard.svelte';
  import { create, CONDITIONS, FUNCTIONS, shortName, type ModifierKind } from './modifiers';
  import type { Json } from './model';

  interface Props {
    /** The object holding the list. */
    node: Json;
    /** Its key: functions, conditions or terms. */
    field: string;
    kind: ModifierKind;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
    /** Items shown elsewhere as a shortcut; they stay in the list but get no card. */
    skip?: (item: Json) => boolean;
    /** Types not offered for adding, because the form has a shortcut for them. */
    hide?: string[];
  }

  let { node, field, kind, pick, skip = () => false, hide = [] }: Props = $props();

  const list = $derived<Json[]>(Array.isArray(node[field]) ? node[field] : []);
  const shown = $derived(list.map((item, i) => ({ item, i })).filter(({ item }) => !skip(item)));
  const offered = $derived((kind === 'function' ? FUNCTIONS : CONDITIONS).filter((s) => !hide.includes(s.id)));

  function add(id: string) {
    const spec = offered.find((s) => s.id === id);
    if (!spec) return;
    if (!Array.isArray(node[field])) node[field] = [];
    node[field].push(create(spec));
  }
  function remove(i: number) {
    node[field].splice(i, 1);
    if (node[field].length === 0) delete node[field];
  }
  const typeLabel = (id: string) => t(`loot.${kind === 'function' ? 'fn' : 'cond'}.${shortName(id)}` as 'loot.fn.set_count');
</script>

<div class="modifiers">
  {#each shown as { i } (i)}
    <ModifierCard bind:node={node[field][i]} {kind} {pick} onremove={() => remove(i)} />
  {/each}
  <select
    class="add"
    value=""
    onchange={(e) => {
      const select = e.currentTarget as HTMLSelectElement;
      add(select.value);
      select.value = '';
    }}
  >
    <option value="">+ {kind === 'function' ? t('loot.addFunction') : t('loot.addCondition')}</option>
    {#each offered as spec (spec.id)}<option value={spec.id}>{typeLabel(spec.id)}</option>{/each}
  </select>
</div>

<style>
  .modifiers {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .add {
    align-self: flex-start;
    font: inherit;
    font-size: 12px;
    color: var(--brand);
    background: none;
    border: 1px dashed var(--line);
    border-radius: var(--radius);
    padding: 2px 6px;
    cursor: pointer;
  }
</style>
