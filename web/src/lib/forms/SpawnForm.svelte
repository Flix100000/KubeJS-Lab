<script lang="ts" module>
  import type { SpawnCall, SpawnKind } from './spawn';

  export interface SpawnFormRequest {
    call: SpawnCall | null;
    kind: SpawnKind;
    confirm?: (code: string) => Promise<boolean>;
    resolve: (code: string | null) => void;
  }
</script>

<script lang="ts">
  import { t } from '../i18n.svelte';
  import { helpFor } from '../help.svelte';
  import EffectNote from '../help/EffectNote.svelte';
  import HelpButton from '../help/HelpButton.svelte';
  import HelpText from '../help/HelpText.svelte';
  import HelpToggle from '../help/HelpToggle.svelte';
  import type { Pick, PickKind } from '../Picker.svelte';
  import IdInput from '../recipes/IdInput.svelte';
  import { GEAR_SLOTS, newSpawnCall, SPAWN_REASONS, writeSpawn } from './spawn';

  interface Props {
    request: SpawnFormRequest;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
  }

  let { request, pick }: Props = $props();

  // Mounted fresh per request: the start values are read once on purpose.
  // svelte-ignore state_referenced_locally
  const start = request;
  const editing = start.call !== null;
  let call = $state<SpawnCall>(start.call ? structuredClone($state.snapshot(start.call) as SpawnCall) : newSpawnCall(start.kind));
  const written = $derived(writeSpawn(call));
  const h = (key: string) => helpFor([`help.spawn.${key}`]);
  const num = (e: Event): number | '' => {
    const v = (e.currentTarget as HTMLInputElement).value;
    return v === '' ? '' : Number(v);
  };
  function toggleReason(reason: string, on: boolean) {
    call.reasons = on ? [...call.reasons, reason] : call.reasons.filter((r) => r !== reason);
  }

  let applying = $state(false);
  async function apply() {
    if (written.missing || applying) return;
    const code = written.code;
    applying = true;
    try {
      if (start.confirm && !(await start.confirm(code))) return;
    } finally {
      applying = false;
    }
    start.resolve(code);
  }
  const cancel = () => start.resolve(null);
</script>

