<script lang="ts" module>
  import type { TagCall, TooltipCall } from './model';

  /** A tag change or a tooltip, read from the script or new (null). */
  export type CallFormRequest = (
    | { kind: 'tag'; call: TagCall | null; registry: string | null }
    | { kind: 'tooltip'; call: TooltipCall | null }
  ) & {
    receiver: string;
    indent: string;
    /** Whether the event must be written around the call (no event at the cursor). */
    wrap: boolean;
    /** The script is a client script (tooltips), so the change needs F3+T instead of /reload. */
    client?: boolean;
    /** Shows the change before it is made; resolves false to go back to the form. */
    confirm?: (code: string) => Promise<boolean>;
    resolve: (code: string | null) => void;
  };
</script>

<script lang="ts">
  import { t } from '../i18n.svelte';
  import type { Pick, PickKind } from '../Picker.svelte';
  import IdInput from '../recipes/IdInput.svelte';
  import TextPreview from '../recipes/TextPreview.svelte';
  import { plainText } from '../recipes/components';
  import { helpFor } from '../help.svelte';
  import EffectNote from '../help/EffectNote.svelte';
  import HelpButton from '../help/HelpButton.svelte';
  import HelpText from '../help/HelpText.svelte';
  import HelpToggle from '../help/HelpToggle.svelte';
  import { quote } from './calls';
  import { COLORS, CONDITIONS, noConditions, TAG_ACTIONS, tagPickKind, writeTag, writeTooltip, type TooltipLine } from './model';

  interface Props {
    request: CallFormRequest;
    pick: (kind: PickKind) => Promise<Pick | null>;
  }

  let { request, pick }: Props = $props();

  // Mounted fresh per request: the start values are read once on purpose.
  // svelte-ignore state_referenced_locally
  const start = request;
  const editing = start.call !== null;
  let registry = $state(start.kind === 'tag' ? (start.registry ?? 'item') : 'item');
  let tag = $state<TagCall>(
    start.kind === 'tag' && start.call ? { ...start.call, values: [...start.call.values] } : { receiver: start.receiver, action: 'add', tag: '', values: [''] },
  );
  let tooltip = $state<TooltipCall>(
    start.kind === 'tooltip' && start.call
      ? { ...start.call, lines: start.call.lines.map((l) => ({ ...l })), conditions: { ...start.call.conditions } }
      : { receiver: start.receiver, filter: '', lines: [{ text: '', color: '' }], conditions: noConditions() },
  );

  const valueKind = $derived(tagPickKind(registry));
  const written = $derived.by(() => {
    const inner = start.kind === 'tag' ? writeTag(tag) : writeTooltip(tooltip);
    if (!start.wrap) return inner;
    const head = start.kind === 'tag' ? `ServerEvents.tags(${quote(registry)}, ${start.receiver} => {` : `ItemEvents.modifyTooltips(${start.receiver} => {`;
    return { code: `${head}\n  ${inner.code}\n})`, missing: inner.missing };
  });

  async function pickTag() {
    const chosen = await pick('tag');
    if (chosen) tag.tag = chosen.id;
  }
  const actionLabel = (action: string) => t(`form.tag.action.${action}` as 'form.tag.action.add');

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
  let dialog: HTMLDivElement | undefined = $state();
  $effect(() => {
    dialog?.querySelector<HTMLInputElement>('input')?.focus();
  });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="backdrop" onmousedown={cancel} onkeydown={(e) => e.key === 'Escape' && cancel()}>
  <div class="call-form" bind:this={dialog} role="dialog" aria-modal="true" tabindex="-1" aria-label={start.kind === 'tag' ? t('form.tag.title') : t('form.tooltip.title')} onmousedown={(e) => e.stopPropagation()}>
    <header>
      <h2>{start.kind === 'tag' ? (editing ? t('form.tag.edit') : t('form.tag.title')) : editing ? t('form.tooltip.edit') : t('form.tooltip.title')}</h2>
      <HelpToggle />
    </header>

    {#if start.kind === 'tag'}
      <div class="field">
        <span class="label">{t('form.tag.registry')} <HelpButton entry={helpFor(['help.tag.registry'])} /></span>
        <input list="tag-registries" bind:value={registry} disabled={!start.wrap} spellcheck="false" />
        <datalist id="tag-registries">
          {#each ['item', 'block', 'fluid', 'entity_type', 'worldgen/biome', 'enchantment'] as r (r)}<option value={r}></option>{/each}
        </datalist>
        <HelpText entry={helpFor(['help.tag.registry'])} />
      </div>
      <div class="field">
        <span class="label">{t('form.tag.action')} <HelpButton entry={helpFor(['help.tag.action'])} /></span>
        <select bind:value={tag.action}>
          {#each TAG_ACTIONS as action (action)}<option value={action}>{actionLabel(action)}</option>{/each}
        </select>
        <HelpText entry={helpFor(['help.tag.action'])} />
      </div>
      {#if tag.action !== 'removeAllTagsFrom'}
        <div class="field">
          <span class="label">{t('form.tag.tag')} <HelpButton entry={helpFor(['help.tag.tag'])} /></span>
          <span class="row">
            <input class="mono grow" bind:value={tag.tag} placeholder="c:gems/ruby" spellcheck="false" />
            <button type="button" class="pick" onclick={pickTag} title={t('blocks.id.pick')} aria-label={t('blocks.id.pick')}>⌕</button>
          </span>
          <HelpText entry={helpFor(['help.tag.tag'])} />
        </div>
      {/if}
      {#if tag.action !== 'removeAll'}
        <div class="field">
          <span class="label">{tag.action === 'removeAllTagsFrom' ? t('form.tag.ids') : t('form.tag.values')} <HelpButton entry={helpFor([tag.action === 'removeAllTagsFrom' ? 'help.tag.ids' : 'help.tag.values'])} /></span>
          <span class="column">
            {#each tag.values as _, i (i)}
              <span class="row">
                <IdInput bind:value={tag.values[i]} kind={valueKind} {pick} placeholder={t('recipe.form.ingredientHint')} />
                <button type="button" class="quiet small" onclick={() => (tag.values = tag.values.filter((_, j) => j !== i))} aria-label={t('recipe.form.remove')}>×</button>
              </span>
            {/each}
            <button type="button" class="quiet small add" onclick={() => (tag.values = [...tag.values, ''])}>+ {t('recipe.form.add')}</button>
          </span>
          <HelpText entry={helpFor([tag.action === 'removeAllTagsFrom' ? 'help.tag.ids' : 'help.tag.values'])} />
        </div>
      {/if}
    {:else}
      <div class="field">
        <span class="label">{t('form.tooltip.filter')} <HelpButton entry={helpFor(['help.tooltip.filter'])} /></span>
        <IdInput bind:value={tooltip.filter} kind="item" {pick} placeholder={t('recipe.form.ingredientHint')} />
        <HelpText entry={helpFor(['help.tooltip.filter'])} />
      </div>
      <div class="field">
        <span class="label">{t('form.tooltip.lines')} <HelpButton entry={helpFor(['help.tooltip.lines'])} /></span>
        <span class="column">
          {#each tooltip.lines as line, i (i)}
            <span class="row">
              <select bind:value={line.color} aria-label={t('form.tooltip.color')}>
                <option value="">{t('form.tooltip.plain')}</option>
                {#each COLORS as color (color)}<option value={color}>{color}</option>{/each}
              </select>
              <input class="grow" bind:value={line.text} spellcheck="false" />
              <button type="button" class="quiet small" onclick={() => (tooltip.lines = tooltip.lines.filter((_, j) => j !== i))} aria-label={t('recipe.form.remove')}>×</button>
            </span>
          {/each}
          <button type="button" class="quiet small add" onclick={() => (tooltip.lines = [...tooltip.lines, { text: '', color: '' } as TooltipLine])}>+ {t('recipe.form.add')}</button>
        </span>
        <HelpText entry={helpFor(['help.tooltip.lines'])} />
        <span></span>
        <span class="preview-box">
          <TextPreview
            lines={[
              { text: plainText(tooltip.filter.replace(/^.*:/, '') || '…') },
              ...tooltip.lines.filter((l) => l.text).map((l) => ({ text: { ...plainText(l.text), color: l.color.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`) }, fallbackColor: 'gray' })),
            ]}
          />
        </span>
      </div>
      <div class="field">
        <span class="label">{t('form.tooltip.when')} <HelpButton entry={helpFor(['help.tooltip.when'])} /></span>
        <span class="conditions">
          {#each CONDITIONS as condition (condition)}
            <label>
              {t(`form.tooltip.condition.${condition}` as 'form.tooltip.condition.shift')}
              <select bind:value={tooltip.conditions[condition]}>
                <option value="">{t('recipe.form.unset')}</option>
                <option value="true">{t('recipe.form.yes')}</option>
                <option value="false">{t('recipe.form.no')}</option>
              </select>
            </label>
          {/each}
        </span>
        <HelpText entry={helpFor(['help.tooltip.when'])} />
      </div>
    {/if}

    <pre class="preview">{written.code}</pre>
    <EffectNote effect={start.kind === 'tooltip' && start.client ? 'assets' : 'reload'} />
    {#if written.missing}<p class="warn">{start.kind === 'tag' ? t('form.tag.missing') : t('form.tooltip.missing')}</p>{/if}
    <div class="buttons">
      <button type="button" class="quiet" onclick={cancel}>{t('dialog.cancel')}</button>
      <button type="button" onclick={apply} disabled={written.missing || applying}>{editing ? t('recipe.form.apply') : t('recipe.form.insert')}</button>
    </div>
  </div>
</div>

<style>
  .preview-box {
    display: block;
  }
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.45);
    display: grid;
    place-items: start center;
    padding-top: 8vh;
    z-index: 25;
  }
  .call-form {
    width: min(600px, calc(100vw - 32px));
    max-height: 84vh;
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
  h2 {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
  }
  header {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .field {
    display: grid;
    grid-template-columns: 130px 1fr;
    align-items: start;
    gap: 8px;
  }
  .label {
    padding-top: 5px;
    font-weight: 600;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
  }
  .column {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
  .grow {
    flex: 1;
    min-width: 0;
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
  .mono,
  :global(.call-form .id input) {
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
  }
  .conditions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 12px;
  }
  .conditions label {
    display: flex;
    align-items: center;
    gap: 4px;
    color: var(--muted);
  }
  .pick {
    padding: 2px 8px;
    font-size: 14px;
  }
  .small {
    padding: 2px 8px;
  }
  .add {
    align-self: flex-start;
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
