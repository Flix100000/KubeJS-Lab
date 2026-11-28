<script lang="ts" module>
  import type { ModifyCall, ModifyKind } from './modify';

  /** What the form opens with. */
  export interface ModifyFormRequest {
    /** The `modify` call read from the script, or null for a new one. */
    call: ModifyCall | null;
    /** Items or blocks, fixed by the event around the cursor; null to choose. */
    kind: ModifyKind | null;
    receiver: string;
    indent: string;
    /** Whether the event must be written around the call (no event at the cursor). */
    wrap: boolean;
    /** Shows the change before it is made; resolves false to go back to the form. */
    confirm?: (code: string) => Promise<boolean>;
    resolve: (code: string | null) => void;
  }
</script>

<script lang="ts">
  import { t } from '../i18n.svelte';
  import type { Pick, PickKind } from '../Picker.svelte';
  import IdInput from '../recipes/IdInput.svelte';
  import ItemStackEditor from '../recipes/ItemStackEditor.svelte';
  import ValueField from '../recipes/ValueField.svelte';
  import { isEmpty, type Value } from '../recipes/model';
  import { helpFor, labelFor } from '../help.svelte';
  import EffectNote from '../help/EffectNote.svelte';
  import HelpButton from '../help/HelpButton.svelte';
  import HelpText from '../help/HelpText.svelte';
  import HelpToggle from '../help/HelpToggle.svelte';
  import FieldName from '../help/FieldName.svelte';
  import { emptyModifyValue, isModifySet, MODIFY_COMMON, MODIFY_EVENTS, writeModify, type ModifyCatalog, type ModifyField, type ModifyValue } from './modify';

  interface Props {
    request: ModifyFormRequest;
    catalog: ModifyCatalog;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
  }

  let { request, catalog, pick }: Props = $props();

  // Mounted fresh per request: the start values are read once on purpose.
  // svelte-ignore state_referenced_locally
  const start = request;
  const editing = start.call !== null;
  let kind = $state<ModifyKind>(start.call?.kind ?? start.kind ?? 'item');
  let targets = $state<string[]>(start.call ? [...start.call.targets] : ['']);
  let values = $state<Record<string, ModifyValue>>(start.call ? structuredClone($state.snapshot(start.call.values) as Record<string, ModifyValue>) : {});
  const extra = start.call?.extra ?? [];
  let moreOpen = $state(false);
  // svelte-ignore state_referenced_locally
  let components = $state(start.call?.components ?? '');
  let editingStack = $state(false);
  let filter = $state('');

  const fields = $derived(catalog.fields[kind]);
  // Every field of the chosen kind has a value to bind to.
  $effect.pre(() => {
    for (const field of fields) if (!values[field.name]) values[field.name] = emptyModifyValue(field);
  });

  const param = $derived(start.call?.param ?? kind);
  const common = $derived(MODIFY_COMMON[kind].map((name) => fields.find((f) => f.name === name)).filter((f): f is ModifyField => !!f));
  const rest = $derived(fields.filter((f) => !common.includes(f)));
  const restShown = $derived.by(() => {
    const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
    // The readable name counts too, so "Härte" finds `destroySpeed`.
    const text = (f: ModifyField) => `${f.name} ${labelFor([`label.prop.${f.method}`, `label.prop.${f.name}`]) ?? ''}`.toLowerCase();
    return rest.filter((f) => words.every((w) => text(f).includes(w)) || isModifySet(values[f.name]));
  });
  const partly = (v: ModifyValue | undefined) => !!v && ('on' in v ? v.on : v.values.some((x) => !isEmpty(x)));

  const written = $derived.by(() => {
    const call: ModifyCall = { kind, receiver: start.call?.receiver ?? start.receiver, targets, param, values, order: start.call?.order ?? [], extra, components: kind === 'item' ? components : '' };
    const { code, missing } = writeModify(call, fields, start.wrap ? '' : start.indent);
    if (!start.wrap) return { code, missing };
    const inner = code.split('\n').join('\n  ');
    return { code: `${MODIFY_EVENTS[kind]}(${call.receiver} => {\n  ${inner}\n})`, missing };
  });
  const label = (f: ModifyField) =>
    f.assign || f.params.length === 1 ? f.name : `${f.method}(${f.params.map((p) => p.name ?? '').join(', ')})`;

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
  const fieldHelp = (f: ModifyField) => helpFor([`help.prop.${f.method}`, `help.prop.${f.name}`], f.info, `prop.${f.name}`);
  let dialog: HTMLDivElement | undefined = $state();
  $effect(() => {
    dialog?.querySelector<HTMLInputElement>('.targets input')?.focus();
  });
</script>

