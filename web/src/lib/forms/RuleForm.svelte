<script lang="ts" module>
  import type { RuleCall } from './rules';

  export interface RuleFormRequest {
    call: RuleCall | null;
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
  import { ACTION_KINDS, CONDITION_KINDS, newAction, newCondition, newRule, TRIGGERS, writeRule, type Action, type Condition, type TriggerId } from './rules';

  interface Props {
    request: RuleFormRequest;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
  }

  let { request, pick }: Props = $props();

  // Mounted fresh per request: the start values are read once on purpose.
  // svelte-ignore state_referenced_locally
  const start = request;
  const editing = start.call !== null;
  let rule = $state<RuleCall>(start.call ? structuredClone($state.snapshot(start.call) as RuleCall) : newRule());
  const trigger = $derived(TRIGGERS[rule.trigger]);
  const written = $derived(writeRule(rule));
  const targetKind = $derived<PickKind>(trigger.target === 'block' ? 'block' : trigger.target === 'entity' ? 'entity' : trigger.target === 'advancement' ? 'advancement' : 'item');
  const actionKinds = $derived(ACTION_KINDS.filter((k) => k !== 'cancel' || trigger.cancellable));
  const h = (key: string) => helpFor([`help.rule.${key}`]);
  const label = (group: string, key: string) => t(`rule.${group}.${key}` as 'rule.trigger.loggedIn');

  function addCondition(kind: string) {
    if (kind) rule.conditions.push(newCondition(kind as Condition['kind']));
  }
  function addAction(kind: string) {
    if (kind) rule.actions.push(newAction(kind as Action['kind']));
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

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="backdrop" onmousedown={cancel} onkeydown={(e) => e.key === 'Escape' && cancel()}>
  <div class="rule-form" role="dialog" aria-modal="true" tabindex="-1" aria-label={t('rule.title')} onmousedown={(e) => e.stopPropagation()}>
    <header>
      <h2>{editing ? t('rule.edit') : t('rule.title')}</h2>
      <HelpToggle />
    </header>
    <HelpText entry={h('form')} />

    <section>
      <h3>{t('rule.when')}</h3>
      <div class="row">
        <select bind:value={rule.trigger} disabled={editing}>
          {#each Object.keys(TRIGGERS) as id (id)}<option value={id}>{label('trigger', id)}</option>{/each}
        </select>
        {#if trigger.target === 'command'}
          <span class="slash">/</span>
          <input class="grow mono" bind:value={rule.target} oninput={() => (rule.target = rule.target.toLowerCase().replace(/[^a-z0-9_]/g, ''))} placeholder={t('rule.targetHint.command')} spellcheck="false" />
        {:else if trigger.target === 'stage'}
          <input class="grow" bind:value={rule.target} placeholder={t('rule.stageHint')} spellcheck="false" />
        {:else if trigger.target === 'key'}
          <input class="grow mono" bind:value={rule.target} oninput={() => (rule.target = rule.target.toLowerCase().replace(/[^a-z0-9_]/g, ''))} placeholder={t('rule.keyHint')} spellcheck="false" />
        {:else if trigger.target}
          <IdInput bind:value={rule.target} kind={targetKind} {pick} placeholder={t(`rule.targetHint.${trigger.target}` as 'rule.targetHint.block')} />
        {/if}
        <HelpButton entry={h(`trigger.${rule.trigger}`)} />
      </div>
      <HelpText entry={h(`trigger.${rule.trigger as TriggerId}`)} />
    </section>

    <section>
      <h3>{t('rule.if')} <HelpButton entry={h('conditions')} /></h3>
      <HelpText entry={h('conditions')} />
      {#each rule.conditions as c, i (i)}
        <div class="row item">
          <span class="kind">{label('condition', c.kind)}</span>
          {#if c.kind === 'held'}
            <IdInput bind:value={c.value} kind="item" {pick} placeholder="minecraft:stick, #c:rods" />
          {:else if c.kind === 'dimension'}
            <IdInput bind:value={c.value} kind="other" pick={(k) => pick(k, 'minecraft:dimension')} placeholder="minecraft:the_nether" />
          {:else if c.kind === 'hasStage' || c.kind === 'lacksStage'}
            <input class="grow" bind:value={c.value} placeholder={t('rule.stageHint')} spellcheck="false" />
          {:else if c.kind === 'chance'}
            <input class="num" type="number" min="0" max="1" step="0.05" bind:value={c.value} />
          {/if}
          <button type="button" class="quiet small" onclick={() => rule.conditions.splice(i, 1)} aria-label={t('recipe.form.remove')}>×</button>
        </div>
      {/each}
      <select class="add" value="" onchange={(e) => { const s = e.currentTarget as HTMLSelectElement; addCondition(s.value); s.value = ''; }}>
        <option value="">+ {t('rule.addCondition')}</option>
        {#each CONDITION_KINDS as k (k)}<option value={k}>{label('condition', k)}</option>{/each}
      </select>
    </section>

    <section>
      <h3>{t('rule.then')} <HelpButton entry={h('actions')} /></h3>
      <HelpText entry={h('actions')} />
      {#each rule.actions as a, i (i)}
        <div class="row item">
          <span class="kind">{label('action', a.kind)}</span>
          {#if a.kind === 'give'}
            <IdInput bind:value={a.item} kind="item" {pick} placeholder="minecraft:diamond" />
            <input class="num" type="number" min="1" max="64" bind:value={a.count} aria-label={t('recipe.form.count')} />
          {:else if a.kind === 'message' || a.kind === 'actionbar' || a.kind === 'title'}
            <input class="grow" bind:value={a.text} spellcheck="false" />
          {:else if a.kind === 'sound'}
            <IdInput bind:value={a.id} kind="other" pick={(k) => pick(k, 'minecraft:sound_event')} placeholder="minecraft:entity.player.levelup" />
          {:else if a.kind === 'effect'}
            <IdInput bind:value={a.id} kind="other" pick={(k) => pick(k, 'minecraft:mob_effect')} placeholder="minecraft:speed" />
            <input class="num" type="number" min="1" bind:value={a.seconds} title={t('rule.seconds')} aria-label={t('rule.seconds')} />
            <span class="muted">{t('rule.seconds')}</span>
            <input class="num" type="number" min="1" max="255" bind:value={a.level} title={t('rule.level')} aria-label={t('rule.level')} />
            <span class="muted">{t('rule.level')}</span>
          {:else if a.kind === 'teleport'}
            <span class="muted">x</span><input class="num" type="number" bind:value={a.x} />
            <span class="muted">y</span><input class="num" type="number" bind:value={a.y} />
            <span class="muted">z</span><input class="num" type="number" bind:value={a.z} />
          {:else if a.kind === 'summon'}
            <IdInput bind:value={a.id} kind="entity" {pick} placeholder="minecraft:pig" />
          {:else if a.kind === 'command'}
            <input class="grow mono" bind:value={a.command} placeholder="say Hallo" spellcheck="false" />
          {:else if a.kind === 'addStage' || a.kind === 'removeStage'}
            <input class="grow" bind:value={a.stage} placeholder={t('rule.stageHint')} spellcheck="false" />
          {/if}
          <button type="button" class="quiet small" onclick={() => rule.actions.splice(i, 1)} aria-label={t('recipe.form.remove')}>×</button>
        </div>
      {/each}
      <select class="add" value="" onchange={(e) => { const s = e.currentTarget as HTMLSelectElement; addAction(s.value); s.value = ''; }}>
        <option value="">+ {t('rule.addAction')}</option>
        {#each actionKinds as k (k)}<option value={k}>{label('action', k)}</option>{/each}
      </select>
    </section>

    {#if rule.extra.length}
      <section>
        <h3>{t('recipe.form.extra')}</h3>
        <code class="extra">{rule.extra.join('\n')}</code>
      </section>
    {/if}

    <pre class="preview">{written.code}</pre>
    <EffectNote effect="reload" />
    {#if written.missing}<p class="warn">{t('rule.missing')}</p>{/if}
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
  .rule-form {
    width: min(680px, calc(100vw - 32px));
    max-height: 90vh;
    overflow: auto;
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
    align-items: center;
    gap: 10px;
  }
  h2 {
    margin: 0;
    font-size: 15px;
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 10px;
    border: 1px solid var(--border);
    border-left: 3px solid var(--accent);
    border-radius: 4px;
  }
  h3 {
    margin: 0;
    font-size: 13px;
    display: flex;
    gap: 6px;
    align-items: center;
  }
  .row {
    display: flex;
    gap: 6px;
    align-items: center;
    flex-wrap: wrap;
  }
  .row > :global(.id) {
    flex: 1 1 220px;
  }
  .slash {
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    color: var(--muted);
  }
  .kind {
    min-width: 130px;
    font-size: 12px;
    color: var(--muted);
  }
  .grow {
    flex: 1;
    min-width: 160px;
  }
  .mono {
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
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
    width: 64px;
  }
  .muted {
    color: var(--muted);
    font-size: 12px;
  }
  .small {
    padding: 2px 8px;
  }
  .add {
    align-self: flex-start;
    font-size: 12px;
    color: var(--accent);
    border-style: dashed;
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
    max-height: 180px;
    overflow: auto;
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
