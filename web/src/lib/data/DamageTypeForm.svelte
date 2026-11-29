<script lang="ts" module>
  import type { DamageType } from './enchantment';

  export interface DamageTypeFormRequest {
    damage: DamageType | null;
    before: Record<string, unknown> | null;
    save: (files: { path: string; content: string }[]) => Promise<boolean>;
    close: () => void;
  }
</script>

<script lang="ts">
  import { t } from '../i18n.svelte';
  import { helpFor } from '../help.svelte';
  import EffectNote from '../help/EffectNote.svelte';
  import HelpButton from '../help/HelpButton.svelte';
  import HelpText from '../help/HelpText.svelte';
  import HelpToggle from '../help/HelpToggle.svelte';
  import { DAMAGE_EFFECTS, damageTypeMissing, damageTypePath, DEATH_MESSAGES, newDamageType, SCALING, writeDamageType } from './enchantment';

  interface Props {
    request: DamageTypeFormRequest;
  }

  let { request }: Props = $props();

  // Mounted fresh per request: the start values are read once on purpose.
  // svelte-ignore state_referenced_locally
  const start = request;
  const editing = start.damage !== null;
  let d = $state<DamageType>(start.damage ? { ...start.damage } : newDamageType());
  const missing = $derived(damageTypeMissing(d));
  const h = (key: string) => helpFor([`help.damage.${key}`]);
  // A new type gets a message id from its name, as Minecraft's own do.
  let touchedMessage = $state(editing);
  $effect(() => {
    if (!touchedMessage) d.messageId = (d.id.split(':')[1] ?? '').replace(/[^a-z0-9_.]/g, '_');
  });

  let saving = $state(false);
  async function save() {
    if (missing.length || saving) return;
    saving = true;
    try {
      if (await start.save([{ path: damageTypePath(d.id), content: writeDamageType(d, start.before) }])) start.close();
    } finally {
      saving = false;
    }
  }
  const cancel = () => start.close();
  let idInput: HTMLInputElement | undefined = $state();
  $effect(() => {
    if (!editing) idInput?.focus();
  });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="backdrop" onmousedown={cancel} onkeydown={(ev) => ev.key === 'Escape' && cancel()}>
  <div class="data-form" role="dialog" aria-modal="true" tabindex="-1" aria-label={t('damage.title')} onmousedown={(ev) => ev.stopPropagation()}>
    <header>
      <h2>{editing ? t('damage.edit') : t('damage.title')}</h2>
      <HelpToggle />
    </header>
    <HelpText entry={h('intro')} />

    <div class="field">
      <span class="label">{t('damage.id')}</span>
      <input class="mono" bind:this={idInput} bind:value={d.id} disabled={editing} placeholder="kubejs:radiation" spellcheck="false" />
    </div>
    <div class="field">
      <span class="label">{t('damage.messageId')} <HelpButton entry={h('messageId')} /></span>
      <input class="mono" bind:value={d.messageId} oninput={() => (touchedMessage = true)} placeholder="radiation" spellcheck="false" />
      <HelpText entry={h('messageId')} />
    </div>
    <div class="field">
      <span class="label">{t('damage.exhaustion')} <HelpButton entry={h('exhaustion')} /></span>
      <input class="num" type="number" min="0" step="0.1" bind:value={d.exhaustion} />
      <HelpText entry={h('exhaustion')} />
    </div>
    <div class="field">
      <span class="label">{t('damage.scaling')} <HelpButton entry={h('scaling')} /></span>
      <select bind:value={d.scaling}>
        {#each SCALING as s (s)}<option value={s}>{t(`damage.scaling.${s}` as 'damage.scaling.never')}</option>{/each}
      </select>
      <HelpText entry={h('scaling')} />
    </div>
    <div class="field">
      <span class="label">{t('damage.effects')} <HelpButton entry={h('effects')} /></span>
      <select bind:value={d.effects}>
        {#each DAMAGE_EFFECTS as s (s)}<option value={s}>{t(`damage.effects.${s}` as 'damage.effects.hurt')}</option>{/each}
      </select>
      <HelpText entry={h('effects')} />
    </div>
    <div class="field">
      <span class="label">{t('damage.deathMessage')} <HelpButton entry={h('deathMessage')} /></span>
      <select bind:value={d.deathMessage}>
        {#each DEATH_MESSAGES as s (s)}<option value={s}>{t(`damage.death.${s}` as 'damage.death.default')}</option>{/each}
      </select>
      <HelpText entry={h('deathMessage')} />
    </div>

    <p class="hint">{t('damage.langHint', { key: `death.attack.${d.messageId || '…'}` })}</p>
    <p class="hint">{t('data.file', { path: damageTypePath(d.id) })}</p>
    <EffectNote effect="dataRestart" />
    {#if missing.length}<p class="warn">{t('damage.missing')}</p>{/if}
    <div class="buttons">
      <button type="button" class="quiet" onclick={cancel}>{t('dialog.cancel')}</button>
      <button type="button" onclick={save} disabled={missing.length > 0 || saving}>{t('data.save')}</button>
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
    padding-top: 6vh;
    z-index: 25;
  }
  .data-form {
    width: min(620px, calc(100vw - 32px));
    max-height: 88vh;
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
  .field {
    display: grid;
    grid-template-columns: 170px 1fr;
    align-items: center;
    gap: 4px 8px;
  }
  .label {
    display: flex;
    gap: 4px;
    align-items: center;
    font-weight: 600;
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
  select {
    justify-self: start;
  }
  .num {
    width: 80px;
  }
  .hint {
    margin: 0;
    color: var(--muted);
    font-size: 12px;
    word-break: break-all;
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