{#snippet field(f: ModifyField)}
  {@const v = values[f.name]}
  {#if v}
    {@const help = fieldHelp(f)}
    <div class="field">
      <span class="label"><FieldName friendly={labelFor([`label.prop.${f.method}`, `label.prop.${f.name}`])} code={label(f)} /> <HelpButton entry={help} /></span>
      {#if 'on' in v}
        <input type="checkbox" bind:checked={v.on} />
      {:else}
        <span class="params">
          {#each f.params as p, i (i)}
            <span class="param" title={p.name}>
              <ValueField widget={p.widget} bind:value={(v.values as Value[])[i]} {pick} enums={catalog.enums} />
              {#if f.params.length > 1 && p.name}<span class="param-name">{labelFor([`label.param.${p.name}`]) ?? p.name}</span>{/if}
            </span>
          {/each}
        </span>
      {/if}
      <HelpText entry={help} />
    </div>
  {/if}
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="backdrop" onmousedown={cancel} onkeydown={(e) => e.key === 'Escape' && cancel()}>
  <div class="modify-form" bind:this={dialog} role="dialog" aria-modal="true" tabindex="-1" aria-label={t('modify.form.title')} onmousedown={(e) => e.stopPropagation()}>
    <header>
      <h2>{editing ? t('modify.form.edit') : t('modify.form.title')}</h2>
      <HelpToggle />
    </header>
    <div class="field">
      <span class="label">{t('modify.form.kind')} <HelpButton entry={helpFor(['help.modify.kind'])} /></span>
      <select bind:value={kind} disabled={editing || start.kind !== null}>
        <option value="item">{t('modify.form.kind.item')}</option>
        <option value="block">{t('modify.form.kind.block')}</option>
      </select>
      <HelpText entry={helpFor(['help.modify.kind'])} />
    </div>
    <div class="field top">
      <span class="label">{kind === 'item' ? t('modify.form.items') : t('modify.form.blocks')} <HelpButton entry={helpFor(['help.modify.targets'])} /></span>
      <span class="targets">
        {#each targets as _, i (i)}
          <span class="row">
            <IdInput bind:value={targets[i]} kind={kind} {pick} placeholder={kind === 'item' ? t('modify.form.itemHint') : t('modify.form.blockHint')} />
            {#if targets.length > 1}
              <button type="button" class="quiet small" onclick={() => (targets = targets.filter((_, j) => j !== i))} aria-label={t('recipe.form.remove')}>×</button>
            {/if}
          </span>
        {/each}
        <button type="button" class="quiet small add" onclick={() => (targets = [...targets, ''])}>+ {t('recipe.form.add')}</button>
      </span>
      <HelpText entry={helpFor(['help.modify.targets'])} />
    </div>

    {#if kind === 'item'}
      <div class="field">
        <span class="label"><FieldName friendly={t('item.title')} code={`${param}.set('[…]')`} /> <HelpButton entry={helpFor(['help.modify.components'])} /></span>
        <span class="row">
          <button type="button" class="quiet small" onclick={() => (editingStack = true)}>⚙ {components ? t('item.edit') : t('item.open')}</button>
          {#if components}<code class="components" title={components}>{components}</code>{/if}
        </span>
        <HelpText entry={helpFor(['help.modify.components'])} />
      </div>
      {#if editingStack}
        <ItemStackEditor
          id={targets.find((x) => x.trim() && !/^[#@]/.test(x.trim())) ?? ''}
          {components}
          {pick}
          onsave={(c) => {
            components = c;
            editingStack = false;
          }}
          oncancel={() => (editingStack = false)}
        />
      {/if}
    {/if}

    <div class="fields">
      {#if fields.length === 0}
        <p class="muted">{t('modify.form.noFields')}</p>
      {/if}
      {#each common as f (f.name)}{@render field(f)}{/each}
      {#if rest.length}
        <button type="button" class="quiet more" onclick={() => (moreOpen = !moreOpen)} aria-expanded={moreOpen}>
          {moreOpen ? '▾' : '▸'} {t('builder.form.more', { count: String(rest.length) })}
        </button>
        <HelpText entry={helpFor(['help.builder.more'])} />
        {#if moreOpen}
          <input class="filter" bind:value={filter} placeholder={t('builder.form.filter')} spellcheck="false" />
        {/if}
        {#each moreOpen ? restShown : rest.filter((f) => partly(values[f.name])) as f (f.name)}{@render field(f)}{/each}
      {/if}
      {#if extra.length}
        <div class="field top">
          <span class="label">{t('recipe.form.extra')}</span>
          <code class="extra">{extra.join('\n')}</code>
        </div>
      {/if}
    </div>

    <p class="hint">{t('modify.form.hint')}</p>
    <pre class="preview">{written.code}</pre>
    <EffectNote effect="restart" />
    {#if written.missing}<p class="warn">{t('modify.form.missing')}</p>{/if}
    <div class="buttons">
      <button type="button" class="quiet" onclick={cancel}>{t('dialog.cancel')}</button>
      <button type="button" onclick={apply} disabled={written.missing || applying}>{editing ? t('recipe.form.apply') : t('recipe.form.insert')}</button>
    </div>
  </div>
</div>

<style>
  .components {
    font-size: 11px;
    color: var(--muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
    flex: 1;
  }
  .param-name {
    display: block;
    font-size: 11px;
    color: var(--muted);
    padding-left: 2px;
  }
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.45);
    display: grid;
    place-items: start center;
    padding-top: 6vh;
    z-index: 25;
  }
  .modify-form {
    width: min(640px, calc(100vw - 32px));
    max-height: 86vh;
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
  select,
  input:not([type='checkbox']) {
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 4px 6px;
  }
  .filter,
  :global(.modify-form .id input) {
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
  }
  .fields {
    display: flex;
    flex-direction: column;
    gap: 6px;
    overflow: auto;
    padding-right: 4px;
  }
  header {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .field {
    display: grid;
    grid-template-columns: 170px 1fr;
    align-items: center;
    gap: 8px;
  }
  .field.top {
    align-items: start;
  }
  .field select {
    justify-self: start;
  }
  .label {
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    font-size: 12px;
    display: flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .field.top .label {
    padding-top: 5px;
  }
  .field input[type='checkbox'] {
    justify-self: start;
  }
  .targets {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
  }
  .params {
    display: flex;
    gap: 4px;
    min-width: 0;
  }
  .param {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
  }
  .small {
    padding: 2px 8px;
  }
  .add,
  .more {
    align-self: flex-start;
    padding: 2px 8px;
  }
  .muted,
  .hint {
    color: var(--muted);
    margin: 0;
  }
  .hint {
    font-size: 12px;
  }
  .extra {
    color: var(--muted);
    white-space: pre-wrap;
    word-break: break-all;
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
    max-height: 160px;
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
