<script lang="ts">
  import EmptyState from '../ui/EmptyState.svelte';
  // Rolls the table as it stands in the form (saved or not) many times on the server and shows
  // what drops how often, with the tool, enchantments and killer a player would bring.
  import { itemIcon, simulateLoot, type LootSimulation } from '../api';
  import { locale, t } from '../i18n.svelte';
  import type { Pick, PickKind } from '../Picker.svelte';
  import { helpFor } from '../help.svelte';
  import HelpButton from '../help/HelpButton.svelte';
  import HelpText from '../help/HelpText.svelte';
  import IdInput from '../recipes/IdInput.svelte';
  import { formatTable, typeOf, type Json } from './model';

  interface Props {
    table: Json;
    id: string | null;
    pick: (kind: PickKind) => Promise<Pick | null>;
  }

  let { table, id, pick }: Props = $props();

  const type = $derived(typeOf(table));
  const forBlocks = $derived(type === 'minecraft:block');
  const forEntities = $derived(type === 'minecraft:entity');

  /** The hand a player would use for this kind of table. */
  function defaultTool(kind: string): string {
    if (kind === 'minecraft:block') return 'minecraft:diamond_pickaxe';
    if (kind === 'minecraft:entity') return 'minecraft:diamond_sword';
    if (kind === 'minecraft:fishing') return 'minecraft:fishing_rod';
    return '';
  }

  let rolls = $state(1000);
  // svelte-ignore state_referenced_locally
  let tool = $state(defaultTool(typeOf(table)));
  let silkTouch = $state(false);
  let fortune = $state(0);
  let looting = $state(0);
  let byPlayer = $state(true);
  let block = $state('');
  let entity = $state('');
  let luck = $state(0);
  let running = $state(false);
  let error = $state<string | null>(null);
  let result = $state<LootSimulation | null>(null);

  async function run() {
    running = true;
    error = null;
    try {
      const enchantments: Record<string, number> = {};
      if (silkTouch) enchantments['minecraft:silk_touch'] = 1;
      if (fortune) enchantments['minecraft:fortune'] = fortune;
      if (looting) enchantments['minecraft:looting'] = looting;
      result = await simulateLoot({
        id: id ?? undefined,
        json: formatTable($state.snapshot(table)),
        rolls,
        tool: tool.trim() || undefined,
        enchantments,
        block: block.trim() || undefined,
        entity: entity.trim() || undefined,
        byPlayer,
        luck: luck || undefined,
      });
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
      result = null;
    } finally {
      running = false;
    }
  }

  // Numbers as the UI language writes them: 0,5 in German, 0.5 in English.
  const lang = $derived(locale.lang === 'de' ? 'de-DE' : 'en-US');
  const decimal = (n: number, digits: number) => n.toLocaleString(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const percent = (n: number) => `${decimal(n * 100, n < 0.1 ? 1 : 0)} %`;
  const iconOf = (itemId: string) => itemIcon(itemId);
</script>

<section class="sim">
  <div class="controls">
    <label>
      <span class="with-help">{t('loot.sim.rolls')} <HelpButton entry={helpFor(['help.loot.sim.rolls'])} /></span>
      <select bind:value={rolls}>
        {#each [100, 1000, 10000] as n (n)}<option value={n}>{n.toLocaleString(lang)}</option>{/each}
      </select>
    </label>
    <label class="grow">
      <span class="with-help">{t('loot.sim.tool')} <HelpButton entry={helpFor(['help.loot.sim.tool'])} /></span>
      <IdInput bind:value={tool} kind="item" {pick} placeholder={t('loot.sim.noTool')} />
    </label>
    <HelpText entry={helpFor(['help.loot.sim.rolls'])} />
    <HelpText entry={helpFor(['help.loot.sim.tool'])} />
  </div>
  <div class="controls">
    <label><input type="checkbox" bind:checked={silkTouch} /> {t('loot.sim.silkTouch')}</label>
    <label>
      {t('loot.sim.fortune')}
      <select bind:value={fortune}>{#each [0, 1, 2, 3] as n (n)}<option value={n}>{n || '–'}</option>{/each}</select>
    </label>
    <label>
      {t('loot.sim.looting')}
      <select bind:value={looting}>{#each [0, 1, 2, 3] as n (n)}<option value={n}>{n || '–'}</option>{/each}</select>
    </label>
    <label>{t('loot.sim.luck')} <HelpButton entry={helpFor(['help.loot.sim.luck'])} /> <input type="number" step="1" bind:value={luck} /></label>
    {#if forEntities}
      <label><input type="checkbox" bind:checked={byPlayer} /> {t('loot.sim.byPlayer')} <HelpButton entry={helpFor(['help.loot.sim.byPlayer'])} /></label>
    {/if}
    <HelpText entry={helpFor(['help.loot.sim.luck'])} />
    {#if forEntities}<HelpText entry={helpFor(['help.loot.sim.byPlayer'])} />{/if}
  </div>
  {#if forBlocks || forEntities}
    <div class="controls">
      <label class="grow">
        {forBlocks ? t('loot.sim.block') : t('loot.sim.entity')}
        {#if forBlocks}
          <IdInput bind:value={block} kind="block" {pick} placeholder={t('loot.sim.fromId')} />
        {:else}
          <IdInput bind:value={entity} kind="entity" {pick} placeholder={t('loot.sim.fromId')} />
        {/if}
      </label>
    </div>
  {/if}
  <div class="controls">
    <button type="button" onclick={run} disabled={running}>{running ? t('loot.sim.running') : t('loot.sim.run')}</button>
    {#if result}
      <span class="muted">
        {t('loot.sim.summary', { rolls: result.rolls.toLocaleString(lang), nothing: percent(result.nothing) })}
      </span>
    {/if}
  </div>
  {#if error}<p class="warn">{error}</p>{/if}
  {#if result}
    {#if result.drops.length === 0}
      <EmptyState icon="minecraft:chest" title={t('loot.sim.none')} />
    {:else}
      <table>
        <thead>
          <tr>
            <th></th>
            <th>{t('loot.sim.item')}</th>
            <th class="num" title={t('loot.sim.averageHint')}>{t('loot.sim.average')}</th>
            <th class="num" title={t('loot.sim.chanceHint')}>{t('loot.sim.chance')}</th>
            <th class="num">{t('loot.sim.range')}</th>
          </tr>
        </thead>
        <tbody>
          {#each result.drops as drop (drop.id)}
            <tr>
              <td><img src={iconOf(drop.id)} alt="" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')} /></td>
              <td><code>{drop.id}</code></td>
              <td class="num">{decimal(drop.average, 2)}</td>
              <td class="num">{percent(drop.chance)}</td>
              <td class="num">{drop.min === drop.max ? drop.max : `${drop.min}–${drop.max}`}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  {/if}
</section>

<style>
  .with-help {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .sim {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .controls {
    display: flex;
    align-items: flex-end;
    gap: 10px;
    flex-wrap: wrap;
  }
  .controls label {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 13px;
    color: var(--text-muted);
  }
  .controls label.grow {
    flex: 1;
    min-width: 220px;
    flex-direction: column;
    align-items: stretch;
  }
  input,
  select {
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 3px 5px;
  }
  input[type='number'] {
    width: 56px;
  }
  table {
    border-collapse: collapse;
    font-size: 13px;
  }
  th,
  td {
    padding: 2px 8px;
    text-align: left;
    border-bottom: 1px solid var(--line);
  }
  th {
    color: var(--text-muted);
    font-weight: normal;
  }
  .num {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  td img {
    width: 18px;
    height: 18px;
    image-rendering: pixelated;
    display: block;
  }
  .muted {
    color: var(--text-muted);
    font-size: 13px;
    margin: 0;
  }
  .warn {
    color: var(--error);
    font-size: 13px;
    margin: 0;
  }
</style>
