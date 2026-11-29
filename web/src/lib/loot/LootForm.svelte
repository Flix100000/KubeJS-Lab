<script lang="ts" module>
  import type { Json } from './model';

  /** A loot table file opened in the form. */
  export interface LootFormRequest {
    table: Json;
    /** The id the file overrides or adds, e.g. `minecraft:blocks/stone`; null if the path has none. */
    id: string | null;
    /** Shows the change before it is made; resolves false to go back to the form. */
    confirm?: (json: string) => Promise<boolean>;
    resolve: (json: string | null) => void;
  }
</script>

<script lang="ts">
  import { t } from '../i18n.svelte';
  import type { Pick, PickKind } from '../Picker.svelte';
  import EntryEditor from './EntryEditor.svelte';
  import ModifierList from './ModifierList.svelte';
  import NumberField from './NumberField.svelte';
  import Simulation from './Simulation.svelte';
  import { helpFor } from '../help.svelte';
  import EffectNote from '../help/EffectNote.svelte';
  import HelpButton from '../help/HelpButton.svelte';
  import HelpText from '../help/HelpText.svelte';
  import HelpToggle from '../help/HelpToggle.svelte';
  import { chanceOf, conditionShortcut, formatTable, hasCondition, missingNames, newEntry, newPool, setChance, SHORTCUT_CONDITIONS, TABLE_TYPES, toggleCondition, typeOf } from './model';

  interface Props {
    request: LootFormRequest;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
    /** The game's own version of a table, as JSON text. */
    loadTable: (id: string) => Promise<string>;
    onerror: (error: unknown) => void;
  }

  let { request, pick, loadTable, onerror }: Props = $props();

  // Mounted fresh per request: the start value is read once on purpose.
  // svelte-ignore state_referenced_locally
  // A plain copy: the request sits in the app's state, whose proxies cannot be cloned directly.
  let table = $state<Json>(withPools($state.snapshot(request.table ?? {})));
  /** The form lists pools; a table without any gets an empty list to add to. */
  function withPools(value: Json): Json {
    if (!Array.isArray(value.pools)) value.pools = [];
    return value;
  }
  /** Bumped when a whole table is loaded, so the fields are built anew. */
  let version = $state(0);
  let loading = $state(false);

  const type = $derived(typeOf(table));
  const missing = $derived(missingNames(table));

  async function startFrom(id: string | null) {
    let target = id;
    if (!target) {
      const chosen = await pick('loot');
      if (!chosen) return;
      target = chosen.id;
    }
    loading = true;
    try {
      const loaded = withPools(JSON.parse(await loadTable(target)));
      // A copy of another table rolls its own sequence, named after this file like the game does.
      if (request.id && target !== request.id && loaded.random_sequence === target) loaded.random_sequence = request.id;
      table = loaded;
      version++;
    } catch (error) {
      onerror(error);
    } finally {
      loading = false;
    }
  }

  const num = (e: Event) => {
    const text = (e.currentTarget as HTMLInputElement).value;
    return text === '' ? '' : Number(text);
  };

  let applying = $state(false);
  async function apply() {
    if (missing > 0 || applying) return;
    const json = formatTable($state.snapshot(table));
    applying = true;
    try {
      if (request.confirm && !(await request.confirm(json))) return;
    } finally {
      applying = false;
    }
    request.resolve(json);
  }
  const cancel = () => request.resolve(null);
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="backdrop" onmousedown={cancel} onkeydown={(e) => e.key === 'Escape' && cancel()}>
  <div class="loot-form" role="dialog" aria-modal="true" tabindex="-1" aria-label={t('loot.title')} onmousedown={(e) => e.stopPropagation()}>
    <header>
      <h2>{t('loot.title')}</h2>
      {#if request.id}<code class="id">{request.id}</code>{/if}
      <span class="grow"></span>
      {#if request.id}
        <button type="button" class="quiet small" onclick={() => startFrom(request.id)} disabled={loading} title={t('loot.fromGame.title')}>{t('loot.fromGame')}</button>
      {/if}
      <button type="button" class="quiet small" onclick={() => startFrom(null)} disabled={loading} title={t('loot.fromOther.title')}>{t('loot.fromOther')}</button>
      <HelpToggle />
    </header>

    {#key version}
      <div class="body">
        <div class="table-row">
          <label>
            <span class="with-help">{t('loot.type')} <HelpButton entry={helpFor(['help.loot.type'])} /></span>
            <select value={type} onchange={(e) => (table.type = (e.currentTarget as HTMLSelectElement).value)}>
              {#each TABLE_TYPES as option (option)}<option value={option}>{option.split(':')[1]}</option>{/each}
              {#if type && !TABLE_TYPES.includes(type)}<option value={type}>{type}</option>{/if}
            </select>
          </label>
          <label class="grow">
            <span class="with-help">{t('loot.randomSequence')} <HelpButton entry={helpFor(['help.loot.randomSequence'])} /></span>
            <input
              value={table.random_sequence ?? ''}
              placeholder={request.id ?? ''}
              spellcheck="false"
              oninput={(e) => {
                const v = (e.currentTarget as HTMLInputElement).value;
                if (v) table.random_sequence = v;
                else delete table.random_sequence;
              }}
            />
          </label>
          <HelpText entry={helpFor(['help.loot.type'])} />
          <HelpText entry={helpFor(['help.loot.randomSequence'])} />
        </div>

        {#each table.pools as pool, p (p)}
          <section class="pool">
            <div class="pool-head">
              <strong>{t('loot.pool', { n: String(p + 1) })}</strong>
              <HelpButton entry={helpFor(['help.loot.pool'], undefined, `help.loot.pool.${p}`)} quiet={p > 0} />
              <span class="label">{t('loot.rolls')}</span>
              <HelpButton entry={helpFor(['help.loot.rolls'], undefined, `help.loot.rolls.${p}`)} quiet={p > 0} />
              <NumberField value={pool.rolls ?? 1} onchange={(v) => (pool.rolls = v)} />
              <span class="label">{t('loot.bonusRolls')}</span>
              <HelpButton entry={helpFor(['help.loot.bonusRolls'], undefined, `help.loot.bonusRolls.${p}`)} quiet={p > 0} />
              <NumberField value={pool.bonus_rolls ?? 0} onchange={(v) => (pool.bonus_rolls = v)} />
              <span class="grow"></span>
              <button type="button" class="quiet small" onclick={() => table.pools.splice(p, 1)} title={t('loot.removePool')} aria-label={t('loot.removePool')}>×</button>
              <HelpText entry={helpFor(['help.loot.pool'], undefined, `help.loot.pool.${p}`)} quiet={p > 0} />
              <HelpText entry={helpFor(['help.loot.rolls'], undefined, `help.loot.rolls.${p}`)} quiet={p > 0} />
              <HelpText entry={helpFor(['help.loot.bonusRolls'], undefined, `help.loot.bonusRolls.${p}`)} quiet={p > 0} />
            </div>
            <div class="pool-conditions">
              <label>
                {t('loot.chance')}
                <HelpButton entry={helpFor(['help.loot.chance'], undefined, `help.loot.chance.${p}`)} quiet={p > 0} />
                <input type="number" min="0" max="1" step="0.05" value={chanceOf(pool)} placeholder="1" oninput={(e) => setChance(pool, num(e) as number | '')} />
              </label>
              <label>
                <input type="checkbox" checked={hasCondition(pool, 'minecraft:survives_explosion')} onchange={(e) => toggleCondition(pool, 'minecraft:survives_explosion', (e.currentTarget as HTMLInputElement).checked)} />
                {t('loot.survivesExplosion')}
                <HelpButton entry={helpFor(['help.loot.survivesExplosion'], undefined, `help.loot.survivesExplosion.${p}`)} quiet={p > 0} />
              </label>
              <HelpText entry={helpFor(['help.loot.chance'], undefined, `help.loot.chance.${p}`)} quiet={p > 0} />
              <HelpText entry={helpFor(['help.loot.survivesExplosion'], undefined, `help.loot.survivesExplosion.${p}`)} quiet={p > 0} />
            </div>
            <div class="entries">
              {#each pool.entries ?? [] as _, i (i)}
                <EntryEditor bind:entry={pool.entries[i]} {pick} onremove={() => pool.entries.splice(i, 1)} first={p === 0 && i === 0} />
              {/each}
              <button type="button" class="quiet small add" onclick={() => (pool.entries = [...(pool.entries ?? []), newEntry()])}>+ {t('loot.addEntry')}</button>
            </div>
            <details>
              <summary>{t('loot.poolMore')}</summary>
              <HelpText entry={helpFor(['help.loot.json'], undefined, `help.loot.json.pool.${p}`)} quiet={p > 0} />
              <span class="label">{t('loot.functions')}</span>
              <ModifierList node={pool} field="functions" kind="function" {pick} />
              <span class="label">{t('loot.conditions')}</span>
              <ModifierList node={pool} field="conditions" kind="condition" {pick} skip={conditionShortcut} hide={SHORTCUT_CONDITIONS} />
            </details>
          </section>
        {/each}
        <button type="button" class="quiet add" onclick={() => table.pools.push(newPool())}>+ {t('loot.addPool')}</button>

        <details>
          <summary>{t('loot.tableFunctions')}</summary>
          <HelpText entry={helpFor(['help.loot.json'], undefined, 'help.loot.json.table')} />
          <ModifierList node={table} field="functions" kind="function" {pick} />
        </details>

        <details class="simulate">
          <summary>{t('loot.sim.title')}</summary>
          <HelpText entry={helpFor(['help.loot.sim'])} />
          <Simulation {table} id={request.id} {pick} />
        </details>
      </div>
    {/key}

    <EffectNote effect="reload" />
    {#if missing}<p class="warn">{t('loot.missing', { count: String(missing) })}</p>{/if}
    <div class="buttons">
      <button type="button" class="quiet" onclick={cancel}>{t('dialog.cancel')}</button>
      <button type="button" onclick={apply} disabled={missing > 0 || applying}>{t('recipe.form.apply')}</button>
    </div>
  </div>
</div>

<style>
  .with-help {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.45);
    display: grid;
    place-items: start center;
    padding-top: 4vh;
    z-index: 25;
  }
  .loot-form {
    width: min(760px, calc(100vw - 32px));
    max-height: 90vh;
    display: flex;
    flex-direction: column;
    gap: 10px;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 16px;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 8px;
  }
  /* Title and buttons keep their words together; a narrow form moves whole buttons down. */
  header > :global(*) {
    white-space: nowrap;
  }
  h2 {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
  }
  .id {
    color: var(--accent);
  }
  .grow {
    flex: 1;
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: 10px;
    overflow: auto;
    padding-right: 4px;
  }
  .table-row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .table-row label {
    display: flex;
    flex-direction: column;
    gap: 2px;
    color: var(--muted);
    font-size: 12px;
  }
  input,
  select {
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 4px 6px;
  }
  input[type='number'] {
    width: 64px;
  }
  .pool {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px;
    border: 1px solid var(--border);
    border-radius: 6px;
  }
  .pool-head,
  .pool-conditions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  .pool-conditions label {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 12px;
    color: var(--muted);
  }
  .label {
    color: var(--muted);
    font-size: 12px;
  }
  .entries {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  details {
    font-size: 12px;
    color: var(--muted);
  }
  details[open] {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .small {
    padding: 2px 8px;
  }
  .add {
    align-self: flex-start;
  }
  .warn {
    margin: 0;
    color: var(--error);
    font-size: 12px;
  }
  .simulate {
    border-top: 1px solid var(--border);
    padding-top: 8px;
  }
  .simulate summary {
    color: var(--text);
    font-weight: 600;
    font-size: 13px;
  }
  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
</style>