{#snippet idList(values: string[], kind: PickKind, registry: string, placeholder: string)}
  <span class="column">
    {#each values as _, i (i)}
      <span class="row">
        <IdInput bind:value={values[i]} {kind} pick={(k) => pick(k, registry)} {placeholder} />
        <button type="button" class="quiet small" onclick={() => values.splice(i, 1)} aria-label={t('recipe.form.remove')}>×</button>
      </span>
    {/each}
    <button type="button" class="quiet small add" onclick={() => values.push('')}>+ {t('recipe.form.add')}</button>
  </span>
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="backdrop" onmousedown={cancel} onkeydown={(e) => e.key === 'Escape' && cancel()}>
  <div class="spawn-form" role="dialog" aria-modal="true" tabindex="-1" aria-label={t('spawn.title')} onmousedown={(e) => e.stopPropagation()}>
    <header>
      <h2>{editing ? t('spawn.edit') : t('spawn.title')}</h2>
      <HelpToggle />
    </header>

    <div class="field">
      <span class="label">{t('spawn.kind')} <HelpButton entry={h(`kind.${call.kind}`)} /></span>
      <select bind:value={call.kind} disabled={editing}>
        <option value="block">{t('spawn.kind.block')}</option>
        <option value="equip">{t('spawn.kind.equip')}</option>
      </select>
      <HelpText entry={h(`kind.${call.kind}`)} />
    </div>
    <div class="field">
      <span class="label">{t('spawn.mob')} <HelpButton entry={h('mob')} /></span>
      <IdInput bind:value={call.target} kind="entity" {pick} placeholder="minecraft:zombie" />
      <HelpText entry={h('mob')} />
    </div>

    {#if call.kind === 'block'}
      <h3>{t('spawn.where')}</h3>
      <HelpText entry={h('where')} />
      <div class="field top">
        <span class="label">{t('spawn.dimensions')}</span>
        {@render idList(call.dimensions, 'other', 'minecraft:dimension', 'minecraft:overworld')}
      </div>
      <div class="field top">
        <span class="label">{t('spawn.biomes')}</span>
        {@render idList(call.biomes, 'other', 'minecraft:worldgen/biome', 'minecraft:plains')}
      </div>
      <div class="field">
        <span class="label">{t('spawn.height')} <HelpButton entry={h('height')} /></span>
        <span class="row">
          <input class="num" type="number" value={call.minY} oninput={(e) => (call.minY = num(e))} placeholder="-64" aria-label="min" />
          <span class="muted">–</span>
          <input class="num" type="number" value={call.maxY} oninput={(e) => (call.maxY = num(e))} placeholder="320" aria-label="max" />
        </span>
        <HelpText entry={h('height')} />
      </div>
      <div class="field">
        <span class="label">{t('spawn.light')} <HelpButton entry={h('light')} /></span>
        <span class="row">
          <input class="num" type="number" min="0" max="15" value={call.minLight} oninput={(e) => (call.minLight = num(e))} placeholder="0" aria-label="min" />
          <span class="muted">–</span>
          <input class="num" type="number" min="0" max="15" value={call.maxLight} oninput={(e) => (call.maxLight = num(e))} placeholder="15" aria-label="max" />
        </span>
        <HelpText entry={h('light')} />
      </div>
      <div class="field top">
        <span class="label">{t('spawn.reasons')} <HelpButton entry={h('reasons')} /></span>
        <span class="reasons">
          {#each SPAWN_REASONS as reason (reason)}
            <label><input type="checkbox" checked={call.reasons.includes(reason)} onchange={(e) => toggleReason(reason, (e.currentTarget as HTMLInputElement).checked)} /> {t(`spawn.reason.${reason}` as 'spawn.reason.NATURAL')}</label>
          {/each}
        </span>
        <HelpText entry={h('reasons')} />
      </div>
    {:else}
      <h3>{t('spawn.gear')}</h3>
      {#each GEAR_SLOTS as slot (slot)}
        <div class="field">
          <span class="label">{t(`spawn.slot.${slot}` as 'spawn.slot.headArmorItem')}</span>
          <IdInput bind:value={call.gear[slot]} kind="item" {pick} placeholder="" />
        </div>
      {/each}
      <div class="field">
        <span class="label">{t('spawn.maxHealth')} <HelpButton entry={h('health')} /></span>
        <input class="num" type="number" min="1" value={call.maxHealth} oninput={(e) => (call.maxHealth = num(e))} />
        <HelpText entry={h('health')} />
      </div>
      <div class="field">
        <span class="label">{t('spawn.chance')} <HelpButton entry={h('chance')} /></span>
        <input class="num" type="number" min="0" max="1" step="0.05" bind:value={call.chance} />
        <HelpText entry={h('chance')} />
      </div>
    {/if}

    {#if call.extra.length}
      <div class="field top">
        <span class="label">{t('recipe.form.extra')}</span>
        <code class="extra">{call.extra.join('\n')}</code>
      </div>
    {/if}

    <pre class="preview">{written.code}</pre>
    <EffectNote effect="reload" />
    {#if written.missing}<p class="warn">{t('spawn.missing')}</p>{/if}
    <div class="buttons">
      <button type="button" class="quiet" onclick={cancel}>{t('dialog.cancel')}</button>
      <button type="button" onclick={apply} disabled={written.missing || applying}>{editing ? t('recipe.form.apply') : t('recipe.form.insert')}</button>
    </div>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.45);
    display: grid;
    place-items: start center;
    padding-top: 4vh;
    z-index: 25;
  }
  .spawn-form {
    width: min(640px, calc(100vw - 32px));
    max-height: 90vh;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: 8px;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 16px;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
  }
  header {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  h2 {
    margin: 0;
    font-size: 15px;
  }
  h3 {
    margin: 6px 0 0;
    font-size: 12px;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .field {
    display: grid;
    grid-template-columns: 160px 1fr;
    align-items: center;
    gap: 4px 8px;
  }
  .field.top {
    align-items: start;
  }
  .label {
    display: flex;
    gap: 4px;
    align-items: center;
    font-weight: 600;
  }
  .row {
    display: flex;
    gap: 4px;
    align-items: center;
  }
  .column {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
  .reasons {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 2px 10px;
    font-size: 12px;
  }
  .reasons label {
    display: flex;
    gap: 4px;
    align-items: center;
  }
  input,
  select {
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 4px 6px;
    min-width: 0;
  }
  .num {
    width: 80px;
  }
  .muted {
    color: var(--muted);
  }
  .small {
    padding: 2px 8px;
  }
  .add {
    align-self: flex-start;
  }
  .extra {
    white-space: pre-wrap;
    color: var(--muted);
    font-size: 12px;
  }
  .preview {
    margin: 0;
    padding: 8px;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 4px;
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    font-size: 12px;
    white-space: pre-wrap;
  }
  .warn {
    margin: 0;
    color: var(--error);
    font-size: 12px;
  }
  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
</style>
