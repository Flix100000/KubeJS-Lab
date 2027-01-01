<script lang="ts" module>
  import type { RuleCall, TriggerId } from './rules';

  export interface RuleFormRequest {
    call: RuleCall | null;
    /** For a new rule: the trigger to start with, e.g. an own command. */
    trigger?: TriggerId;
    /** For a new rule: what it starts with, e.g. a login rule that shows text on the screen. */
    preset?: RuleCall;
    confirm?: (code: string) => Promise<boolean>;
    resolve: (code: string | null) => void;
  }
</script>

<script lang="ts">
  import FormShell from '../ui/FormShell.svelte';
  import { formMode } from '../nav/formMode.svelte';
  import { t } from '../i18n.svelte';
  import { helpFor } from '../help.svelte';
  import EffectNote from '../help/EffectNote.svelte';
  import HelpButton from '../help/HelpButton.svelte';
  import HelpText from '../help/HelpText.svelte';
  import HelpToggle from '../help/HelpToggle.svelte';
  import type { Pick, PickKind } from '../Picker.svelte';
  import IdInput from '../recipes/IdInput.svelte';
  import { HUD_ALIGNS, COUNTER_OPS, CONDITION_KINDS, isBlockTrigger, SERVER_ACTIONS, triggerAvailable, SERVER_CONDITIONS, newAction, newCondition, newRule, TRIGGERS, writeRule, type Action, type Condition } from './rules';
  import { commonTag } from '../target/tags';

  /** Triggers and actions in groups, so the long lists stay easy to scan. */
  const TRIGGER_GROUPS: [string, TriggerId[]][] = [
    ['player', ['loggedIn', 'loggedOut', 'respawned', 'died', 'playerHurt', 'chat', 'chatDecorated', 'dimensionChanged', 'advancement', 'inventoryChanged', 'chestOpened', 'chestClosed', 'inventoryOpened', 'inventoryClosed']],
    ['time', ['every', 'serverTick', 'levelTick']],
    ['blocks', ['blockRightClicked', 'blockLeftClicked', 'blockBroken', 'blockPlaced', 'farmlandTrampled', 'detectorPowered', 'detectorUnpowered', 'detectorChanged']],
    ['items', ['itemRightClicked', 'itemFirstRightClicked', 'itemFirstLeftClicked', 'itemOnMob', 'foodEaten', 'crafted', 'smelted', 'pickedUp', 'pickedUpAfter', 'itemDropped', 'itemBroke']],
    ['mobs', ['mobKilled', 'mobHurt']],
    ['commands', ['command', 'publicCommand', 'customCommand', 'commandUsed', 'dataReceived']],
    ['world', ['explosionBefore', 'explosionAfter', 'serverLoaded', 'serverUnloaded', 'levelLoaded', 'levelUnloaded']],
    ['stages', ['stageAdded', 'stageRemoved']],
  ];
  const ACTION_GROUPS: [string, Action['kind'][]][] = [
    ['items', ['give', 'takeItem']],
    ['messages', ['message', 'broadcast', 'actionbar', 'title', 'sound']],
    ['player', ['effect', 'heal', 'damage', 'xp', 'teleport']],
    ['world', ['particles', 'summon', 'setBlock', 'command']],
    ['progress', ['addStage', 'removeStage', 'counterAdd', 'counterSet', 'checkCounter']],
    ['screen', ['hudText', 'hudItem', 'hudRect', 'hudRemove']],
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
  let rule = $state<RuleCall>(start.call ? structuredClone($state.snapshot(start.call) as RuleCall) : start.preset ? structuredClone($state.snapshot(start.preset) as RuleCall) : newRule(start.trigger));
  const trigger = $derived(TRIGGERS[rule.trigger]);
  // Only what the target game has; a rule read from code keeps its trigger listed.
  const triggerGroups = TRIGGER_GROUPS.map(([group, ids]): [string, TriggerId[]] => [group, ids.filter((id) => triggerAvailable(id) || id === start.call?.trigger)]).filter(
    ([, ids]) => ids.length > 0,
  );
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

<FormShell mode={formMode.current} icon="minecraft:redstone" title={editing ? t('rule.edit') : t('rule.title')} onclose={cancel}>
    <div class="form-tools">
        <HelpToggle />
    </div>
    <HelpText entry={h('form')} />

    <section>
      <h3>{t('rule.when')}</h3>
      <div class="row">
        <select bind:value={rule.trigger} disabled={editing}>
          {#each triggerGroups as [group, ids] (group)}
            <optgroup label={t(`rule.group.${group}` as 'rule.group.player')}>
              {#each ids as id (id)}<option value={id}>{label('trigger', id)}</option>{/each}
            </optgroup>
          {/each}
        </select>
        {#if trigger.target === 'command'}
          <span class="slash">{rule.trigger === 'customCommand' ? '/kubejs custom_command' : '/'}</span>
          <input class="grow mono" bind:value={rule.target} oninput={() => (rule.target = rule.target.toLowerCase().replace(/[^a-z0-9_]/g, ''))} placeholder={t('rule.targetHint.command')} spellcheck="false" />
        {:else if trigger.target === 'stage'}
          <input class="grow" bind:value={rule.target} placeholder={t('rule.stageHint')} spellcheck="false" />
        {:else if trigger.target === 'seconds'}
          <span class="muted">{t('rule.every')}</span>
          <input class="num" type="number" min="0.05" step="0.5" bind:value={rule.target} aria-label={t('rule.seconds')} />
          <span class="muted">{t('rule.seconds')}</span>
        {:else if trigger.target === 'detector' || trigger.target === 'channel'}
          <input class="grow mono" bind:value={rule.target} placeholder={t(`rule.targetHint.${trigger.target}`)} spellcheck="false" />
        {:else if trigger.target === 'text'}
          <input class="grow" bind:value={rule.target} placeholder={t('rule.chatHint')} spellcheck="false" />
        {:else if trigger.target === 'dimension'}
          <IdInput bind:value={rule.target} kind="other" pick={(k) => pick(k, 'minecraft:dimension')} placeholder={t('rule.dimensionHint')} />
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
            <IdInput bind:value={c.value} kind="item" {pick} placeholder={`minecraft:stick, #${commonTag('rods')}`} />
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
        <div class="row item" class:wrap={a.kind.startsWith('hud')}>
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
            <input class="grow mono" bind:value={a.command} placeholder={t('rule.commandExample')} spellcheck="false" />
          {:else if a.kind === 'hudText' || a.kind === 'hudItem' || a.kind === 'hudRect' || a.kind === 'hudRemove'}
            <input class="mono hud-id" bind:value={a.id} placeholder={a.kind === 'hudRemove' ? t('rule.hud.all') : 'hud_text'} title={t('rule.hud.id')} aria-label={t('rule.hud.id')} spellcheck="false" />
            {#if a.kind === 'hudText'}
              <input class="grow hud-text" bind:value={a.text} placeholder={t('rule.hud.textHint')} spellcheck="false" />
            {:else if a.kind === 'hudItem'}
              <IdInput bind:value={a.item} kind="item" {pick} placeholder="minecraft:diamond" />
            {/if}
            {#if a.kind !== 'hudRemove'}
              <span class="muted">x</span><input class="num" type="number" bind:value={a.x} />
              <span class="muted">y</span><input class="num" type="number" bind:value={a.y} />
              {#if a.kind === 'hudRect'}
                <span class="muted">{t('rule.hud.w')}</span><input class="num" type="number" min="1" bind:value={a.w} />
                <span class="muted">{t('rule.hud.h')}</span><input class="num" type="number" min="1" bind:value={a.h} />
              {/if}
              <select bind:value={a.align} aria-label={t('rule.hud.alignLabel')}>
                {#each HUD_ALIGNS as al (al)}<option value={al}>{t(`rule.hud.align.${al}`)}</option>{/each}
              </select>
              {#if a.kind !== 'hudItem'}
                <input class="mono color" bind:value={a.color} title={t('rule.hud.color')} aria-label={t('rule.hud.color')} spellcheck="false" />
              {/if}
              {#if a.kind === 'hudText'}
                <span class="muted">{t('rule.hud.scale')}</span><input class="num" type="number" min="0.25" step="0.25" bind:value={a.scale} title={t('rule.hud.scaleHint')} />
              {/if}
            {/if}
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

  {#snippet footer()}
    <button type="button" class="secondary" onclick={cancel}>{t('dialog.cancel')}</button>
    <button type="button" onclick={apply} disabled={written.missing || applying}>{formMode.current === 'page' ? t('form.save') : editing ? t('recipe.form.apply') : t('recipe.form.insert')}</button>
  {/snippet}
</FormShell>

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 12px 14px 14px;
    border: 1px solid var(--line);
    border-left: 3px solid var(--brand);
    border-radius: var(--radius);
  }
  section + section {
    margin-top: 12px;
  }
  section > h3 {
    margin-top: 0;
  }
  .row > :global(.id) {
    flex: 1 1 220px;
  }
  .wrap {
    flex-wrap: wrap;
  }
  .hud-id {
    width: 90px;
  }
  .hud-text {
    flex: 1 1 200px;
    min-width: 160px;
  }
  .color {
    width: 90px;
  }
  .slash {
    font-family: var(--font-mono);
    color: var(--text-muted);
  }
  .kind {
    min-width: 130px;
    font-size: 13px;
    color: var(--text-muted);
  }
  @media (max-width: 640px) {
    .row {
      flex-wrap: wrap;
    }
    .row > select {
      flex: 1 1 100%;
    }
    .kind {
      min-width: 100%;
    }
  }
</style>
