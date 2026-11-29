<script lang="ts" module>
  import type { RuleCall, TriggerId } from './rules';

  export interface RuleFormRequest {
    call: RuleCall | null;
    /** For a new rule: the trigger to start with, e.g. an own command. */
    trigger?: TriggerId;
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
  import { COUNTER_OPS, CONDITION_KINDS, isBlockTrigger, SERVER_ACTIONS, SERVER_CONDITIONS, newAction, newCondition, newRule, TRIGGERS, writeRule, type Action, type Condition } from './rules';

  /** Triggers and actions in groups, so the long lists stay easy to scan. */
  const TRIGGER_GROUPS: [string, TriggerId[]][] = [
    ['player', ['loggedIn', 'loggedOut', 'respawned', 'died', 'playerHurt', 'chat', 'dimensionChanged', 'advancement', 'inventoryChanged', 'chestOpened', 'chestClosed', 'inventoryOpened', 'inventoryClosed']],
    ['time', ['every']],
    ['blocks', ['blockRightClicked', 'blockLeftClicked', 'blockBroken', 'blockPlaced', 'farmlandTrampled']],
    ['items', ['itemRightClicked', 'itemOnMob', 'foodEaten', 'crafted', 'smelted', 'pickedUp', 'itemDropped', 'itemBroke']],
    ['mobs', ['mobKilled', 'mobHurt']],
    ['commands', ['command', 'publicCommand', 'commandUsed', 'keyPressed']],
    ['world', ['explosionBefore', 'explosionAfter', 'serverLoaded']],
    ['stages', ['stageAdded', 'stageRemoved']],
  ];
  const ACTION_GROUPS: [string, Action['kind'][]][] = [
    ['items', ['give', 'takeItem']],
    ['messages', ['message', 'broadcast', 'actionbar', 'title', 'sound']],
    ['player', ['effect', 'heal', 'damage', 'xp', 'teleport']],
    ['world', ['particles', 'summon', 'setBlock', 'command']],
    ['progress', ['addStage', 'removeStage', 'counterAdd', 'counterSet', 'checkCounter']],
    ['flow', ['wait', 'cancel']],
  ];

  interface Props {
    request: RuleFormRequest;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
  }

  let { request, pick }: Props = $props();

  // Mounted fresh per request: the start values are read once on purpose.
  // svelte-ignore state_referenced_locally
  const start = request;
  const editing = start.call !== null;
  let rule = $state<RuleCall>(start.call ? structuredClone($state.snapshot(start.call) as RuleCall) : newRule(start.trigger));
  const trigger = $derived(TRIGGERS[rule.trigger]);
  const written = $derived(writeRule(rule));
  const targetKind = $derived<PickKind>(trigger.target === 'block' ? 'block' : trigger.target === 'entity' ? 'entity' : trigger.target === 'advancement' ? 'advancement' : 'item');
  // A rule without a player (explosions, server start) can only do and check what needs none.
  const allowed = (k: Action['kind']) => (k !== 'cancel' || trigger.cancellable) && (!trigger.server || SERVER_ACTIONS.includes(k));
  const conditionKinds = $derived(CONDITION_KINDS.filter((k) => !trigger.server || SERVER_CONDITIONS.includes(k)));
  const blockTrigger = $derived(isBlockTrigger(rule.trigger));
  // A timer needs a time: switching to it fills one in.
  let lastTrigger = rule.trigger;
  $effect(() => {
    if (rule.trigger === lastTrigger) return;
    lastTrigger = rule.trigger;
    if (TRIGGERS[rule.trigger].target === 'seconds' && !rule.target) rule.target = '10';
  });
  const h = (key: string) => helpFor([`help.rule.${key}`]);
  const label = (group: string, key: string) => t(`rule.${group}.${key}` as 'rule.trigger.loggedIn');

  /** Counter names are stored on the player; plain letters keep them easy to reuse. */
  const cleanName = (name: string) => name.toLowerCase().replace(/[^a-z0-9_]/g, '_');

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

{#snippet counterCheck(c: { name: string; op: string; value: number })}
  <input class="grow mono" bind:value={c.name} oninput={() => (c.name = cleanName(c.name))} placeholder={t('rule.counterHint')} spellcheck="false" />
  <select bind:value={c.op}>
    {#each COUNTER_OPS as op (op)}<option value={op}>{t(`rule.op.${op}`)}</option>{/each}
  </select>
  <input class="num" type="number" step="1" bind:value={c.value} aria-label={t('rule.amount')} />
{/snippet}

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
          {#each TRIGGER_GROUPS as [group, ids] (group)}
            <optgroup label={t(`rule.group.${group}` as 'rule.group.player')}>
              {#each ids as id (id)}<option value={id}>{label('trigger', id)}</option>{/each}
            </optgroup>
          {/each}
        </select>
        {#if trigger.target === 'command'}
          <span class="slash">/</span>
          <input class="grow mono" bind:value={rule.target} oninput={() => (rule.target = rule.target.toLowerCase().replace(/[^a-z0-9_]/g, ''))} placeholder={t('rule.targetHint.command')} spellcheck="false" />
        {:else if trigger.target === 'stage'}
          <input class="grow" bind:value={rule.target} placeholder={t('rule.stageHint')} spellcheck="false" />
        {:else if trigger.target === 'seconds'}
          <span class="muted">{t('rule.every')}</span>
          <input class="num" type="number" min="0.05" step="0.5" bind:value={rule.target} aria-label={t('rule.seconds')} />
          <span class="muted">{t('rule.seconds')}</span>
        {:else if trigger.target === 'text'}
          <input class="grow" bind:value={rule.target} placeholder={t('rule.chatHint')} spellcheck="false" />
        {:else if trigger.target === 'dimension'}
          <IdInput bind:value={rule.target} kind="other" pick={(k) => pick(k, 'minecraft:dimension')} placeholder={t('rule.dimensionHint')} />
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
          {:else if c.kind === 'counter'}
            {@render counterCheck(c)}
          {/if}
          <button type="button" class="quiet small" onclick={() => rule.conditions.splice(i, 1)} aria-label={t('recipe.form.remove')}>×</button>
        </div>
      {/each}
      <select class="add" value="" onchange={(e) => { const s = e.currentTarget as HTMLSelectElement; addCondition(s.value); s.value = ''; }}>
        <option value="">+ {t('rule.addCondition')}</option>
        {#each conditionKinds as k (k)}<option value={k}>{label('condition', k)}</option>{/each}
      </select>
    </section>

    <section>
      <h3>{t('rule.then')} <HelpButton entry={h('actions')} /></h3>
      <HelpText entry={h('actions')} />
      {#each rule.actions as a, i (i)}
        <div class="row item">
          <span class="kind">{label('action', a.kind)}</span>
          {#if a.kind === 'give' || a.kind === 'takeItem'}
            <IdInput bind:value={a.item} kind="item" {pick} placeholder="minecraft:diamond" />
            <input class="num" type="number" min="1" max="64" bind:value={a.count} aria-label={t('recipe.form.count')} />
          {:else if a.kind === 'particles'}
            <IdInput bind:value={a.id} kind="other" pick={(k) => pick(k, 'minecraft:particle_type')} placeholder="minecraft:heart" />
            <input class="num" type="number" min="1" max="500" bind:value={a.count} aria-label={t('rule.count')} title={t('rule.count')} />
          {:else if a.kind === 'damage' || a.kind === 'heal'}
            <input class="num" type="number" min="0.5" step="0.5" bind:value={a.amount} aria-label={t('rule.hearts')} />
            <span class="muted">{t('rule.hearts')}</span>
          {:else if a.kind === 'xp'}
            <input class="num" type="number" step="1" bind:value={a.amount} aria-label={t('rule.amount')} />
            <select bind:value={a.levels}>
              <option value={true}>{t('rule.xpLevels')}</option>
              <option value={false}>{t('rule.xpPoints')}</option>
            </select>
          {:else if a.kind === 'setBlock'}
            <IdInput bind:value={a.id} kind="block" {pick} placeholder="minecraft:gold_block" />
            <select bind:value={a.where}>
              {#if blockTrigger || a.where === 'clicked'}<option value="clicked">{t('rule.where.clicked')}</option>{/if}
              <option value="feet">{t('rule.where.feet')}</option>
              <option value="below">{t('rule.where.below')}</option>
            </select>
          {:else if a.kind === 'counterAdd'}
            <input class="grow mono" bind:value={a.name} oninput={() => (a.name = cleanName(a.name))} placeholder={t('rule.counterHint')} spellcheck="false" />
            <span class="muted">+</span>
            <input class="num" type="number" step="1" bind:value={a.amount} aria-label={t('rule.amount')} />
          {:else if a.kind === 'counterSet'}
            <input class="grow mono" bind:value={a.name} oninput={() => (a.name = cleanName(a.name))} placeholder={t('rule.counterHint')} spellcheck="false" />
            <span class="muted">=</span>
            <input class="num" type="number" step="1" bind:value={a.value} aria-label={t('rule.amount')} />
          {:else if a.kind === 'checkCounter'}
            {@render counterCheck(a)}
          {:else if a.kind === 'wait'}
            <input class="num" type="number" min="0.05" step="0.5" bind:value={a.seconds} aria-label={t('rule.seconds')} />
            <span class="muted grow">{t('rule.waitThen')}</span>
          {:else if a.kind === 'message' || a.kind === 'broadcast' || a.kind === 'actionbar' || a.kind === 'title'}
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
        {#each ACTION_GROUPS as [group, kinds] (group)}
          <optgroup label={t(`rule.actionGroup.${group}` as 'rule.actionGroup.items')}>
            {#each kinds.filter(allowed) as k (k)}<option value={k}>{label('action', k)}</option>{/each}
          </optgroup>
        {/each}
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
